# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class WaterDemandBillingULBWiseBulk(Document):
	@frappe.whitelist()
	def bulk_ulb_wise_billing(self):
		for row in self.water_tax_bulk_ulb_selection:
			water_doc = frappe.new_doc("Demand Billing ULB Wise")
			water_doc.ulb = row.ulb_city_code
			water_doc.posting_date = self.posting_date
			water_doc.month = self.month
			water_doc.year = self.year
			water_doc.insert(ignore_permissions=True)
