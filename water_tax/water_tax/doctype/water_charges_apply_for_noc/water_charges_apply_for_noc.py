# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.query_builder import Order
from frappe.model.document import Document
from frappe.utils import now
from frappe.utils.pdf import get_pdf
from frappe import render_template
from water_tax.api.tax_calculation import settle_water_demand
from water_tax.api.water_connection import get_connections
from water_tax.utils import get_masked_data

class WaterChargesApplyforNOC(Document):
    @frappe.whitelist()
    def get_water_details(self):
        water_detail = get_connections(water_connection=self.water_connection)
        if water_detail:
            water = water_detail[0]

            address = [water.house_no_english]
            colony_name = frappe.db.get_value("Colony", water.colony, "colony") if water.colony else ""
            if colony_name:
                address.append(colony_name)
            _address = ", ".join(address)

            self.set("ulb", water.ulb)
            self.set("property_id", water.property)
            self.set("old_water_id", water.old_water_id)
            self.set("address", _address)
            self.set("zone", water.zone)
            self.set("ward", water.ward)
            self.set("colony_name", colony_name)
            self.set("colony", water.colony)
            self.set("connection_type", water.connection_type)
            self.set("connection_usage_type", water.water_usage_type)
            self.set("connection_usage_sub_type", water.water_usage_sub_type)
            self.set("connection_size", water.connection_size)
            self.set_onload("billing_type", water.billing_type)

            if water.get("details_of_applicant"):
                water_owner = water.details_of_applicant[0]
                masked_data = get_masked_data({
                    "mobile_number": water_owner.mobile_number,
                    "email_id": water_owner.email_id,
                    "samagra_id": water_owner.samagra_id,
                    "aadhar_number": water_owner.aadhar_number
                })
                self.set("consumer_name", water_owner.applicant_name_english)
                self.set("mobile_number", water_owner.mobile_number)
                self.set("email_id", water_owner.email_id)
                self.set("samagra_id", masked_data.get("samagra_id", ""))
                self.set("adhaar_number", masked_data.get("aadhar_number", ""))
            self.tax_amount()

    def tax_amount(self):
        settle_water_demand(self.water_connection)
        self.set_amount()

    def set_amount(self):
        cash_doc = frappe.new_doc("Water Tax Cash Desk")
        cash_doc.water_connection = self.water_connection
        cash_doc.get_water_details()
        self.set("total_dues", cash_doc.total_payable)

        return cash_doc

    @frappe.whitelist()
    def get_water_details_pay(self):
        cash_doc = self.set_amount()
        try:
            cash_doc.remarks = "Payment Collected For Noc"
            cash_doc.cash = self.cash
            cash_doc.cheque = self.cheque

            if cash_doc.cheque:
                cash_doc.cheque_issue_date = self.cheque_issue_date
                cash_doc.cheque_number = self.cheque_number
                cash_doc.account_holder_name = self.account_holder_name
                cash_doc.bank_name = self.bank_name
                cash_doc.cheque_status = "Pending"

            cash_doc.save(ignore_permissions=True)
            cash_doc.collect_water_charges()
            self.set("total_dues", 0)
            frappe.msgprint("Payment Successfully Completed")

            return {
                "message": "Record successfully saved to Water Tax Cash Desk",
                "water_tax_cash_desk": cash_doc.name
            }
        except frappe.ValidationError as ve:
            frappe.log_error(frappe.get_traceback(), "Validation Error in Water Tax Cash Desk")
            frappe.msgprint("Payment Unsuccessfull")
            return {"error": f"Validation error: {ve}"}
        except Exception as e:
            frappe.log_error(frappe.get_traceback(), "Water Tax Cash Desk Insert Error")
            frappe.msgprint("Payment Unsuccessfull")
            return {"error": f"An error occurred: {e}"}    

@frappe.whitelist()
def save_approval_attachments(docname, attachment, remarks, verification_type, action):
    doc = frappe.get_doc("Water Charges Apply for NOC", docname)
    doc.append(
        "approval_attachment",
        {
            "action_by": frappe.session.user,
            "remark": remarks,
            "submittedcomment_datetime": now(),
            "verification_type": verification_type,
            "status": action,
            "attachment": attachment,
        },
    )
    doc.save()
    frappe.db.commit()
       

@frappe.whitelist()
def duplicate_receipt_pdf(receipt_name=None, office_copy=False):
	lang='en'
	if lang:
		frappe.local.lang = lang

	if receipt_name: 
		doc = frappe.get_doc("Water Tax Cash Desk", receipt_name)

	html = render_template("water_tax/water_tax/doctype/water_tax_cash_desk/water_cashdesk_duplicatereceipt.html", {"doc": doc,'office_copy':office_copy }, lang)

	# Generate PDF
	pdf = get_pdf(html)

	if pdf:
		# Return PDF as response
		frappe.local.response.filename = "water_paymetnreceipt.pdf"
		frappe.local.response.filecontent = pdf
		frappe.local.response.type = "download"
	else:
		frappe.throw(_("Pdf Not Generated"))
