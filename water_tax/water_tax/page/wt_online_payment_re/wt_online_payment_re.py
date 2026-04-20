import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from datetime import datetime
from collections import defaultdict
import openpyxl
from io import BytesIO
from frappe.utils import getdate

@frappe.whitelist()
def get_online_transactions(page=1, page_size=20, for_pdf=False,for_excel=False, **filters):
    page = int(page)
    page_size = int(page_size)
    if for_pdf or for_excel:
        start = 0
        limit_page_length = None
    else:
        start = (page - 1) * page_size
        limit_page_length = page_size
    filter_conditions = {"upi":1,"payment_status":"Completed"}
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

    records = frappe.get_list('Water Tax Cash Desk', filters=filter_conditions,
     fields=[
        'ulb','name','cash','cheque','pos','upi','total_payable', "advance", "payment_received","partial_payment","mode_of_collection","owner",
        'payment_status','mobile_number','consumer_name','water_connection','address','remarks','ward','zone','creation',
        'billing_type','old_water_id'
    ],
        limit_start=start,
        limit_page_length=limit_page_length)
    
    ulb_name = {u["name"]: u["ulb_name"] for u in frappe.get_all("ULB", fields=["name", "ulb_name"])}
    total_amt=0
    for item in records:
        if item['cash']==1:
             item['collection_type']="Cash"
        if item['cheque']==1:
             item['collection_type']="Cheque"
        if item['pos']==1:
             item['collection_type']="POS"
        if item['upi']==1:
             item['collection_type']="UPI"
        if item.partial_payment:
          item['tax_amount'] = item['payment_received']
        else:
          item['tax_amount'] = item['total_payable']
        item["ulb_name"] = ulb_name.get(item["ulb"], None)
        total_amt+=item["tax_amount"]

    total_results = frappe.db.count("Water Tax Cash Desk", filters=filter_conditions)


    if for_pdf:
        return generate_pdf(records,total_amt)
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



def generate_pdf(results,total_amt):
        html_content = frappe.render_template("water_tax/templates/print_formats/water_online_payment_report.html", {
            "transactions": results,"total_amt":total_amt
        
        })

        pdf = get_pdf(html_content, {"orientation": "Landscape"})

        frappe.local.response.filename = f"online_payment_report_.pdf"
        frappe.local.response.filecontent = pdf
        frappe.local.response.type = "download"

        return frappe.local.response

def generate_excel(results):
	workbook = openpyxl.Workbook()
	worksheet = workbook.active
	worksheet.title = "Water Transaction Report"
	headers = ["ULB Code.","ULB Name", "Receipt No.", "Connection ID", "Old Water ID","Consumer Name", "Mobile Number", "Total Payable","Mode of Collection","Payment Status",
                "Collection Date",
                "Billing Type",
                "Collected By",
                "Ward",
                "Zone",
                "Address",
                "Remarks"]
	worksheet.append(headers)
	for result in results:
			worksheet.append([
				result.get("ulb"),
                result.get("ulb_name"),
				result.get("name"),
				result.get("water_connection"),
                result.get("old_water_id"),
				result.get("consumer_name"),
				result.get("mobile_number"),
				result.get("tax_amount"),
				result.get("mode_of_collection"),
				result.get("payment_status"),
				result.get("creation"),
                result.get("billing_type"),
                result.get("owner"),
                result.get("ward"),
				result.get("zone"),
				result.get("address"),
				result.get("remarks"),

			])
	excel_file = BytesIO()
	workbook.save(excel_file)
	excel_file.seek(0)
	frappe.local.response.filename = f"{'online_payment_report_'}.xlsx"
	frappe.local.response.filecontent = excel_file.getvalue()
	frappe.local.response.type = "download"
	return frappe.local.response

