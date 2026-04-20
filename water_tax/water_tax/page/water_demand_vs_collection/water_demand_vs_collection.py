import frappe
from frappe.utils import getdate, nowdate
from erpnext.accounts.utils import get_fiscal_year
from frappe.query_builder import functions as fn
from pypika.terms import Case
from io import BytesIO
import openpyxl

@frappe.whitelist()
def search_filter():
	current_fiscal_year = get_fiscal_year(nowdate())[0]
	assessment_year = frappe.get_all("Fiscal Year", filters={"disabled": 0}, fields=["name"])
	divisions_list = frappe.get_all("Division", fields=["name", "division_name"], order_by="name asc")
	divisions = [{"name": f"{division.name} - {division.division_name}", "value": division.name} for division in divisions_list]
	ulbs = frappe.get_all("ULB", fields=["name", "ulb_name", "division"], order_by="name asc")
	 
	mapped_ulb_data = {}
	mapped_division_data = {}

	for ulb in ulbs:
		division = ulb.division
		ulb_key = ulb.name
		if division not in mapped_ulb_data:
			mapped_ulb_data[division] = []
		mapped_ulb_data[division].append({
			"name": f"{ulb.name} - {ulb.ulb_name}",
			"value": ulb.name
		})
		mapped_division_data[ulb_key] = division

	return {
		"mapped_ulb_data": mapped_ulb_data,
		"mapped_division_data": mapped_division_data,
		"divisions": divisions,
		"assessment_year": assessment_year[2:],
		"current_fiscal_year": current_fiscal_year
	}

@frappe.whitelist()
def get_demand_vs_collection(division=None, assessment_year=None, ulb=None, demand_month=None, from_date=None, to_date=None, export_excel=False):
	if not assessment_year:
		frappe.throw("Assessment Year is mandatory")

	month = demand_month
	demand_data = get_demand_data(assessment_year, division, ulb, month)
	collection_data = get_collection_data(assessment_year, division, ulb, from_date, to_date)

	result = {}

	# Merge demand data
	for d in demand_data:
		key = d["ulb"]
		result[key] = {
			"ulb": key,
			"ulb_name": d.get("ulb_name"),
			"division": d.get("division"),
			"division_name": d.get("division_name"),
			"district": d.get("district"),
			"district_name": d.get("district_name"),
			"current_year_demand": d.get("current_year_demand", 0),
			"arrear_demand": d.get("arrear_demand", 0),
			"total_demand": d.get("total_demand", 0),
			"current_year_collection": 0,
			"arrear_collection": 0,
			"total_collection": 0,
			"pos_amount": 0,
			"cs_amount": 0,
			"cq_amount": 0,
			"upi_amount": 0,
			"other_amount": 0
		}

	# Merge collection data
	for c in collection_data:
		key = c["ulb"]
		if key not in result:
			result[key] = {
				"ulb": key,
				"ulb_name": c.get("ulb_name"),
				"division": c.get("division"),
				"division_name": c.get("division_name"),
				"district": c.get("district"),
				"district_name": c.get("district_name"),
				"current_year_demand": 0,
				"arrear_demand": 0,
				"total_demand": 0
			}

		result[key].update({
			"current_year_collection": c.get("current_year_collection", 0),
			"arrear_collection": c.get("arrear_collection", 0),
			"total_collection": c.get("total_collection", 0),
			"pos_amount": c.get("pos_amount", 0),
			"cs_amount": c.get("cs_amount", 0),
			"cq_amount": c.get("cq_amount", 0),
			"upi_amount": c.get("upi_amount", 0),
			"other_amount": c.get("other_amount", 0)
		})

	result = list(result.values())

	if export_excel:
		return generate_excel(result)
	
	return result

def get_demand_data(assessment_year, division=None, ulb=None, month=None):
	WaterTaxDemand = frappe.qb.DocType("Water Tax Summary Demand")

	filters = (WaterTaxDemand.assessment_year <= assessment_year)
	if division:
		filters &= (WaterTaxDemand.division == division)
	if ulb:
		filters &= (WaterTaxDemand.ulb == ulb)

	if month:
		month_int = int(month)
		current_cond = (WaterTaxDemand.assessment_year == assessment_year) & (WaterTaxDemand.month <= month_int)
		arrear_cond = (WaterTaxDemand.assessment_year < assessment_year) | ((WaterTaxDemand.assessment_year == assessment_year) & (WaterTaxDemand.month < month_int))
	else:
		current_cond = (WaterTaxDemand.assessment_year == assessment_year)
		arrear_cond = (WaterTaxDemand.assessment_year < assessment_year)

	data = (
		frappe.qb.from_(WaterTaxDemand)
		.select(
			WaterTaxDemand.ulb,
			WaterTaxDemand.ulb_name,
			WaterTaxDemand.division,
			WaterTaxDemand.division_name,
			WaterTaxDemand.district,
			WaterTaxDemand.district_name,
			fn.Sum(Case().when(current_cond, WaterTaxDemand.amount).else_(0), WaterTaxDemand.enable == 1).as_("current_year_demand"),
			fn.Sum(Case().when(arrear_cond, WaterTaxDemand.amount).else_(0), WaterTaxDemand.enable == 1).as_("arrear_demand")
		)
		.where(filters)
		.groupby(WaterTaxDemand.ulb)
	).run(as_dict=True)

	for r in data:
		r["current_year_demand"] = round((r.get("current_year_demand") or 0) / 100000.0, 2)
		r["arrear_demand"] = round((r.get("arrear_demand") or 0) / 100000.0, 2)
		r["total_demand"] = round(r["current_year_demand"] + r["arrear_demand"], 2)

	return data

def get_collection_data(assessment_year, division=None, ulb=None, from_date=None, to_date=None):
	WaterTaxCredit = frappe.qb.DocType("Water Tax Credit Summary")

	filters = (WaterTaxCredit.assessment_year <= assessment_year)
	if division:
		filters &= (WaterTaxCredit.division == division)
	if ulb:
		filters &= (WaterTaxCredit.ulb == ulb)
	if from_date and to_date:
		filters &= WaterTaxCredit.collection_date.between(getdate(from_date), getdate(to_date))

	data = (
		frappe.qb.from_(WaterTaxCredit)
		.select(
			WaterTaxCredit.ulb,
			WaterTaxCredit.ulb_name,
			WaterTaxCredit.division,
			WaterTaxCredit.division_name,
			WaterTaxCredit.district,
			WaterTaxCredit.district_name,
			fn.Sum(Case().when((WaterTaxCredit.assessment_year == assessment_year) & (WaterTaxCredit.enable == 1),WaterTaxCredit.amount).else_(0)).as_("current_year_collection"),
			fn.Sum(Case().when((WaterTaxCredit.assessment_year < assessment_year) & (WaterTaxCredit.enable == 1), WaterTaxCredit.amount).else_(0)).as_("arrear_collection"),
			fn.Sum(Case().when((WaterTaxCredit.credit_type == "CS") & (WaterTaxCredit.enable == 1), WaterTaxCredit.amount).else_(0)).as_("cs_amount"),
			fn.Sum(Case().when((WaterTaxCredit.credit_type == "POS") & (WaterTaxCredit.enable == 1), WaterTaxCredit.amount).else_(0)).as_("pos_amount"),
			fn.Sum(Case().when((WaterTaxCredit.credit_type == "UPI") & (WaterTaxCredit.enable == 1), WaterTaxCredit.amount).else_(0)).as_("upi_amount"),
			fn.Sum(Case().when((WaterTaxCredit.credit_type == "CQ") & (WaterTaxCredit.enable == 1), WaterTaxCredit.amount).else_(0)).as_("cq_amount"),
			fn.Sum(Case().when((~WaterTaxCredit.credit_type.isin(["CS", "POS", "UPI", "CQ"])) & (WaterTaxCredit.enable == 1), WaterTaxCredit.amount).else_(0)).as_("other_amount")
		)
		.where(filters)
		.groupby(WaterTaxCredit.ulb)
	).run(as_dict=True)

	for r in data:
		r["current_year_collection"] = round((r.get("current_year_collection") or 0) / 100000.0, 2)
		r["arrear_collection"] = round((r.get("arrear_collection") or 0) / 100000.0, 2)
		r["cs_amount"] = round((r.get("cs_amount") or 0) / 100000.0, 2)
		r["pos_amount"] = round((r.get("pos_amount") or 0) / 100000.0, 2)
		r["upi_amount"] = round((r.get("upi_amount") or 0) / 100000.0, 2)
		r["cq_amount"] = round((r.get("cq_amount") or 0) / 100000.0, 2)
		r["other_amount"] = round((r.get("other_amount") or 0) / 100000.0, 2)
		r["total_collection"] = round(r["current_year_collection"] + r["arrear_collection"], 2)

	return data

def generate_excel(results):
	workbook = openpyxl.Workbook()
	worksheet = workbook.active
	worksheet.title = "Water Demand vs Collection Report"

	if results:
		headers = [
			"ULB Code", "ULB Name", "Division Name", "District Name",
			"Current Year Demand (Lakh)", "Arrear Demand (Lakh)", "Total Demand (Lakh)",
			"Current Year Collection (Lakh)", "Arrear Collection (Lakh)", "Total Collection (Lakh)",
			"Cash (Lakh)", "POS (Lakh)", "Cheque (Lakh)", "UPI (Lakh)", "Other (Lakh)"
		]
		worksheet.append(headers)

		for row in results:
			worksheet.append([
				row.get("ulb", ""),
				row.get("ulb_name", ""),
				row.get("division_name", ""),
				row.get("district_name", ""),
				round(row.get("current_year_demand", 0), 2),
				round(row.get("arrear_demand", 0), 2),
				round(row.get("total_demand", 0), 2),
				round(row.get("current_year_collection", 0), 2),
				round(row.get("arrear_collection", 0), 2),
				round(row.get("total_collection", 0), 2),
				round(row.get("cs_amount", 0), 2),
				round(row.get("pos_amount", 0), 2),
				round(row.get("cq_amount", 0), 2),
				round(row.get("upi_amount", 0), 2),
				round(row.get("other_amount", 0), 2),
			])

	excel_file = BytesIO()
	workbook.save(excel_file)
	excel_file.seek(0)

	frappe.local.response.filename = "Water_demand_vs_collection_report.xlsx"
	frappe.local.response.filecontent = excel_file.getvalue()
	frappe.local.response.type = "download"

	return frappe.local.response
