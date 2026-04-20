# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import flt
from water_tax.utils.water_tax_calculation import get_tax_amount_v2
from water_tax.schedule_events.water_connection import batch_process as get_water_batches
from water_tax.utils.common_utils import water_error_log, generate_excel_file
import json
from water_tax.api.tax_calculation import settle_water_demand

class OutstandingDuesULBWise(Document):
	def after_insert(self):
		filters_water = {"ulb": self.ulb}

		# Deleting only relevant records instead of the entire table
		frappe.db.sql("""
			DELETE FROM `tabWater MIS Summary`
			WHERE ulb = %(ulb)s
		""", filters_water)
		frappe.db.sql("""
			DELETE FROM `tabWater Demand Settlement Log`
			WHERE ulb_city_code = %(ulb)s
		""", filters_water)

		# Commit the delete operation
		frappe.db.commit()

		# Create job for outstanding dues
		self.create_job_for_outstanding_dues(filters_water)

	def create_job_for_outstanding_dues(self, filters_water):
		water_connection = get_water_batches(batch_size=2500, filters_water=filters_water)

		batch_size=2500
		for i in range(0, len(water_connection), batch_size):
			batch = water_connection[i:i + batch_size]
			frappe.enqueue(self.get_outstanding_dues,
				water_batch = batch, timeout=10000,
				queue='long')

	def get_outstanding_dues(self, water_batch):
		for water in water_batch:
			try:
				settle_water_demand(water.name, ignore_mis_summary_update=True)
				tax_amounts = get_tax_amount_v2(water.name,self.ulb)
				tot_current_amt = tot_arear_amt = 0
				current_fees = current_penalty = 0
				arrear_fees = arrear_penalty = 0
				for row in tax_amounts.get("current_fees_data"):
					if row.get("type") == "Fees":
						current_fees += flt(row.get("total_amount"))
					if row.get("type") == "Penalty":
						current_penalty += flt(row.get("total_amount"))
					tot_current_amt += flt(row.get("total_amount"))
				for row in tax_amounts.get("arrears_fees_data"):
					if row.get("type") == "Fees":
						arrear_fees += flt(row.get("total_amount"))
					if row.get("type") == "Penalty":
						arrear_penalty += flt(row.get("total_amount"))
					tot_arear_amt += flt(row.get("total_amount"))
				tot_dues = tot_current_amt + tot_arear_amt
				self.set_outstanding_dues(tot_current_amt, tot_arear_amt, tot_dues,current_fees,current_penalty,arrear_fees,arrear_penalty, water.name)
			except Exception as e:
				water_error_log("get_outstanding_dues(mis_summary)",frappe.get_traceback(),water.name,self.ulb,self.name)


	def set_outstanding_dues(self, tot_current_amt, tot_arear_amt, tot_dues,current_fees,current_penalty,arrear_fees,arrear_penalty,water_id,advance_amount=0):
		mis_summary_id = frappe.db.get_value("Water MIS Summary",{"ulb":self.ulb,"water_id":water_id},"name")
		if mis_summary_id:
			wod = frappe.get_doc("Water MIS Summary",mis_summary_id)
		else:
			wod = frappe.new_doc("Water MIS Summary")
		wod.ulb = self.ulb
		wod.water_id = water_id
		wod.total_dues = tot_dues
		wod.total_current_amount = tot_current_amt
		wod.total_arrear_amount = tot_arear_amt
		wod.current_fees = current_fees
		wod.current_penalty = current_penalty
		wod.arrear_fees = arrear_fees
		wod.arrear_penalty = arrear_penalty
		wod.advance_amount = frappe.db.get_value("Water Demand Settlement Log",{"water_id":water_id},"remaining_payable")
		wod.save(ignore_permissions=True)

	@frappe.whitelist()
	def initiate_excel_downloads(self):
		try: 
			frappe.enqueue(self.generate_file, timeout=10000,
				queue='long')
		except Exception as e:
			self.mis_file_generation_status = "Failed"
			self.save()

	def generate_file(self):
		records = frappe.get_all("Water MIS Summary", filters={'ulb': self.ulb},
			fields=['water_id', 'ulb', "total_arrear_amount", "total_current_amount", "total_dues","advance_amount"])
		generate_excel_file(self, json.dumps(records), attachment_field="demand_report")


