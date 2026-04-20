import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from datetime import datetime
from collections import defaultdict
from water_tax.utils.water_tax_calculation import get_tax_amount_v2
from water_tax.api.water_connection import get_arrear_and_current_amount
import openpyxl
from io import BytesIO
import pandas as pd
import weasyprint
from frappe.utils import cstr


@frappe.whitelist()
def get_consumerlist_data(page=1, page_size=50, for_pdf=False, for_excel=False, **filters):
	page, page_size = int(page), int(page_size)
	start, limit_clause = ((page - 1) * page_size, "LIMIT %s OFFSET %s") if not (for_pdf or for_excel) else (0, "")

	conditions = []
	params = []

	if filters.get("zone"):
		conditions.append("w.zone = %s")
		params.append(filters["zone"])
	if filters.get("ward"):
		conditions.append("w.ward = %s")
		params.append(filters["ward"])
	if filters.get("ulb"):
		conditions.append("w.ulb = %s")
		params.append(filters["ulb"])
	if filters.get("billing_type"):
		conditions.append("w.billing_type = %s")
		params.append(filters["billing_type"])

	conditions.append("w.disconnect = 0")
	conditions.append("w.reconnect = 0")
	conditions.append("d.idx = 1")
	
	where_clause = " AND ".join(conditions) if conditions else "1=1"
	query = f"""
		SELECT 
			w.name, w.ulb, w.ward, w.zone, w.colony_name as colony, w.property, w.connection_type,
			w.water_usage_type, w.water_usage_sub_type, w.connection_size,w.billing_type,
			w.locality_english,
			w.old_water_id,
			COALESCE(w.cityulb_name, u.ulb_name) AS ulb_name,
			d.mobile_number, d.applicant_name_english
		FROM `tabWater` w
		LEFT JOIN `tabWater Applicant Details` d ON w.name = d.parent
		LEFT JOIN `tabULB` u ON w.ulb = u.name
		WHERE {where_clause}
		{limit_clause}
	"""
	if not (for_pdf or for_excel):
		params.extend([page_size, start])    
	parent_records = frappe.db.sql(query, params, as_dict=True)
	if not parent_records:
		return {"results": []}

	for parent in parent_records:
		amount_data = get_tax_amount_v2(parent["name"], parent["ulb"])
		taxes_amount = get_arrear_and_current_amount(amount_data)
		total_arrear = taxes_amount.get("a_penalty", 0.00) + taxes_amount.get("a_fees", 0.00)
		total_current = taxes_amount.get("penalty", 0.00) + taxes_amount.get("fees", 0.00)
		total_penalty = taxes_amount.get("penalty", 0.00) + taxes_amount.get("a_penalty", 0.00)
		total_due = total_arrear + total_current
		parent["demand_amount"]="{:.2f}".format(total_due)
		parent["arrear"]="{:.2f}".format(total_arrear)
		parent["current_amount"]="{:.2f}".format(total_current)
		parent["total_penalty"]="{:.2f}".format(total_penalty)
		

	count_params = params[:-2] if not (for_pdf or for_excel) else params  

	if for_pdf:
		return generate_pdf(parent_records)
	if for_excel:
		return generate_excel(parent_records)

	return {
		"results": parent_records,
	}

def generate_pdf(results):
	required_fields = [
		"ulb", "ulb_name", "name", "applicant_name_english", "demand_amount",
		"arrear", "current_amount", "ward", "zone", "colony", "locality_english",
		"mobile_number", "property", "connection_type", "water_usage_type",
		"water_usage_sub_type", "billing_type","connection_size", "old_water_id"
	]

	# Optimize data
	optimized_results = [{key: cstr(result.get(key, "")) for key in required_fields} for result in results]
	html_content = frappe.render_template(
		"water_tax/templates/print_formats/water_arrearconsumer_mis.html",
		{"transactions": optimized_results}
	)
	pdf = get_pdf(html_content, {"orientation": "Landscape"})

	frappe.local.response.filename = f"Water_ArrearMIS.pdf"
	frappe.local.response.filecontent = pdf
	frappe.local.response.type = "download"

	return frappe.local.response


def generate_excel(results):
	clean_results = [dict(record) for record in results]
	column_order = [
		"ulb", "ulb_name", "name","old_water_id","applicant_name_english", "demand_amount", 
		"arrear", "current_amount", "ward", "zone", "colony", "locality_english", 
		"mobile_number", "property", "connection_type", "water_usage_type", 
		"water_usage_sub_type","billing_type", "connection_size"
	]
	column_headers = {
		"ulb": "ULB Code",
		"ulb_name": "ULB Name",
		"name": "Water Connection ID",
		"old_water_id": "Old Water ID",
		"applicant_name_english": "Consumer Name",
		"demand_amount": "Total Due Amount",
		"arrear": "Arrear Amount",
		"current_amount": "Current Amount",
		"ward": "Ward",
		"zone": "Zone",
		"colony": "Colony",
		"locality_english": "Address",
		"mobile_number": "Mobile Number",
		"property": "Property ID",
		"connection_type": "Connection Type",
		"water_usage_type": "Connection Usage Type",
		"water_usage_sub_type": "Connection Usage Sub Type",
		"billing_type": "Billing Type",
		"connection_size": "Connection Size"
	}

	df = pd.DataFrame(clean_results)
	df = df[column_order].rename(columns=column_headers)
	for col in df.columns:
		df[col] = df[col].apply(lambda x: str(x) if isinstance(x, (dict, list, tuple)) else x)

	excel_file = BytesIO()
	df.to_excel(excel_file, index=False, sheet_name="Water Consumer List MIS")
	excel_file.seek(0)

	frappe.local.response.filename = "Water_ArrearMIS.xlsx"
	frappe.local.response.filecontent = excel_file.getvalue()
	frappe.local.response.type = "download"

	return frappe.local.response


