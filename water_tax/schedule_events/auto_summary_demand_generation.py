import frappe
from frappe.utils import now_datetime
from frappe import _
from water_tax.utils.common_utils import water_error_log
from frappe.query_builder.functions import Sum
from water_tax.utils.common_utils import get_demand_table_name

def initiate_summary_demand(assessment_year=None, ulb=None, month=None):
	try:
		get_demand_name = get_demand_table_name(ulb)
		WaterDemand = frappe.qb.DocType(get_demand_name)

		if assessment_year and ulb and not month:
			month_list = (
				frappe.qb.from_(WaterDemand)
				.select(WaterDemand.month)
				.where(
					(WaterDemand.assessment_year == assessment_year) &
					(WaterDemand.ulb == ulb) &
					(WaterDemand.cancelled == 0)
				)
				.distinct()
			).run(as_dict=True)
		else:
			month_list = [{"month": month}]

		for row in month_list:
			frappe.enqueue(
				create_summary_demand_record,
				assessment_year=assessment_year,
				ulb=ulb,
				month=row.get("month"),
				queue='long',
				timeout=7200
			)
	except Exception:
		water_error_log("initiate_summary_demand", frappe.get_traceback())


def create_summary_demand_record(assessment_year, ulb, month=None):
	try:
		get_demand_name = get_demand_table_name(ulb)
		WaterDemand = frappe.qb.DocType(get_demand_name)

		if assessment_year and ulb and not month:
			result = (
				frappe.qb.from_(WaterDemand)
				.select(WaterDemand.ulb, WaterDemand.month)
				.where(
					(WaterDemand.assessment_year == assessment_year) &
					(WaterDemand.ulb == ulb) &
					(WaterDemand.cancelled == 0)
				)
				.distinct()
			).run(as_dict=True)
		else:
			result = [{"month": month}]

		for row in result:
			all_month = row.get("month")
			summary_demand_result_dict = process_and_get_summary_demand(assessment_year, ulb, all_month)
			summary_demand_result_dict = next(iter(summary_demand_result_dict), {})

			amount = summary_demand_result_dict.get("amount", 0.0)
			if amount and float(amount) > 0:
				insert_summary_demand_doc(assessment_year, ulb, all_month, amount)

	except Exception:
		water_error_log("create_summary_demand_record", frappe.get_traceback())



def insert_summary_demand_doc(assessment_year, ulb, month, amount):
	try:
		# Disable existing data
		disable_existing_summary_demand_data(assessment_year, ulb, month)

		# Create new doc
		demand_doc = frappe.new_doc("Water Tax Summary Demand")
		demand_doc.assessment_year = assessment_year
		demand_doc.ulb = ulb
		demand_doc.month = month
		demand_doc.enable = True
		demand_doc.amount = amount

		demand_doc.flags.ignore_permissions = True
		demand_doc.insert()

		frappe.db.commit()
	except Exception:
		water_error_log("insert_summary_demand_doc", frappe.get_traceback())


def process_and_get_summary_demand(assessment_year, ulb, month):
	try:
		get_demand_name = get_demand_table_name(ulb)
		WaterDemand = frappe.qb.DocType(get_demand_name)
		query = (
			frappe.qb.from_(WaterDemand)
			.select(Sum(WaterDemand.amount).as_("amount"))
			.where(
				(WaterDemand.ulb == ulb) &
				(WaterDemand.assessment_year == assessment_year) &
				(WaterDemand.month == month) &
				(WaterDemand.cancelled == 0)
			)
		)
		demand_summary_result = query.run(as_dict=True)
		return demand_summary_result
	except Exception:
		water_error_log("process_and_get_summary_demand", frappe.get_traceback())


def disable_existing_summary_demand_data(assessment_year, ulb, month):
	try:
		existing_summary_demand = frappe.get_all(
			"Water Tax Summary Demand",
			filters={
				"assessment_year": assessment_year,
				"ulb": ulb,
				"month": month,
				"enable": True,
			},
			pluck="name"
		)

		if existing_summary_demand:
			DemandSummary = frappe.qb.DocType("Water Tax Summary Demand")
			frappe.qb.update(DemandSummary).set(
				DemandSummary.enable, 0
			).where(
				DemandSummary.name.isin(existing_summary_demand)
			).run()
	except Exception:
		water_error_log("disable_existing_summary_demand_data", frappe.get_traceback())
