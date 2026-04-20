import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from datetime import datetime
from water_tax.utils.water_tax_calculation import get_tax_amount_v2
from water_tax.api.water_connection import get_arrear_and_current_amount
import openpyxl
from io import BytesIO  
from datetime import datetime, timedelta
from frappe.utils.file_manager import save_file_on_filesystem
from water_tax.utils.common_utils import water_error_log 
from frappe.utils import now_datetime, random_string
from water_tax.utils.print_utils import set_timeout_parameter

@frappe.whitelist()
def get_consumerdefaulter_data(from_amount=0, to_amount=0, **filters):
    from_amount=int(filters.get('amount_from'))
    to_amount=int(filters.get('amount_to'))
    months_ago_date, where_conditions = get_query_conditions(filters)    
    ulb_map = {u["name"]: u["ulb_name"] for u in frappe.get_all("ULB", fields=["name", "ulb_name"])}
    colony_map = {c["name"]: c["colony"] for c in frappe.get_all("Colony", fields=["name", "colony"])}
    frappe.msgprint(_("Job enqueued to generate file in background for download "))
    job = frappe.enqueue(
            method=generate_file,
            queue='long',
            timeout=30000,
            months_ago_date=months_ago_date,
            where_conditions=where_conditions,
            ulb_map=ulb_map,
            colony_map=colony_map,
            months_ago=months_ago_date,
            from_amount=from_amount,
            to_amount=to_amount,
            filters=filters,
        )     

def get_amounts_details(record):
    amount_data = get_tax_amount_v2(record.name, record.ulb)
    taxes_amount = get_arrear_and_current_amount(amount_data)
    total_current = taxes_amount.get('penalty', 0.00) + taxes_amount.get('fees', 0.00)
    total_arrear = taxes_amount.get('a_penalty', 0.00) + taxes_amount.get('a_fees', 0.00)
    current_penalty = taxes_amount.get('penalty', 0.00)
    arrear_penalty = taxes_amount.get('a_penalty', 0.00)
    total_penalty = current_penalty + arrear_penalty

    return frappe._dict({
        "current_fees": taxes_amount.get('fees', 0.00),
        "arrear_fees": taxes_amount.get('a_fees', 0.00),
        "total_arrear": total_arrear,
        "total_current":  total_current,
        "arrear_penalty":  arrear_penalty,
        "current_penalty":  current_penalty,
        "total_penalty":  total_penalty,
        "total_current_due":  total_current + total_arrear
    })
    
    
def get_query_conditions(filters):
    mnth = filters.get("months")
    months = 1 if not mnth else int(mnth)
    conditions = ["w.disconnect = 0", "w.reconnect = 0"]
    if filters.get("water_id"):
        conditions.append(f"w.name = '{filters.get('water_id')}'")
    if filters.get("zone"):
        conditions.append(f"w.zone = '{filters.get('zone')}'")
    if filters.get("ward"):
        conditions.append(f"w.ward = '{filters.get('ward')}'")
    if filters.get("ulb"):
        conditions.append(f"w.ulb = '{filters.get('ulb')}'")
    if filters.get("billing_type"):
        conditions.append(f"w.billing_type = '{filters.get('billing_type')}'")
 
    months_ago_date = (datetime.today() - timedelta(days=months * 30)).strftime("%Y-%m-%d")
    where_clause = " AND ".join(conditions)
    where_clause = f"WHERE {where_clause}" if where_clause else ""

    return months_ago_date, where_clause

def get_consumer_list(date, where_condition):
    '''
        identify the defaulters which have not paid their bills from a specific time period 
    '''
    query = f"""
        SELECT 
        w.name, w.ulb, w.ward, w.zone, w.colony, w.connection_type, 
               CONCAT(w.house_no_english, ' ', w.locality_english, ' ', w.postal_code) as address,w.locality_english, w.colony_name,w.billing_type, w.old_water_id,
               wad.applicant_name_english, wad.mobile_number
    
        FROM `tabWater` w
        LEFT JOIN `tabWater Applicant Details` wad
            ON wad.parent = w.name  
            AND wad.parenttype = 'Water'
        {where_condition}
        ORDER BY w.name DESC
    """
    return frappe.db.sql(query, as_dict=1, debug=1)

def filter_on_from_and_to_amount(total_amount, from_amount, to_amount, amount_status,):
    amount_status=False
    if from_amount and to_amount:
        amount_status = from_amount <= total_amount <= to_amount
    elif from_amount:
        amount_status = from_amount <= total_amount
    elif to_amount:
        amount_status = total_amount <= to_amount
    return amount_status


def filter_defaulters(result,ulb_map,colony_map,months_ago_date,from_amount,to_amount):
    filtered_result = []
    for i  in range(len(result)):
        amounts_details = get_amounts_details(result[i])
        amount_status = True
        if from_amount or to_amount:
            amount_status = filter_on_from_and_to_amount(amounts_details.total_arrear, from_amount, to_amount, amount_status)
        
        if amount_status: 
            result[i].update({
                "current_amount": f"{amounts_details.current_fees:.2f}",
                "arrear": f"{amounts_details.total_arrear:.2f}",
                "arrear_penalty": f"{amounts_details.arrear_penalty:.2f}",
                "current_penalty": f"{amounts_details.current_penalty:.2f}",
                "penalty": f"{amounts_details.total_penalty:.2f}",
                "total_due_amount": f"{amounts_details.total_current_due:.2f}",
                "ulb_name": ulb_map.get(result[i]["ulb"], None),
                "colony": colony_map.get(result[i]["colony"], None),
                "due_from": months_ago_date
            })
            if amounts_details.total_arrear>1:
                filtered_result.append(result[i])
    return  filtered_result

def generate_file(months_ago_date,where_conditions,ulb_map,colony_map,months_ago,from_amount,to_amount,filters):
        set_timeout_parameter()
        doc = get_defaulter_list_download_doc(filters)
        try:
            result =  get_consumer_list(months_ago_date, where_conditions)
            defaulter_list=filter_defaulters(result,ulb_map,colony_map,months_ago,from_amount,to_amount)
            total_records  = len(defaulter_list)
            if len(defaulter_list) == 0:
                frappe.db.set_value("Defaulter List Download", doc.name, "status", "No Defaulter Found")
                frappe.db.set_value("Defaulter List Download", doc.name, "total_records", total_records)
                return
            timestamp = now_datetime().strftime("%Y%m%d%H%M%S")
            unique_id = random_string(6)
            excel_bytes = get_excel(defaulter_list)
            file_name=f"Defaulter-List-{timestamp}-{unique_id}.xlsx"
            save_file_to_doc(doc, file_name, excel_bytes)
            frappe.db.set_value("Defaulter List Download", doc.name, "total_records", total_records)
            frappe.db.set_value("Defaulter List Download", doc.name, "status", "Completed")
        except Exception as e:
            trace = frappe.get_traceback()
            water_error_log("defaulter_list_generate_pdf", trace, "", filters.get('ulb'))
            frappe.db.set_value("Defaulter List Download", doc.name, "status", "Failed")

def get_defaulter_list_download_doc(filters):
    ulb=filters.get("ulb")
    new_list = frappe.new_doc("Defaulter List Download")
    new_list.ulb = ulb
    new_list.ward = filters.get("ward")
    new_list.zone = filters.get("zone")
    new_list.name_ulb=frappe.get_value("ULB", {"name": ulb}, "ulb_name")
    new_list.owners = frappe.session.user 
    new_list.insert(ignore_permissions=True)
    frappe.db.commit()
    return new_list

def save_file_to_doc(doc, filename, excel_bytes):
    file = save_file_on_filesystem(filename, excel_bytes)
    doc.reload()
    doc.status = "Completed"
    doc.set("pdf_generate", file.get("file_url"))
    doc.save(ignore_permissions=True)

def get_excel(records):
    workbook = openpyxl.Workbook()
    worksheet = workbook.active
    worksheet.title = "Water Defaulter Consumer MIS"
    headers = [
        "ULB Code.","ULB Name", "Water Connection ID", "Old Consumer ID",
        "Consumer Name", "Amount", "Current Penalty", "Arrear Penalty",
        "Total Penalty", "Arrear Amount","Total Amount","Ward",
        "Zone", "Colony", "Address", "Mobile Number",
        "Property ID", "Connection Type", "Connection Usage Type",
        "Connection Usage Sub Type", "Billing Type", "Connection Size"
    ]
    worksheet.append(headers)
    for record in records:
        worksheet.append([
        record.get("ulb"),
        record.get("ulb_name"),
        record.get("name"),
        record.get("old_water_id", ""),
        record.get("applicant_name_english"),
        record.get("current_amount"),
        record.get("current_penalty"),
        record.get("arrear_penalty"),
        record.get("penalty"),
        record.get("arrear"),
        record.get("total_due_amount"),
        record.get("ward"),
        record.get("zone"),
        record.get("colony"),
        record.get("address"),
        record.get("mobile_number"),
        record.get("property"),
        record.get("connection_type"),
        record.get("water_usage_type"),
        record.get("water_usage_sub_type"),
        record.get("billing_type"),
        record.get("connection_size")
    ])
    file = BytesIO()
    workbook.save(file)
    file.seek(0) 
    return file.getvalue()


