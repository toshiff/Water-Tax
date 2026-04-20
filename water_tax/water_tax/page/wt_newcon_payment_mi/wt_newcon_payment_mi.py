import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from datetime import datetime
from collections import defaultdict
import openpyxl
from io import BytesIO
from frappe.utils import getdate
from openpyxl.styles import Alignment, Font

@frappe.whitelist()
def get_newconnection_transactions(page=1, page_size=20, for_pdf=False,for_excel=False, **filters):
    if not (filters.get("from_date") and filters.get("to_date")):
         frappe.throw("please fill required fields")
    page = int(page)
    page_size = int(page_size)
    if for_pdf or for_excel:
        start = 0
        limit_page_length = None
    else:
        start = (page - 1) * page_size
        limit_page_length = page_size
    filter_conditions = {"reference_document_type":"Water Connection"}
    from_date = safe_getdate(filters.get("from_date"))
    to_date = safe_getdate(filters.get("to_date"))
    if filters.get("ulb"):
        filter_conditions["ulb"] = filters["ulb"]
    if filters.get("ward"):
        filter_conditions["ward"] = filters["ward"]
    if filters.get("zone"):
        filter_conditions["zone"] = filters["zone"]
    if filters.get("billing_type"):
        filter_conditions["billing_type"] = filters["billing_type"]

    if from_date and to_date:
        filter_conditions["creation"] = ["between", [from_date, to_date]]


    records = frappe.get_list('Water Credit', filters=filter_conditions,
     fields=[
           'name','water_id','posting_date','amount','ward','zone','credit_type','reference_document_type','reference_document','remark','ulb','created_by',
           "billing_type"
    ],
        limit_start=start,
        limit_page_length=limit_page_length)
    
    ulb_name = {u["name"]: u["ulb_name"] for u in frappe.get_all("ULB", fields=["name", "ulb_name"])}
    for item in records:
        water_connection_doc = frappe.get_doc("Water Connection", item['reference_document'])
        item['security_deposit'] = water_connection_doc.security_deposit
        item['new_connection_charges'] = water_connection_doc.new_connection_charges
        item['meter_charges'] = water_connection_doc.meter_charges
        item['installation_charges'] = water_connection_doc.installation_charges
        item['meterial_charges'] = water_connection_doc.meterial_charges
        item['road_cutting_charges'] = water_connection_doc.road_cutting_charges
        item['illegal_colony_development_charges'] = water_connection_doc.illegal_colony_development_charges
        item['labor_charges'] = water_connection_doc.labor_charges
        item['other_charges'] = water_connection_doc.other_charges
        item['consumer_name'] = water_connection_doc.details_of_applicant[0].applicant_name_english
        item['mobile_number'] = water_connection_doc.details_of_applicant[0].mobile_number
        item['address'] = f"{water_connection_doc.house_no_english}, {water_connection_doc.locality_english}, {water_connection_doc.colony_name}, {water_connection_doc.city}, {water_connection_doc.postal_code}"
        item["ulb_name"] = ulb_name.get(item["ulb"], None)

    total_results = frappe.db.count("Water Credit", filters=filter_conditions)

    if for_pdf:
        return generate_pdf(records)
    if for_excel:
        return generate_excel(records)

    return {
        "results": records,
        "total_results": min(total_results, 500)
    }


def safe_getdate(date_str):
    if not date_str or date_str.lower() == "undefined":
        return None  
    return getdate(date_str)


def generate_pdf(results):
        html_content = frappe.render_template("water_tax/templates/print_formats/water_newconnection_payment_report.html", {
            "transactions": results,
        
        })

        pdf = get_pdf(html_content, {"orientation": "Landscape"})

        frappe.local.response.filename = f"new_connection_payment_report_.pdf"
        frappe.local.response.filecontent = pdf
        frappe.local.response.type = "download"

        return frappe.local.response

def generate_excel(results):
	workbook = openpyxl.Workbook()
	worksheet = workbook.active
	worksheet.title = "Water Transaction Report"
	headers = [
		"ULB Code.", "ULB Name", "Receipt No.", "Water ID/Application Number", "Consumer Name", "Mobile Number", 
		"Mode of Collection", "Billing Type", "Collection Date", "Collected By", "Ward", "Zone", "Address",
		"Security Deposit", "New Connection Charges", "Meter Charges", "Installation Charges",
		"Meterial Charges", "Road Cutting Charges", "Illegal Colony Development Charges",
		"Labour Charges", "Other Charges", "Collected Amount", "Remarks"
	]

	if results:
		ulb = results[0].get("ulb", "")
		ulb_name = results[0].get("ulb_name", "")
		merged_text = f"{ulb} - {ulb_name}"
		worksheet.merge_cells(start_row=1, start_column=1, end_row=2, end_column=len(headers))
		merged_cell = worksheet.cell(row=1, column=1, value=merged_text)
		merged_cell.font = Font(size=12, bold=True)
		merged_cell.alignment = Alignment(horizontal="center", vertical="center")
		
	worksheet.append([])
	worksheet.append(headers)

	for result in results:
		worksheet.append([
			result.get("ulb"),
			result.get("ulb_name"),
			result.get("name"),
			result.get("water_id"),
			result.get("consumer_name"),
			result.get("mobile_number"),
			result.get("credit_type"),
			result.get("billing_type"),
			result.get("posting_date"),
			result.get("created_by"),
			result.get("ward"),
			result.get("zone"),
			result.get("address"),
			result.get("security_deposit"),
			result.get("new_connection_charges"),
			result.get("meter_charges"),
			result.get("installation_charges"),
			result.get("meterial_charges"),
			result.get("road_cutting_charges"),
			result.get("illegal_colony_development_charges"),
			result.get("labor_charges"),
			result.get("other_charges"),
            result.get("amount"),
			result.get("remark")
		])
	excel_file = BytesIO()
	workbook.save(excel_file)
	excel_file.seek(0)
	frappe.local.response.filename = f"{'new_connection_payment_report_'}.xlsx"
	frappe.local.response.filecontent = excel_file.getvalue()
	frappe.local.response.type = "download"
	return frappe.local.response

