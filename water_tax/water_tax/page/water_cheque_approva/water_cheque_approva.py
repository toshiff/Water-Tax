import frappe 
from frappe import _
import json 
from datetime import datetime
from water_tax.api.tax_calculation import initiate_jv_for_new_connection
from water_tax.api.tax_calculation import initiate_jv_for_disconnetion_and_reconnection
from water_tax.utils.common_utils import is_finance_enabled, get_demand_table_name
from frappe.utils import getdate
from water_tax.api.tax_calculation import settle_water_demand
from frappe.utils import today

@frappe.whitelist()
def search_applications(**kwargs):
    if not kwargs:
        return []

    applied_filters = frappe.parse_json(kwargs)
    query_filters = []
    
    field_mapping = {
    "ulb": "c.ulb",    
    "cheque_collection_date": "DATE(c.creation)",
    "user_id": "c.user_id",
    "cheque_number": "c.cheque_number",
    "water_connection": "c.water_connection",
    }
    for field, db_field in field_mapping.items():
        if applied_filters.get(field):
            query_filters.append(
                "{0} = {1}".format(db_field, frappe.db.escape(applied_filters[field]))
            )

    query_filters_str = " AND ".join(query_filters)
    sql_query = """
        SELECT c.name 
        FROM `tabWater Cheque Payment` c
        LEFT JOIN `tabWater Credit` wc
        ON wc.reference_document_type = c.source_doctype
        AND wc.reference_document = c.source_id
        AND wc.amount = c.amount
        WHERE 1 = 1 {filters}
        AND wc.is_day_closed = 1
        ORDER BY c.cheque_issue_date DESC
    """.format(
        filters=" AND " + query_filters_str if query_filters_str else "",
    )
    result = frappe.db.sql(sql_query, as_dict=1)
    return [frappe.get_doc("Water Cheque Payment", res.name) for res in result]


@frappe.whitelist()
def day_closure_status(source_id):
    # Construct the JSON string dynamically
    json_data = f'{{"reference_document": "{source_id}"}}'

    sql_query = """
        SELECT name,day_closure_status, day_closure_date, day_closed_by
        FROM `tabWater Day Closure Log` 
        WHERE JSON_CONTAINS(cash_desk_ids, %s)
    """
    # Execute the SQL query with the formatted JSON string
    result = frappe.db.sql(sql_query, (json_data,), as_dict=True)
    
    # If not found, try using the source_id as the reference_document
    if not result:
        reference_name = frappe.db.get_value("Water Credit", {"reference_document": source_id}, "name")
        if reference_name:
            json_data = f'{{"name": "{reference_name}"}}'
            result = frappe.db.sql(sql_query, (json_data,), as_dict=True)

    return result[0]



@frappe.whitelist()
def settle_cheque_amount(data):
    if isinstance(data, str): 
        data = json.loads(data) 
    if data.get('source_doctype')  == "Water Connection" and is_finance_enabled():
        doc = frappe.get_doc("Water Connection", data.get('source_id'))
        new_connection_amounts_map = {
            "security_deposit": doc.get("security_deposit"),
            "installation_charges": doc.get("installation_charges"),
            "new_connection_charges": doc.get("new_connection_charges"),
            "material_charges": doc.get("meterial_charges"),
            "other_charges": doc.get("other_charges"),
            "labour_charges": doc.get("labor_charges"),
            "meter_charges": doc.get("meter_charges"),
            "road_cutting_charges": doc.get("road_cutting_charges"),
            "illegal_colony_development_charges": doc.get("illegal_colony_development_charges")
        } 

        initiate_jv_for_new_connection(new_connection_amounts_map, doc.get("ulb", None),
            doc.get("name", None), frappe.db.get_value("Company", doc.ulb, "default_cash_account"))
        
        
    elif data.get('source_doctype')  == "Water Reconnection" and is_finance_enabled():
        doc = frappe.get_doc("Water Reconnection", data.get('source_id'))
        initiate_jv_for_disconnetion_and_reconnection(doc)

    elif data.get('source_doctype')  == "Water Disconnection" and is_finance_enabled():
        doc = frappe.get_doc("Water Disconnection", data.get('source_id'))
        initiate_jv_for_disconnetion_and_reconnection(doc)

    else:
        create_credit(data)
    
@frappe.whitelist()
def create_credit(data):
    if isinstance(data, str): 
        data = json.loads(data) 
    new_doc = frappe.new_doc("Water Credit")  
    new_doc.amount = data.get('amount')  
    new_doc.posting_date = data.get('cheque_issue_date')  
    new_doc.reference_document_type = data.get('source_doctype') 
    new_doc.reference_document = data.get('source_id') 
    new_doc.ulb = data.get('ulb') 
    new_doc.created_by = data.get('user_id') 
    new_doc.water_id = data.get('water_connection') 
    new_doc.credit_type = "Cheque Payment"
    new_doc.assessment_year = get_fiscal_year( datetime.strptime(data.get('cheque_issue_date'), '%Y-%m-%d').date())
    date_obj = datetime.strptime(data.get('cheque_issue_date') , '%Y-%m-%d')
    month_number = date_obj.month
    new_doc.month = month_number
    new_doc.receipt_date = data.get('cheque_clear_date')
    new_doc.remark = data.get('remark')
    new_doc.insert()  
    return new_doc.name  

@frappe.whitelist()
def create_demand(data):
    if isinstance(data, str): 
        data = json.loads(data) 
        
    parent_docname = data.get('ulb')
    fs_yr = get_fiscal_year( datetime.strptime(data.get('cheque_issue_date'), '%Y-%m-%d').date())
    result = frappe.db.sql('SELECT percentage_of_total_amount,minimum_amount FROM `tabCheque Bounce` WHERE parent = %s and fiscal_year =%s', (parent_docname,fs_yr),as_dict=1)
    tot_amt = 0
    if result:
        prc_amt = (result[0].percentage_of_total_amount/100)*data.get('amount')
        
        if result[0].minimum_amount:
            if prc_amt < result[0].minimum_amount:
                tot_amt = result[0].minimum_amount
            else:
                tot_amt = prc_amt
                
        else:
            tot_amt = prc_amt
    else:
        tot_amt = 0
    
    new_doc = frappe.new_doc(get_demand_table_name(data.get('ulb')))  
    new_doc.amount = tot_amt
    new_doc.posting_date = today() 
    new_doc.reference_document_type = data.get('source_doctype') 
    new_doc.reference_document = data.get('source_id') 
    new_doc.ulb = data.get('ulb') 
    new_doc.water_id = data.get('water_connection') 
    new_doc.type = "Penalty"
    new_doc.tax_type = "LP"
    new_doc.assessment_year = get_fiscal_year( datetime.strptime(data.get('cheque_issue_date'), '%Y-%m-%d').date())
    date_obj = datetime.strptime(data.get('cheque_issue_date') , '%Y-%m-%d')
    month_number = date_obj.month
    new_doc.month = month_number
    new_doc.remark = f"Cheque Bounce Penalty: {data.get('source_id', '')}"
    new_doc.flags.ignore_links = True
    new_doc.insert(ignore_permissions=True)
    create_reverse_entry(data.get('source_id'), data.get('source_doctype'))
    settle_water_demand(data.get('water_connection'))
    return new_doc.name 


def create_reverse_entry(source_id, doctype_name):
    cred_doc = frappe.get_all(
        'Water Credit', 
        filters={'reference_document': source_id, "reverse": 0, "deletion_status": 0},  
        fields=['name'],  
    )
    
    for cred in cred_doc:
        if cred:
            doc = frappe.get_doc('Water Credit', cred)
            doc.reverse = 1
            doc.deletion_status = 1
            doc.reverse_date = getdate()
            doc.reverse_by = frappe.session.user
            doc.reverse_remarks = f"Cheque Bounce: {source_id}"
            doc.save()
            if doctype_name=="Water Tax Cash Desk":
                frappe.db.set_value("Water Tax Cash Desk",source_id,"payment_status","Failed")
                frappe.db.set_value('Water Tax Cash Desk', source_id, 'cheque_status', 'Rejected');	
    
@frappe.whitelist()
def update_cheque_payment_log(docname, new_value):
    new_value = json.loads(new_value)
    doc = frappe.get_doc("Water Cheque Payment", docname)
    doc.status = "Approved"
    doc.cheque_clear_date = new_value["cheque_clear_date"]
    doc.token_no = new_value["token_no"]
    doc.save()
    
    return {"status": "success", "message": "Record updated successfully"}

@frappe.whitelist()
def update_cheque_payment_log_reject(docname, new_value):
    new_value = json.loads(new_value)
    doc = frappe.get_doc("Water Cheque Payment", docname)
    doc.status = "Rejected"
    doc.token_no = new_value["token_no"]
    doc.save()
    
    return {"status": "success", "message": "Record updated successfully"}


def get_fiscal_year(date):
    fiscal_year_start_month = 4  
    
    if date.month < fiscal_year_start_month:
        fiscal_year_start = date.year - 1
        fiscal_year_end = date.year
    else:
        fiscal_year_start = date.year
        fiscal_year_end = date.year + 1
    
    return f"{fiscal_year_start}-{str(fiscal_year_end)[2:]}"





