import frappe
from frappe import _
import json
from frappe import session
from frappe.utils import now
from water_tax.api.tax_calculation import settle_water_demand

@frappe.whitelist()
def search_applications(**kwargs):
	if isinstance(kwargs, dict):
		kwargs = frappe._dict(kwargs)

	if not kwargs.get("ulb"):
		frappe.throw(_("ULB is required for search application"))

	doctype_mapping = {
		"New Connection": new_connection_search_applications,
		"Cashdesk": cashdesk_search_applications
	}

	func = doctype_mapping.get(kwargs.get("application_type"))

	if func:
		return func(**kwargs)
	else:
		frappe.throw(_("Please select <b>Application Type</b> before search"))

@frappe.whitelist()
def new_connection_search_applications(**filters):
	conditions = ["WC.workflow_state IN ('Payment Approval', 'Payment Collected')"]
	params = {}

	if filters.get("ulb"):
		conditions.append("WC.ulb = %(ulb)s")
		params["ulb"] = filters["ulb"]

	if filters.get("name"):
		conditions.append("WC.name = %(name)s")
		params["name"] = filters["name"]

	if filters.get("mobile_number"):
		matching_parents = frappe.get_all(
			"Water Applicant Details",
			filters={
				"parenttype": "Water Connection",
				"mobile_number": filters["mobile_number"]
			},
			pluck="parent"
		)
		if not matching_parents:
			return []
		conditions.append("WC.name IN %(matching_parents)s")
		params["matching_parents"] = tuple(matching_parents)

	where_clause = " AND ".join(conditions)

	query = f"""
		SELECT
			'New Connection' AS application_type,
			WC.name AS consumer_id,
			WC.zone,
			WC.zone_name,
			WC.colony,
			WC.colony_name,
			WC.ward,
			WC.ward_name,
			WC.connection_type,
			WC.water_usage_type,
			WC.water_usage_sub_type,
			WC.billing_type,
			WC.connection_size,
			WC.rate,
			WC.house_no_english,
			WC.locality_english,
			CONCAT_WS(', ', WC.house_no_english, WC.locality_english, WC.colony_name) AS address,
			WAD.applicant_name_english,
			WAD.mobile_number
		FROM `tabWater Connection` WC
		LEFT JOIN (
			SELECT parent, applicant_name_english, mobile_number
			FROM `tabWater Applicant Details`
			WHERE parenttype = 'Water Connection'
			GROUP BY parent  -- Only one row per parent
		) WAD ON WAD.parent = WC.name
		WHERE {where_clause}
		ORDER BY WC.creation DESC
	"""

	results = frappe.db.sql(query, params, as_dict=True)

	return results

@frappe.whitelist()
def cashdesk_search_applications(**filters):
	user_permission = frappe.get_value(
			"User Permission", 
			{"user": session.user, "allow": "ULB"}, 
		)

	if not (filters.get("name") or filters.get("receipt_no") or filters.get("mobile_number")):
		frappe.throw(_("Please enter at least one field value"))

	conditions = []
	water_connection_fields = ["mobile_number",'ulb']

	# Filtering based on the provided fields
	for field, value in filters.items():
		if value:
			if field in water_connection_fields:
				conditions.append(f"WC.{field} = '{value}'")
			elif field == "receipt_no":
				conditions.append(f"WC.name = '{value}'")
		   
			elif field == "name":
				conditions.append(f"WC.water_connection = '{value}'")
	# Combine conditions
	conditions.append(f"WC.bill_canceled = '{0}'")
	conditions.append(f"WC.is_day_closed = '{0}'")

	condition_str = " AND ".join(conditions) if conditions else "WC.docstatus = 0"
	results = frappe.db.sql(
		f"""
		SELECT 
			'Cashdesk' AS application_type,
			WC.water_connection AS consumer_id,
			WC.name,
			WC.zone,
			(SELECT colony FROM `tabColony` WHERE name = WC.colony) AS colony,
			WC.ward,
			WC.address,
			WC.connection_type,
			WC.connection_size,
			WC.connection_usage_type as water_usage_type,
			WC.connection_usage_sub_type as water_usage_sub_type,
			WC.consumer_name as applicant_name_english,
			WC.mobile_number
		FROM `tabWater Tax Cash Desk` WC
		WHERE {condition_str}
		ORDER BY WC.creation DESC  -- Sort by creation date, latest first
		LIMIT 1  -- Restrict to a single result
		""",
		as_dict=True,
	)
	return results

@frappe.whitelist()
def search_consumer(consumer_id, application_type):
	if application_type == "Cashdesk":
		results = frappe.db.sql(
			"""
			SELECT 
				'Cashdesk' AS application_type,
				WC.water_connection AS consumer_id,
				WC.name,
				WC.creation AS posting_date,
				DATE_FORMAT(WC.creation, '%%d-%%m-%%Y') AS receipt_date,
				TIME(WC.creation) AS receipt_time,
				WC.water_connection,
				WC.total_payable,
				WC.payment_received,
				WC.advance,
				WC.partial_payment,
				WC.remarks AS deletion_remark,
				WC.zone,
				WC.ward,
				(SELECT colony FROM `tabColony` WHERE name = WC.colony) AS colony,
				WC.address,
				WC.email_id,
				WC.mobile_number,
				WC.consumer_name,
				WC.transaction_date,
				WC.discount_amount,
				WC.rebate_amount,
				WC.cash,
				WC.cheque_status,
				WC.cheque,
				WC.pos,
				WC.upi
			FROM `tabWater Tax Cash Desk` WC
			WHERE WC.water_connection = %s AND WC.bill_canceled = 0 AND WC.is_day_closed = 0
			ORDER BY WC.creation DESC
			""",
			(consumer_id,),
			as_dict=True
		)

		for tx in results:
			if tx.get('partial_payment'):
				tx['amount'] = tx.get('payment_received', 0)
			else:
				tx['amount'] = (
					tx.get('total_payable', 0)
					if tx.get('total_payable', 0) > 0 else
					(tx.get('payment_received', 0) + tx.get('advance', 0))
					if tx.get('payment_received', 0) > 0 else
					tx.get('advance', 0)
				)

		return results

	elif application_type == "New Connection":
		results = frappe.db.sql(
			"""
			SELECT
				'New Connection' AS application_type,
				WC.name AS consumer_id,
				WC.name,
				WC.name AS water_connection,
				WC.payment_date AS receipt_date,
				WC.zone,
				WC.zone_name,
				WC.colony,
				WC.colony_name,
				WC.ward,
				WC.ward_name,
				WC.connection_type,
				WC.water_usage_type,
				WC.water_usage_sub_type,
				WC.cash,
				WC.cheque,
				WC.pos,
				WC.upi,
				WC.total_charges AS amount,
				WC.connection_size,
				WC.rate,
				WC.house_no_english,
				WC.locality_english
			FROM `tabWater Connection` WC
			WHERE WC.name = %s
			ORDER BY WC.creation DESC
			""",
			(consumer_id,),
			as_dict=True
		)

		for r in results:
			r["address"] = ", ".join(filter(None, [r.get("house_no_english"), r.get("locality_english"), r.get("colony_name")]))
			applicant = frappe.db.get_all(
				"Water Applicant Details",
				filters={"parent": r["consumer_id"]},
				fields=[
					"applicant_name_english as consumer_name",
					"father_husband_name_hindi as consumer_namehindi",
					"mobile_number",
					"email_id"
				],
				limit=1,
				as_list=False
			)
			if applicant:
				r.update(applicant[0])

		return results

	else:
		frappe.throw(_("Invalid application type. Use 'Cashdesk' or 'New Connection'."))

@frappe.whitelist()
def cancel_bill_and_update_credit(application_type, transaction_name, reverse_message=None, attachment_url=None):
	if not transaction_name:
		frappe.throw(_("Invalid transaction ID"))

	if application_type == "Cashdesk":
		frappe.db.set_value(
			"Water Tax Cash Desk",
			transaction_name,
			{
				"bill_canceled": 1,
				"reverse_attachment": attachment_url
			}
		)

		frappe.db.sql(
			"""
			UPDATE `tabWater Credit`
			SET deletion_status = 1,
				deletion_remark = %s
			WHERE reference_document = %s
			""",
			(reverse_message, transaction_name)
		)

		water_id = frappe.db.get_value("Water Tax Cash Desk", transaction_name, "water_connection")
		if water_id:
			settle_water_demand(water_id)

	elif application_type == "New Connection":
		frappe.db.set_value(
			"Water Connection",
			transaction_name,
			{
				"workflow_state": "Demand Approved",
				"cash": 0,
				"cheque": 0,
				"pos": 0,
				"upi": 0,
				"cheque_approved": 0,
				"cheque_issue_date": None,
				"cheque_number": None,
				"account_holder_name": None,
				"bank_name": None,
				"epay_transaction_number": None,
				"epay_bank_name": None,
				"organization_name": None,
				"epay_bank_date": None
			}
		)

		doc = frappe.get_doc("Water Connection", transaction_name)

		doc.append("approval_attachment", {
			"attachment": attachment_url,
			"status": "Rejected",
			"submittedcomment_datetime": now(),
			"remark": "Payment is reverse",
			"action_by": frappe.session.user
		})

		doc.save(ignore_permissions=True)

		frappe.db.sql(
			"""
			UPDATE `tabWater Credit`
			SET deletion_status = 1,
				reverse = 1,
				deletion_remark = %s
			WHERE reference_document = %s
			""",
			(reverse_message, transaction_name)
		)
		settle_water_demand(transaction_name)

	else:
		frappe.throw(_("Invalid application type"))

	frappe.db.commit()
	return {"status": "success"}





