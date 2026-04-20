import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from water_tax.utils.water_tax_calculation import get_tax_amount_v2
from water_tax.api.water_connection import get_arrear_and_current_amount
import openpyxl
from io import BytesIO  
from datetime import datetime, timedelta


@frappe.whitelist()
def get_consumerdefaulter_data(page=1, page_size=20, for_pdf=False, for_excel=False, **filters):
    page = int(page)
    page_size = int(page_size)
    start = 0 if for_pdf or for_excel else (page - 1) * page_size  
    limit_page_length = None if for_pdf or for_excel else page_size
    mnth = filters.get("months")
    months = 3 if not mnth else int(mnth)
    conditions = ["w.disconnect = 0", "w.reconnect = 0"]
    if filters.get("water_id"):
        conditions.append(f"w.name = '{filters['water_id']}'")
    if filters.get("zone"):
        conditions.append(f"w.zone = '{filters['zone']}'")
    if filters.get("ward"):
        conditions.append(f"w.ward = '{filters['ward']}'")
    if filters.get("ulb"):
        conditions.append(f"w.ulb = '{filters['ulb']}'")
 
    months_ago_date = (datetime.today() - timedelta(days=months * 30)).strftime('%Y-%m-%d')
    where_clause = " AND ".join(conditions)
    where_clause = f"WHERE {where_clause}" if where_clause else ""

    count_query = f"""
        SELECT COUNT(w.name) AS total_count
        FROM `tabWater` w
        LEFT JOIN `tabWater Credit` wc 
            ON wc.water_id = w.name 
            AND DATE(wc.creation) >= '{months_ago_date}'
        {where_clause}
        AND wc.water_id IS NULL
    """
    total_count = frappe.db.sql(count_query, as_dict=1, debug=1)[0]["total_count"]
    limit_clause = "" if for_pdf or for_excel else f"LIMIT {start}, {limit_page_length}"
    query = f"""
        SELECT w.name, w.ulb, w.ward, w.zone, w.colony, w.connection_type, 
               w.locality_english, w.colony_name, 
               wad.applicant_name_english, wad.mobile_number
        FROM `tabWater` w
        LEFT JOIN `tabWater Credit` wc 
            ON wc.water_id = w.name 
            AND DATE(wc.creation) >= '{months_ago_date}'
        LEFT JOIN `tabWater Applicant Details` wad
            ON wad.parent = w.name  
            AND wad.parenttype = 'Water'
        {where_clause}
        AND wc.water_id IS NULL  
        ORDER BY w.name DESC
        {limit_clause}
    """
    result = frappe.db.sql(query, as_dict=1, debug=1)
    ulb_map = {u["name"]: u["ulb_name"] for u in frappe.get_all("ULB", fields=["name", "ulb_name"])}
    colony_map = {c["name"]: c["colony"] for c in frappe.get_all("Colony", fields=["name", "colony"])}

    for parent in result:
        amount_data = get_tax_amount_v2(parent.name, parent.ulb)
        taxes_amount = get_arrear_and_current_amount(amount_data)
        total_arrear = taxes_amount.get('a_penalty', 0.00) + taxes_amount.get('a_fees', 0.00)
        total_current = taxes_amount.get('penalty', 0.00) + taxes_amount.get('fees', 0.00)
        total_penalty = taxes_amount.get('penalty', 0.00) + taxes_amount.get('a_penalty', 0.00)
        total_current_due = total_current + total_arrear
        parent.update({
            "current_amount": f"{taxes_amount.get('fees', 0.00):.2f}",
            "arrear": f"{taxes_amount.get('a_fees', 0.00):.2f}",
            "penalty": f"{total_penalty:.2f}",
            "total_due_amount": f"{total_current_due:.2f}",
            "ulb_name": ulb_map.get(parent["ulb"], None),
            "colony": colony_map.get(parent["colony"], None),
            "due_from":months_ago_date
        })

    if for_pdf:
        return generate_pdf(result)
    if for_excel:
        return generate_excel(result)

    return {
        "results": result,
        "total_results": total_count,
    }



def generate_excel(results):
        workbook = openpyxl.Workbook()
        worksheet = workbook.active
        worksheet.title = "Water Defaulter Consumer MIS"
        headers = ["ULB Code.","ULB Name", "Water Connection ID", "Consumer Name", "Amount", "Penalty", "Arrear Amount","Total Amount","Ward","Zone",
                    "Colony","Address","Mobile Number","Property ID","Connection Type","Connection Usage Type","Connection Usage Sub Type","Connection Size"]
        worksheet.append(headers)
        for result in results:
                worksheet.append([
                    result.get("ulb"),
                    result.get("ulb_name"),
                    result.get("name"),
                    result.get("applicant_name_english"),
                    result.get("current_amount"),
                    result.get("penalty"),
                    result.get("arrear"),
                    result.get("total_due_amount"),
                    result.get("zone"),
                    result.get("ward"),
                    result.get("colony"),
                    result.get("locality_english"),
                    result.get("mobile_number"),
                    result.get("property"),
                    result.get("connection_type"),
                    result.get("water_usage_type"),
                    result.get("water_usage_sub_type"),
                    result.get("connection_size")

                ])
        excel_file = BytesIO()
        workbook.save(excel_file)
        excel_file.seek(0)
        frappe.local.response.filename = f"{'Water_DefaulterMIS'}.xlsx"
        frappe.local.response.filecontent = excel_file.getvalue()
        frappe.local.response.type = "download"
        return frappe.local.response

def generate_pdf(results):
	html_content = frappe.render_template("water_tax/templates/print_formats/water_defaulter_mis.html", {
		"transactions": results
	})
	pdf = get_pdf(html_content, {"orientation": "Landscape"})
	frappe.local.response.filename = f"Water_DefaulterMIS_.pdf"
	frappe.local.response.filecontent = pdf
	frappe.local.response.type = "download"
	return frappe.local.response