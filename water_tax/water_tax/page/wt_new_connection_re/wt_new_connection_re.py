
import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
import openpyxl
from io import BytesIO
from water_tax.api.water_connection import combine_details, get_ward_zone_and_colony_names_map

@frappe.whitelist()
def get_connection_summary(page=1, page_size=20, for_excel=False, for_pdf=False, **filters):
    if not (filters.get("from_date") and filters.get("to_date")):
         frappe.throw("please fill required fields")
    page = int(page)
    page_size = int(page_size)
    start = 0 if for_excel or for_pdf else (page - 1) * page_size
    filter_conditions = []
    if filters.get("ulb"):
        filter_conditions.append(f"ulb = '{filters['ulb']}'")
    if filters.get("zone"):
        filter_conditions.append(f"zone = '{filters['zone']}'")
    if filters.get("billing_type"):
        filter_conditions.append(f"billing_type = '{filters['billing_type']}'")
    if filters.get("ward"):
        filter_conditions.append(f"ward = '{filters['ward']}'")
    if filters.get("from_date") and filters.get("to_date"):
        filter_conditions.append(f"DATE(creation) BETWEEN '{filters['from_date']}' AND '{filters['to_date']}'")
    where_clause = f"WHERE {' AND '.join(filter_conditions)}" if filter_conditions else ""

    query = f"""
        SELECT 
            workflow_state, 
            COUNT(name) AS total_count,
            SUM(CASE WHEN applied_by = 'ULB' THEN 1 ELSE 0 END) AS ulb_count,
            SUM(CASE WHEN applied_by = 'Citizen' THEN 1 ELSE 0 END) AS citizen_count
        FROM `tabWater Connection`
        {where_clause}
        GROUP BY workflow_state
        LIMIT {start}, {page_size}
    """
    data = frappe.db.sql(query, as_dict=True)
    if for_excel:
            return generate_excel(data, "Connection_Report", "connection_summary")
    if for_pdf:
            return generate_pdf(data,"Connection_Report", "connection_summary")
    return data

@frappe.whitelist()
def get_status_wise_transactions(page=1, page_size=20, for_excel=False, for_pdf=False, **filters):
        page = int(page)
        page_size = int(page_size)
        start = 0 if for_excel or for_pdf else (page - 1) * page_size
        limit_page_length = None if for_excel or for_pdf else page_size

        filters = serialize_filters(filters)
        water_conn = get_water_connections(filters, start, limit_page_length)
        if not water_conn:
           return {
            "results": [],
            "total_results": 0
        }

        water_ids = [record["name"] for record in water_conn]
        applicants_details = get_applicants_details(water_ids)

        lookup_ids = combine_details(water_conn, applicants_details)
        colony_names_lookup, ward_names_lookup, zone_names_lookup = (
            get_ward_zone_and_colony_names_map(
                lookup_ids.colony_ids,
                lookup_ids.ward_ids,
                lookup_ids.zone_ids,
            )
        )

        ulb_names_looksup = {u["name"]: u["ulb_name"] for u in frappe.get_all("ULB", fields=["name", "ulb_name"])}
        for water_data in water_conn:
            colony_name = colony_names_lookup.get(water_data["colony"], "")
            water_data["colony"] = colony_names_lookup.get(water_data["colony"], "")
            water_data["ward"] = ward_names_lookup.get(water_data["ward"], "")
            water_data["zone"] = zone_names_lookup.get(water_data["zone"], "")
            water_data["ulb_name"] =  ulb_names_looksup.get(water_data["ulb"], "")
            address = [water_data.house_no_english] if water_data.house_no_english else []
            if water_data.locality_english:
                address.append(water_data.locality_english)

            if colony_name:
                address.append(colony_name)
            
            water_data["address"] = ", ".join(address) if len(address) else ""

        if for_excel:
            return generate_excel(water_conn, "Connection_Report", "status_transactions")
        if for_pdf:
            return generate_pdf(water_conn, "Connection_Report", "status_transactions")

        total_results = frappe.db.count("Water Connection", filters=filters)
        return {
            "results": water_conn,
            "total_results": min(total_results, 500)
        }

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
            headers = ["ULB Code","ULB Name", "Application No.", "Status", "Applied By","Applied On","Water ID",  "Consumer Name", "Address", "Zone","Ward",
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
                    result.get("applicant_name_english"),
                    result.get("address"),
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
    html_content = frappe.render_template("water_tax/templates/print_formats/water_new_connection_mis.html", {
        "transactions": results,
        "title": title
    })
    pdf = get_pdf(html_content, {"orientation": "Landscape"})
    frappe.local.response.filename = f"{report_title}_.pdf"
    frappe.local.response.filecontent = pdf
    frappe.local.response.type = "download"
    return frappe.local.response

def serialize_filters(filters):
    if "cmd" in filters:
        filters.pop("cmd", None)
    if filters.get("from_date") and filters.get("to_date"):
        to_date = filters["to_date"] + " 23:59:59.999999" # Append time to include the whole day
        filters["creation"] = ["between", [filters["from_date"], to_date]]

    filters.pop("from_date", None)
    filters.pop("to_date", None)
    return filters

def get_water_connections(filters, start, limit_page_length):
     return frappe.get_list(
        "Water Connection",
        filters=filters,
        fields=["ulb","name","workflow_state","ward","zone","approved_by","approval_date","connection_type","water_usage_type",
        "water_usage_sub_type","connection_size","creation","application_number","colony",'owner',"applied_by","billing_type"],
        order_by="creation Desc",
        limit_start=start,
        limit_page_length=limit_page_length
    ) 

def get_applicants_details(water_ids):
    return frappe.get_all(
        "Water Applicant Details",
        filters={"parent": ["in", water_ids]},
        fields=["parent", "mobile_number", "applicant_name_english"]
    )        
