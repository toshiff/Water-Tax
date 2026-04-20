# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.schedule_events.auto_summary_demand_generation import initiate_summary_demand
from water_tax.utils.common_utils import water_error_log

class WaterTaxDemandGenerationTool(Document):
	@frappe.whitelist()
	def manauly_create_demand_summary(self):
		try:
			initiate_summary_demand(self.assessment_year, self.ulb, self.month)
			return True
		except Exception as e:
			water_error_log("manauly_create_demand_summary", frappe.get_traceback())
			return False
