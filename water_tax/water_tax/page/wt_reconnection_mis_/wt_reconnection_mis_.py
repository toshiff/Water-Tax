
import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from datetime import datetime
import openpyxl
from io import BytesIO
from collections import defaultdict
from frappe.utils import getdate
@frappe.whitelist()
def get_reconnection_summary(page=1, page_size=20, for_excel=False, for_pdf=False, **filters):
    if not (filters.get("from_date") and filters.get("to_date")):
         frappe.throw("please fill required fields")
    page = int(page)
    page_size = int(page_size)
    start = 0 if for_excel or for_pdf else (page - 1) * page_size
    filter_conditions = []
    if filters.get("connection_id"):
        filter_conditions.append(f"water_connection = '{filters['connection_id']}'")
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
            SUM(CASE WHEN applied_by = 'ULB' THEN 1 ELSE 0 END) AS ulb_count,
            SUM(CASE WHEN applied_by = 'Citizen' THEN 1 ELSE 0 END) AS citizen_count
        FROM `tabWater Reconnection`
        {where_clause}
        GROUP BY workflow_state
        LIMIT {start}, {page_size}
    """
    data = frappe.db.sql(query, as_dict=True)
    if for_excel:
            return generate_excel(data, "Reconnection_Report", "connection_summary")
    if for_pdf:
            return generate_pdf(data,"Reconnection_Report", "connection_summary")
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
            filter_conditions["water_connection"] = filters["connection_id"]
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
            "Water Reconnection",
            filters=filter_conditions,
            fields=["ulb","name","workflow_state","connection_type","usage_type","ward","zone","water_connection","colony","applied_by",
            "usage_sub_type","connection_size","creation","application_number","processed_by",
            "billing_type"],
            order_by="creation Desc",
            limit_start=start,
            limit_page_length=limit_page_length
        )  
        if not results:
           return {
            "results": [],
            "total_results": 0
        }

        parent_names = [record["name"] for record in results]
        child_records = frappe.get_all(
                "Water Applicant Details",
                filters={"parent": ["in", parent_names]},
                fields=["parent", "mobile_number", "applicant_name_english"]
            )
        child_data = defaultdict(lambda: {"mobile_number": None, "applicant_name_english": None})
        ulb_name = {u["name"]: u["ulb_name"] for u in frappe.get_all("ULB", fields=["name", "ulb_name"])}
        for record in child_records:
            child_data[record["parent"]]["mobile_number"] = record["mobile_number"]
            child_data[record["parent"]]["applicant_name_english"] = record["applicant_name_english"]
        for parent in results:
            child_info = child_data.get(parent["name"], {})
            parent["mobile_number"] = child_info.get("mobile_number")
            parent["consumer_name"] = child_info.get("applicant_name_english")
            parent["ulb_name"] = ulb_name.get(parent["ulb"], None)

        if for_excel:
            return generate_excel(results, "Reconnection_Report", "status_transactions")
        if for_pdf:
            return generate_pdf(results, "Reconnection_Report", "status_transactions")

        total_results = frappe.db.count("Water Reconnection", filters=filter_conditions)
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
            headers = ["ULB Code","ULB Name", "Application No.", "Status", "Applied By","Applied On","Water ID",  "Consumer Name","Zone","Ward",
                       "Colony","Mobile No.","Connection Type","Connection Usage Type","Connection Usage Sub Type","Billing Type","Connection Size","Approved On","Approved By"]
            worksheet.append(headers)

            for result in results:
                worksheet.append([
                    result.get("ulb"),
                    result.get("ulb_name"),
                    result.get("name"),
                    result.get("workflow_state"),
                    result.get("applied_by"),
                    result.get("creation"),
                    result.get("application_number"),
                    result.get("consumer_name"),
                    result.get("zone"),
                    result.get("ward"),
                    result.get("colony"),
                    result.get("mobile_number"),
                    result.get("connection_type"),
                    result.get("water_usage_type"),
                    result.get("water_usage_sub_type"),
                    result.get("billing_type"),
                    result.get("connection_size"),
                    result.get("approval_date"),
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
	html_content = frappe.render_template("water_tax/templates/print_formats/water_reconnection_mis.html", {
		"transactions": results,
		"title": title
	})
	pdf = get_pdf(html_content, {"orientation": "Landscape"})
	frappe.local.response.filename = f"{report_title}_.pdf"
	frappe.local.response.filecontent = pdf
	frappe.local.response.type = "download"
	return frappe.local.response
