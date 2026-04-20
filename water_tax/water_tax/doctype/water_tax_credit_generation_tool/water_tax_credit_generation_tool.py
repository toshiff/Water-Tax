# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.schedule_events.auto_summary_credit_generation import initiate_ulb_summary_credit
from water_tax.utils.common_utils import water_error_log


class WaterTaxCreditGenerationTool(Document):
	@frappe.whitelist()
	def manauly_create_credit_summary(self):
		try:
			initiate_ulb_summary_credit(self.assessment_year, self.credit_from_date, self.credit_to_date)
			return True
		except Exception as e:
			water_error_log("manauly_create_credit_summary", frappe.get_traceback())
			return False
