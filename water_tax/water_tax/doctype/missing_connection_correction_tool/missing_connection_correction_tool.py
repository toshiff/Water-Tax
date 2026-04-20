# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.utils.common_utils import water_error_log
from frappe.utils import getdate
from frappe import _


class MissingConnectionCorrectionTool(Document):
	def before_insert(self):
		self.get_correction_items()

	def get_correction_items(self):
		self.get_missing_water_ids()
		if not len(self.correction_item) >= 1:
			frappe.throw(_("No Records Found"))

	def get_missing_water_ids(self):

		water_from_missing_connection = frappe.get_all("Water",
			filters = {"ulb": self.ulb,
				"water_missing_connection_reference": ["not in", ['', None]]
			}, fields=["name", "water_missing_connection_reference"])


		_missing_water_ids = [entry.water_missing_connection_reference for entry in water_from_missing_connection] 
		
		missing_water_ids = frappe.get_all("Water Missing Connection Creation",
			filters= {"ulb": self.ulb, "name": ["not in", _missing_water_ids]},
			fields=["name", "creation"])


		for entry in missing_water_ids:
			self.append("correction_item",
				{
					"reference_document_type": "Water Missing Connection Creation",
					"reference_document": entry.name,
					"created_on": entry.creation,
				},
			)

	@frappe.whitelist()
	def create_water_id(self):
		for missing_details in self.correction_item:
			try:
				if frappe.db.exists("Water", {"water_missing_connection_reference": missing_details.reference_document}):
					continue
				doc = frappe.get_doc(missing_details.reference_document_type, missing_details.reference_document)
				water_id = doc.create_water(confirmation=False)
			except Exception as e:
				water_error_log("create_water_id",
					error=frappe.get_traceback(),
					ulb=self.ulb,
					reference_name=missing_details.reference_document)
				frappe.db.commit()
		
		self.repost_status = "Completed"
		self.save(ignore_permissions=True)
		frappe.msgprint(_("Missing ID Created"))
