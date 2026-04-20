# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.api.tax_calculation import settle_water_demand, create_jv_for_demand as create_jv
from water_tax.utils.common_utils import is_finance_enabled, rename_temporarily_named_docs


class WaterDemand(Document):
	def after_insert(self):
		self.run_demand_settlement_before_jv()

	def run_demand_settlement_before_jv(self):
		if self.reason in ["Via Modification", "Automated", "Water Disconnection", "Water Reconnection"]:
			settle_water_demand(self.water_id)

			if is_finance_enabled():
				self.create_jv_for_demand()

	def create_jv_for_demand(self):
		create_jv(self)
		