import frappe
from frappe.model.document import Document
from frappe.utils import getdate
from frappe import _
from water_tax.utils.common_utils import water_error_log
from frappe.query_builder.functions import Sum
from pypika import functions as fn
from erpnext.accounts.utils import get_fiscal_year
from datetime import timedelta

def initiate_ulb_summary_credit(assessment_year=None, credit_from_date=None, credit_to_date=None):
	try:
		credit_from_date = getdate(credit_from_date)
		credit_to_date = getdate(credit_to_date or credit_from_date)

		batch_size = 30  # days per batch
		current_date = credit_from_date

		while current_date <= credit_to_date:
			batch_end_date = min(current_date + timedelta(days=batch_size - 1), credit_to_date)

			frappe.enqueue(
				create_summary_collection_record,
				assessment_year=assessment_year,
				credit_from_date=current_date,
				credit_to_date=batch_end_date,
				queue='long',
				timeout=7200
			)

			current_date = batch_end_date + timedelta(days=1)

	except Exception:
		water_error_log("initiate_ulb_summary_credit", frappe.get_traceback())

def create_summary_collection_record(assessment_year, credit_from_date, credit_to_date):
	try:
		credit_from_date = getdate(credit_from_date)
		credit_to_date = getdate(credit_to_date or credit_from_date)  # default to single day if no 'to_date'

		current_date = credit_from_date
		while current_date <= credit_to_date:
			process_credit_for_date(assessment_year, current_date)
			current_date += timedelta(days=1)

	except Exception:
		water_error_log("create_summary_collection_record", frappe.get_traceback())

def process_credit_for_date(assessment_year, collection_date):
	try:
		credit_map = {
			"Cash Payment": "CS",
			"Cheque Payment": "CQ",
			"POS Payment": "POS",
			"Online Web Payment": "UPI"
		}
		
		credit_data = {}
		cashdesk_data = {}

		WaterCredit = frappe.qb.DocType("Water Credit")
		credit_query = (
			frappe.qb.from_(WaterCredit)
			.select(
				WaterCredit.ulb,
				WaterCredit.credit_type,
				Sum(WaterCredit.amount).as_("amount")
			)
			.where(
				(WaterCredit.assessment_year == assessment_year) &
				(fn.Date(WaterCredit.created_on) == collection_date) &
				(WaterCredit.deletion_status == 0) &
				(WaterCredit.reverse == 0)
			)
			.groupby(WaterCredit.ulb, WaterCredit.credit_type)
		)

		credit_results = credit_query.run(as_dict=True)

		for row in credit_results:
			ulb = row["ulb"]
			raw_type = row["credit_type"]
			amount = row["amount"] or 0
			mapped_type = credit_map.get(raw_type, "Other")
			credit_data.setdefault((ulb, mapped_type), 0)
			credit_data[(ulb, mapped_type)] += amount

		CashDesk = frappe.qb.DocType("Water Tax Cash Desk")
		cashdesk_query = (
			frappe.qb.from_(CashDesk)
			.select(
				CashDesk.name,
				CashDesk.ulb,
				CashDesk.cash,
				CashDesk.cheque,
				CashDesk.pos,
				CashDesk.upi,
				CashDesk.partial_payment,
				CashDesk.payment_received,
				CashDesk.total_payable,
				CashDesk.creation
			)
			.where(
				(fn.Date(CashDesk.creation) == collection_date) &
				(CashDesk.payment_status != "Failed")
			)
		)

		cashdesk_results = cashdesk_query.run(as_dict=True)

		for row in cashdesk_results:
			ulb = row["ulb"]
			creation_date = getdate(row.get("creation"))
			try:
				fiscal_year_str = get_fiscal_year(creation_date)[0] if creation_date else None
			except Exception:
				continue

			if fiscal_year_str != assessment_year:
				continue

			partial = row.get("partial_payment", 0) or 0
			amount = row.get("payment_received") if partial == 1 else row.get("total_payable") or 0

			if row.get("cash") == 1:
				key = (ulb, "CS")
			elif row.get("cheque") == 1:
				key = (ulb, "CQ")
			elif row.get("pos") == 1:
				key = (ulb, "POS")
			elif row.get("upi") == 1:
				key = (ulb, "UPI")
			else:
				key = (ulb, "Other")

			cashdesk_data.setdefault(key, 0)
			cashdesk_data[key] += amount

		combined_keys = set(list(credit_data.keys()) + list(cashdesk_data.keys()))

		for (ulb, credit_type) in combined_keys:
			disable_existing_credit_doc(assessment_year, ulb, collection_date, credit_type)

			doc = frappe.new_doc("Water Tax Credit Summary")
			doc.assessment_year = assessment_year
			doc.ulb = ulb
			doc.credit_type = credit_type
			doc.collection_date = collection_date
			doc.amount = credit_data.get((ulb, credit_type), 0)
			doc.cashdesk_collection = cashdesk_data.get((ulb, credit_type), 0)
			doc.enable = 1
			doc.save(ignore_permissions=True)

	except Exception:
		water_error_log("process_credit_for_date", frappe.get_traceback())

def disable_existing_credit_doc(assessment_year, ulb, collection_date, credit_type):
	"""Disable existing active Water Tax Credit Summary records."""
	try:
		existing_names = frappe.get_all(
			"Water Tax Credit Summary",
			filters={
				"assessment_year": assessment_year,
				"ulb": ulb,
				"collection_date": getdate(collection_date),
				"credit_type": credit_type,
				"enable": 1,
			},
			pluck="name"
		)

		if existing_names:
			WaterTaxSummary = frappe.qb.DocType("Water Tax Credit Summary")
			(
				frappe.qb.update(WaterTaxSummary)
				.set(WaterTaxSummary.enable, 0)
				.where(WaterTaxSummary.name.isin(existing_names))
			).run()
	except Exception:
		water_error_log("disable_existing_credit_doc", frappe.get_traceback())
