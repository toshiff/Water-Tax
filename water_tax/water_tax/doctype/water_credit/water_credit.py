# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.api.tax_calculation import settle_water_demand, create_jv_for_credit as create_jv
from water_tax.utils.common_utils import is_finance_enabled


class WaterCredit(Document):
	def before_save(self):
		self.created_by = self.owner
		self.created_on = self.creation

	def after_insert(self):
		self.run_demand_settlement_before_jv()

	def run_demand_settlement_before_jv(self):
		settle_water_demand(self.water_id)
		
		if is_finance_enabled():
			self.create_jv_for_credit()

	def create_jv_for_credit(self):
		create_jv(self)
		