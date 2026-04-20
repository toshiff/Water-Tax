
import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from datetime import datetime
import openpyxl
from io import BytesIO
from collections import defaultdict
from frappe.utils import getdate
@frappe.whitelist()
def get_disconnection_summary(page=1, page_size=20, for_excel=False, for_pdf=False, **filters):
    if not (filters.get("from_date") and filters.get("to_date")):
         frappe.throw("please fill required fields")
    page = int(page)
    page_size = int(page_size)
    start = 0 if for_excel or for_pdf else (page - 1) * page_size
    filter_conditions = []
    if filters.get("connection_id"):
        filter_conditions.append(f"water_connection_id = '{filters['connection_id']}'")
    if filters.get("application_id"):
        filter_conditions.append(f"name = '{filters['application_id']}'")
    if filters.get("ulb_city_code"):
        filter_conditions.append(f"ulb = '{filters['ulb_city_code']}'")
    if filters.get("zone"):
        filter_conditions.append(f"zone = '{filters['zone']}'")
    if filters.get("ward"):
        filter_conditions.append(f"ward = '{filters['ward']}'")
    if filters.get("billing_type"):
        filter_conditions.append(f"billing_type = '{filters['billing_type']}'")
    if filters.get("from_date") and filters.get("to_date"):
        filter_conditions.append(f"DATE(creation) BETWEEN '{filters['from_date']}' AND '{filters['to_date']}'")

    where_clause = f"WHERE {' AND '.join(filter_conditions)}" if filter_conditions else ""

    query = f"""
        SELECT 
            workflow_state, 
            COUNT(name) AS total_count,
            SUM(CASE WHEN disconnection_type = 'Permanent' AND applied_by = 'ULB' THEN 1 ELSE 0 END) AS per_ulb_count,
            SUM(CASE WHEN disconnection_type = 'Temporary' AND applied_by = 'ULB' THEN 1 ELSE 0 END) AS temp_ulb_count,
            SUM(CASE WHEN disconnection_type = 'Temporary' AND applied_by = 'Citizen' THEN 1 ELSE 0 END) AS temp_citizen_count,
            SUM(CASE WHEN disconnection_type = 'Permanent' AND applied_by = 'Citizen' THEN 1 ELSE 0 END) AS per_citizen_count
        FROM `tabWater Disconnection`
        {where_clause}
        GROUP BY workflow_state
        LIMIT {start}, {page_size}
    """
    data = frappe.db.sql(query, as_dict=True)
    if for_excel:
            return generate_excel(data, "Disconnection_Report", "connection_summary")
    if for_pdf:
            return generate_pdf(data,"Disconnection_Report", "connection_summary")
    return data
@frappe.whitelist()
def get_status_wise_transactions(page=1, page_size=20, for_excel=False, for_pdf=False, **filters):
        page = int(page)
        page_size = int(page_size)
        start = 0 if for_excel or for_pdf else (page - 1) * page_size
        limit_page_length = None if for_excel or for_pdf else page_size
        filter_conditions = {}
        from_date = safe_getdate(filters.get("from_date"))
        to_date = safe_getdate(filters.get("to_date"))
        if filters.get("connection_id"):  
            filter_conditions["water_connection_id"] = filters["connection_id"]
        if filters.get("application_id"):  
            filter_conditions["name"] = filters["application_id"]
        if filters.get("zone"):  
            filter_conditions["zone"] = filters["zone"]
        if filters.get("ward"):  
            filter_conditions["ward"] = filters["ward"]
        if filters.get("ulb_city_code"):  
            filter_conditions["ulb"] = filters["ulb_city_code"]
        if filters.get("zone_transaction"):  
            filter_conditions["workflow_state"] = filters["zone_transaction"]
        if filters.get("billing_type"):  
            filter_conditions["billing_type"] = filters["billing_type"]
        if from_date and to_date:
            filter_conditions["creation"] = ["between", [from_date, to_date]]
        results = frappe.get_list(
            "Water Disconnection",
            filters=filter_conditions,
            fields=["ulb","name","workflow_state","connection_type","connection_usage_type as usage_type","ward","zone","water_connection_id as water_connection","colony","applied_by",
            "connection_usage_sub_type as usage_sub_type","connection_size","creation","application_number","consumer_name","mobile_number","disconnection_type","billing_type",
            "disconnection_charges","other_charges","total_charges"],
            order_by="creation Desc",
            limit_start=start,
            limit_page_length=limit_page_length
        )  
        if not results:
           return {
            "results": [],
            "total_results": 0
        }

       
        ulb_name = {u["name"]: u["ulb_name"] for u in frappe.get_all("ULB", fields=["name", "ulb_name"])}
        for parent in results:
            parent["ulb_name"] = ulb_name.get(parent["ulb"], None)

        if for_excel:
            return generate_excel(results, "Disconnection_Report", "status_transactions")
        if for_pdf:
            return generate_pdf(results, "Disconnection_Report", "status_transactions")

        total_results = frappe.db.count("Water Disconnection", filters=filter_conditions)
        return {
            "results": results,
            "total_results": min(total_results, 500)
        }

def safe_getdate(date_str):
    if not date_str or date_str.lower() == "undefined":
        return None  
    return getdate(date_str)

def generate_excel(results, report_title, type_of_report):
        workbook = openpyxl.Workbook()
        worksheet = workbook.active
        worksheet.title = "Collection_Report"

        if results and type_of_report == "connection_summary":
            headers = ["Anpplication Status", "Total Connection ", "Applied By ULB", "Applied By Citizen"]
            worksheet.append(headers)

            for result in results:
                worksheet.append([
                    result.get("workflow_state"),
                    result.get("total_count"),
                    result.get("ulb_count"),
                    result.get("citizen_count")
                ])

        elif results and type_of_report == "status_transactions":
            headers = ["ULB Code","ULB Name", "Disconnection Type","Application No.", "Status", "Applied By","Applied On","Water ID","Consumer Name",
                       "Disconnection Charges","Other Charges","Total Charges","Zone","Ward", "Colony","Mobile No.","Connection Type","Connection Usage Type",
                       "Connection Usage Sub Type","Billing Type","Connection Size","Approved By"]
            worksheet.append(headers)
            for result in results:
                worksheet.append([
                    result.get("ulb"),
                    result.get("ulb_name"),
                    result.get("disconnection_type"),
                    result.get("name"),
                    result.get("workflow_state"),
                    result.get("applied_by"),
                    result.get("creation"),
                    result.get("application_number"),
                    result.get("consumer_name"),
                    result.get("disconnection_charges"),
                    result.get("other_charges"),
                    result.get("total_charges"),
                    result.get("zone"),
                    result.get("ward"),
                    result.get("colony"),
                    result.get("mobile_number"),
                    result.get("connection_type"),
                    result.get("usage_type"),
                    result.get("usage_sub_type"),
                    result.get("billing_type"),
                    result.get("connection_size"),
                    result.get("approved_by")
                ])
        excel_file = BytesIO()
        workbook.save(excel_file)
        excel_file.seek(0)
        frappe.local.response.filename = f"{report_title}.xlsx"
        frappe.local.response.filecontent = excel_file.getvalue()
        frappe.local.response.type = "download"

        return frappe.local.response


def generate_pdf(results,report_title, title):
	html_content = frappe.render_template("water_tax/templates/print_formats/water_disconnection_mis.html", {
		"transactions": results,
		"title": title
	})
	pdf = get_pdf(html_content, {"orientation": "Landscape"})
	frappe.local.response.filename = f"{report_title}_.pdf"
	frappe.local.response.filecontent = pdf
	frappe.local.response.type = "download"
	return frappe.local.response
