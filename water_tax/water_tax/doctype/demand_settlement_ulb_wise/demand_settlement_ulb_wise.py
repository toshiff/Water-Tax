# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.api.tax_calculation import settle_water_demand
from water_tax.schedule_events.water_connection import batch_process as get_water_batches


class DemandSettlementULBWise(Document):
	def before_insert(self):
		filters_ulb = {"ulb": self.ulb}
		self.create_settlement_job_based_on_batch(filters_ulb)

	def create_settlement_job_based_on_batch(self, filters_water):
		water_connection = get_water_batches(batch_size=2500, filters_water=filters_water)
		batch_size=2500
		for i in range(0, len(water_connection), batch_size):
			batch = water_connection[i:i + batch_size]
			frappe.enqueue(self.run_settlement,
				water_batch = batch, timeout=10000,
				queue='long')

	def run_settlement(self, water_batch):
		for water in water_batch:
			settle_water_demand(water.name)

