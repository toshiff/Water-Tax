import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from datetime import datetime
from collections import defaultdict
import openpyxl
from io import BytesIO
from water_tax.utils.common_utils import get_ulb_division_map

@frappe.whitelist()
def get_transactions(page=1, page_size=20, for_pdf=False,for_excel=False, **filters):
    page = int(page)
    page_size = int(page_size)
    if for_pdf or for_excel:
        start = 0
        limit_page_length = None
    else:
        start = (page - 1) * page_size
        limit_page_length = page_size
    filter_conditions = {"bill_canceled":0}
    if filters.get('division') and not (filters.get('ulb')):
        ulbs = get_ulb_division_map(d_type="wt_transaction", txt="",searchfield="name",start=0,page_len=1000,filters={"division": filters.get("division")})
        filter_conditions['ulb']=['in',ulbs]

    if filters.get("ulb"):
        filter_conditions["ulb"] = filters["ulb"]
    if filters.get("from_date") and filters.get("to_date"):
        to_date = filters["to_date"] + " 23:59:59.999999" 
        filter_conditions["creation"] = ["between", [filters["from_date"], to_date]]
    elif filters.get("from_date"):
        filter_conditions["creation"] = [">", filters.get("from_date")]
    elif filters.get("to_date"):
        to_date = filters["to_date"] + " 23:59:59.999999"
        filter_conditions["creation"] = ["<", filters.get("to_date")]
    
    ulb_names = frappe.get_all("ULB", fields=["name", "ulb_name", "division"])

    ulb_names_map = {
    ulb.name: {
        "ulb_name": ulb.ulb_name,
        "division": frappe.db.get_value("Division", ulb.division, "division_name") if ulb.division else None
    }
    for ulb in ulb_names
}

    records = frappe.get_list('Water Tax Cash Desk', filters=filter_conditions,
     fields=[
        'ulb','name','cash','cheque','pos','upi','total_payable', "advance", "payment_received","partial_payment","mode_of_collection","owner",
        'payment_status','mobile_number','consumer_name','water_connection','creation','address','remarks'
    ],
        order_by="creation desc",
        limit_start=start,
        limit_page_length=limit_page_length)
    
    for item in records:
        ulb_info = ulb_names_map.get(item['ulb'], {})
        item['ulb_name'] = ulb_info.get('ulb_name')
        item['division'] = ulb_info.get('division')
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

    total_results = frappe.db.count("Water Tax Cash Desk", filters=filter_conditions)
    if for_pdf:
        return generate_pdf(records)
    if for_excel:
        return generate_excel(records)
    return {
        "results": records,
        "total_results": min(total_results, 500)
    }


def generate_pdf(results):
	html_content = frappe.render_template("water_tax/templates/print_formats/water_transaction_report.html", {
		"transactions": results,
	
	})

	pdf = get_pdf(html_content, {"orientation": "Landscape"})

	frappe.local.response.filename = f"water_transaction_report_.pdf"
	frappe.local.response.filecontent = pdf
	frappe.local.response.type = "download"

	return frappe.local.response
def generate_excel(results):
	workbook = openpyxl.Workbook()
	worksheet = workbook.active
	worksheet.title = "Water Transaction Report"
	headers = ["Division","ULB Code.", "ULB Name","Receipt No.", "Connection ID", "Consumer Name", "Mobile Number", "Total Payable","Mode of Collection","Collection Type","Payment Status",
                "Collection Date","Collected By","Remarks"]
	worksheet.append(headers)
	for result in results:
			worksheet.append([
                result.get("division"),
				result.get("ulb"),
                result.get("ulb_name"),
				result.get("name"),
				result.get("water_connection"),
				result.get("consumer_name"),
				result.get("mobile_number"),
				result.get("tax_amount"),
				result.get("mode_of_collection"),
                result.get("collection_type"),
				result.get("payment_status"),
				result.get("creation"),
				result.get("owner"),
				result.get("remarks"),

			])
	excel_file = BytesIO()
	workbook.save(excel_file)
	excel_file.seek(0)
	frappe.local.response.filename = f"{'water_transaction_report'}.xlsx"
	frappe.local.response.filecontent = excel_file.getvalue()
	frappe.local.response.type = "download"
	return frappe.local.response

