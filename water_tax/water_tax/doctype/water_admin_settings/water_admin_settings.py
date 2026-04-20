# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe import _


class WaterAdminSettings(Document):
	def validate(self):
		if self.enable_katta_posting_for_specific_ulb and self.enable_katta_posting_for_all_ulb:
			frappe.throw(_("Katta posting can only be enabled for specific or all ULB at once"))
