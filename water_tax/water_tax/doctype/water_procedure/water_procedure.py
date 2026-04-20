# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
import frappe.utils
from water_tax.utils.common_utils import water_error_log


class WaterProcedure(Document):
	@frappe.whitelist()
	def run_demand_report_procedure(self):
		frappe.enqueue(self._run_demand_report_procedure, queue='long')
		frappe.msgprint("Water Demand Report Procedure has been queued for execution.")

	def _run_demand_report_procedure(self):
		"""Internal method to run the demand report procedure."""
		try:
			frappe.db.sql('CALL `WaterDemandReportData`()')
		except Exception as e:
			error_message = f"Error in running WaterDemandReportData procedure: {str(e)}"
			water_error_log(
				method="Water Demand Report Procedure Error",
				error=error_message,
				water_id="WaterProcedure",
				reference_name=self.name
			)

	@frappe.whitelist()
	def run_water_demand_procedure(self):
		frappe.enqueue(_run_water_demand_procedure, timeout="10000", queue='long')
		frappe.msgprint("Water Billing Demand Procedure for execution.")
		
def _run_water_demand_procedure():
	"""Internal method to run the water demand procedure."""
	try:
		frappe.db.sql('CALL `WaterDemandMain`(NULL)')
		today = frappe.utils.today()
	except Exception as e:
		error_message = f"Error in running WaterDemandMain procedure: {str(e)}"
		water_error_log(
			method="Water Billing Demand Procedure Error",
			error=error_message,
			water_id="WaterProcedure",
			reference_name=f"WaterBillingProcedure-{today}"
		)
