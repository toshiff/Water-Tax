# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe import _
from frappe.utils import getdate
from water_tax.utils.common_utils import water_error_log

class PaymentCorrectionTool(Document):

	def before_insert(self):
		self.get_correction_items()

	def get_correction_items(self):
		self.get_cash_desk_entry_with_missing_credit()
		if not len(self.correction_item) >= 1:
			frappe.throw(_("No Records Found"))

	def get_cash_desk_entry_with_missing_credit(self):

		filters = {
				"ulb": self.ulb,
				"payment_status": ["in", ["Pending", "Completed"]]
			}
		
		if self.mode_of_collection:
			filters["mode_of_collection"] = self.mode_of_collection

		cash_desk_entries = frappe.get_all("Water Tax Cash Desk",
			filters= filters,
			fields=["name", "creation", "payment_status", "mode_of_collection"])

		credits = frappe.get_all("Water Credit",
			filters = {"ulb": self.ulb,
				"reference_document_type": "Water Tax Cash Desk"
			}, fields=["name", "reference_document"])
		
		# cs_entries_name = [entry.name for entry in cash_desk_entries] 
		cr_entries_name = [entry.reference_document for entry in credits]		

		for entry in cash_desk_entries:
			if entry.name not in cr_entries_name:
				self.append("correction_item",
					{
						"reference_document_type": "Water Tax Cash Desk",
						"reference_document": entry.name,
						"created_on": entry.creation,
						"mode_of_collection": entry.mode_of_collection
					},
				)

	@frappe.whitelist()
	def create_credit_or_cashdesk_for_missing_records(self):
		for missing_details in self.correction_item:
			try:
				doc = frappe.get_doc(missing_details.reference_document_type, missing_details.reference_document)
				if missing_details.reference_document_type == "Water Tax Cash Desk":
					if frappe.db.exists("Water Credit", {"reference_document": doc.name}):
						continue

					doc.collect_water_charges(date=getdate(missing_details.created_on))
			except Exception as e:
				water_error_log("create_credit_or_cashdesk_for_missing_records",
					error=frappe.get_traceback(),
					ulb=self.ulb,
					reference_name=missing_details.reference_document)
				frappe.db.commit()
		
		self.repost_status = "Completed"
		self.save(ignore_permissions=True)
		frappe.msgprint(_("Payment Correction Completed"))
