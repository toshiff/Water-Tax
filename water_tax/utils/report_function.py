
import frappe
import json
from water_tax.utils.common_utils import generate_excel_file, get_demand_table_name

def get_details(filters):
    db_PE = frappe.qb.DocType("Water Credit")
    db_PT = frappe.qb.DocType("Water")
    db_POD = frappe.qb.DocType("Water Applicant Details")

    query = (
        frappe.qb.from_(db_PE)
        .inner_join(db_PT)
        .on(db_PE.water_id == db_PT.name)
        .inner_join(db_POD)
        .on(db_PT.name == db_POD.parent)
        .select(
            db_PT.name.as_("water"),
            db_PE.name.as_("payment_entry"),
            db_PE.posting_date,
            db_PE.credit_type,
            db_POD.applicant_name_english,
            db_POD.mobile_number,
            db_PE.amount,
            # db_PE.owner,
        )
        .where(db_PE.docstatus == 0)
    )
    if filters.get("from_date"):
        query = query.where(db_PE.posting_date >= filters.from_date)

    if filters.get("closure_date"):
        query = query.where(db_PE.posting_date == filters.closure_date)

    if filters.get("to_date"):
        query = query.where(db_PE.posting_date <= filters.to_date)

    if filters.get("credit_type"):
        query = query.where(db_PE.credit_type == filters.credit_type)

    if filters.get("water"):
        query = query.where(db_PT.name == filters.water)
    return query.run(as_dict=1)



def get_water_report_data(date=None,from_date=None,to_date=None,zone=None,ward=None,credit_type=None,user=None,water=None):
    user_perm = frappe.db.get_list('User Permission', 
                                         filters={'user': frappe.session.user,        
                                                  'allow': 'ULB'    
                                                  }, 
                                                  fields=['for_value'])

    ulb_list = [i.get('for_value') for i in user_perm]
    sql = f"""Select for_value from `tabUser Permission` where user = '{frappe.session.user}' and allow = 'ULB' """
    ulb_list1 = frappe.db.sql_list(sql,debug=1)
    data = {}
    table_data = {}
    conditions = " "
    conditions_total = ""
    if from_date:
        conditions += f" and posting_date >= '{from_date}'"
    if to_date:
        conditions += f" and posting_date <= '{to_date}'"
    if date:
        conditions += f" and posting_date = '{date}'"

    if credit_type:
        conditions += f" and credit_type = '{credit_type}'"
    
    if user:
        conditions += f" and created_by = '{user}'"

    
    if zone:
        conditions += f" and  Water.zone = '{zone}'"

    if ward:
        conditions += f" and  Water.ward = '{ward}'"
    if len(ulb_list)>1:
        conditions += f" and  WaterCredit.ulb in {tuple(ulb_list)}"
    if (len(ulb_list1)==1):
        conditions += f" and  WaterCredit.ulb = '{ulb_list[0]}'"
    sql = f"""
        SELECT 
            WaterCredit.ulb,
            WaterCredit.receipt_number,
            WaterCredit.receipt_date,
            Water.water_connection_reference AS water,
            WaterCredit.posting_date,
            WaterCredit.credit_type,
            ApplicantDetails.applicant_name_english,
            CONCAT(REPEAT('*', LENGTH(ApplicantDetails.mobile_number) - 4), RIGHT(ApplicantDetails.mobile_number, 4)) AS mobile_number,
            WaterCredit.amount,
            WaterCredit.created_by,
            Water.ward,
            Water.zone,
            (Select colony from `tabColony` where name = Water.Colony) as colony,
            
            CONCAT(Water.house_no_english, ', ', Water.locality_english, ', ', Water.city, ', ', Water.postal_code) AS address
        FROM 
            `tabWater Credit` AS WaterCredit
        INNER JOIN 
            `tabWater` AS Water ON WaterCredit.water_id = Water.name
        INNER JOIN 
            `tabWater Applicant Details` AS ApplicantDetails ON Water.name = ApplicantDetails.parent
        WHERE 
            WaterCredit.docstatus = 0  {conditions} group by water;

    """

    # Execute the query
    result = frappe.db.sql(sql,as_dict=1,debug=1)
    data_table_column = ['ULB Code','Receipt Number','Receipt Date','Water Connection ID','Posting Date','Credit Type', 'Consumer Name','Mobile Number','Amount','User ID','Ward','Zone','Colony','Address']
    table_data['columns'] = data_table_column
    table_data['data'] = result
   
    return table_data


def get_water_report_data2(date=None,from_date=None,to_date=None,zone=None,ward=None,credit_type=None,user=None,water=None):
    user_perm = frappe.db.get_list('User Permission', 
        filters={'user': frappe.session.user,        
                'allow': 'ULB'    
                }, 
                fields=['for_value'])

    ulb_list = [i.get('for_value') for i in user_perm]
    sql = f"""Select for_value from `tabUser Permission` where user = '{frappe.session.user}' and allow = 'ULB' """
    ulb_list1 = frappe.db.sql_list(sql,debug=1)
    data = {}
    table_data = {}
    conditions = " "
    conditions_total = ""
    if from_date:
        conditions += f" and posting_date >= '{from_date}'"
    if to_date:
        conditions += f" and posting_date <= '{to_date}'"
    if date:
        conditions += f" and posting_date = '{date}'"

    if credit_type:
        conditions += f" and credit_type = '{credit_type}'"
    
    if user:
        conditions += f" and created_by = '{user}'"

    
    if zone:
        conditions += f" and  Water.zone = '{zone}'"

    if ward:
        conditions += f" and  Water.ward = '{ward}'"
    if len(ulb_list)>1:
        conditions += f" and  WaterCredit.ulb in {tuple(ulb_list)}"
    if (len(ulb_list1)==1):
        conditions += f" and  WaterCredit.ulb = '{ulb_list[0]}'"
    sql = f"""
        SELECT 
            WaterCredit.ulb,
            Water.ward,
            Water.zone,
            WaterCredit.reference_document as receipt_number,
            DATE_FORMAT(WaterCredit.posting_date, '%d-%m-%Y') AS receipt_date,
            WaterCredit.amount,
            Water.name AS water,
            ApplicantDetails.applicant_name_english,
            Water.house_no_english AS address,
            CONCAT(REPEAT('*', LENGTH(ApplicantDetails.mobile_number) - 4), RIGHT(ApplicantDetails.mobile_number, 4)) AS mobile_number
          
            

        FROM 
            `tabWater Credit` AS WaterCredit
        INNER JOIN 
            `tabWater` AS Water ON WaterCredit.water_id = Water.name
        INNER JOIN 
            `tabWater Applicant Details` AS ApplicantDetails ON Water.name = ApplicantDetails.parent
        WHERE 
            WaterCredit.docstatus = 0  {conditions} group by water;

    """

    # Execute the query
    result = frappe.db.sql(sql,as_dict=1,debug=1)
    data_table_column = ['ULB Code','Ward','Zone','Receipt Number','Receipt Date','Amount','Connection ID', 'Consumer Name','Address','Mobile Number']
    table_data['columns'] = data_table_column
    table_data['data'] = result
   
    return table_data


def get_total_summary(date=None,from_date=None,to_date=None,zone=None,ward=None,credit_type=None,user=None, water=None):
    conditions_total = ""
    if date:
        conditions_total += f" and posting_date = '{date}'"

    if user:
        conditions_total += f" and created_by = '{user}'"

    sql = f"SELECT sum(amount) as total_amount,credit_type FROM `tabWater Credit` WHERE docstatus = 0 {conditions_total} GROUP BY credit_type;"
    credit_type_mapping = {
        "Cash Payment": "Cash Total",
        "Online Mobile Payment" : "UPI",
        "POS Payment": "POS Collection",
        "Cheque Payment": "Cheque Total"
    }

    result = frappe.db.sql(sql, as_dict=1)
    for item in result:
        item['credit_type'] = credit_type_mapping.get(item['credit_type'], item['credit_type'])

    return result
@frappe.whitelist()
def get_ulb_wise_user_list(*args, **kwargs):
    user_permission = frappe.db.get_list('User Permission', 
        filters={        
            'user': frappe.session.user,        
            'allow': 'ULB'    
        }, fields=['for_value'])
    user_list = frappe.get_list("User Permission",
        filters={        
            'for_value': user_permission[0].get("for_value"),        
            'allow': 'ULB'    
        }, fields=['user'],as_list=1)
    
    return user_list

@frappe.whitelist()
def get_all_clerk_ulb_wise(*args, **kwargs):
    user_list = []
    ulb = frappe.db.get_value("User Permission",{        
        'user': frappe.session.user,        
        'allow': 'ULB'    
    }, "for_value")

    if ulb:
        user_list = frappe.get_all("User Permission",
        filters={        
            'for_value': ulb,        
            'allow': 'ULB'    
        }, fields=['user'], as_list=1)

        filtered_users = [user for user in user_list if 'Water Clerk' in frappe.get_roles(user[0])]
        return filtered_users
    
    return user_list

@frappe.whitelist()
def get_all_user_ulb_wise(*args, **kwargs):
    user_list = []
    ulb = frappe.db.get_value("User Permission",{        
        'user': frappe.session.user,        
        'allow': 'ULB'    
    }, "for_value")

    if ulb:
        user_list = frappe.get_all("User Permission",
        filters={        
            'for_value': ulb,        
            'allow': 'ULB'    
        }, fields=['user'], as_list=1)

    return user_list
    
@frappe.whitelist()
def get_division_wise_ulb(doctype, txt, searchfield, start, page_len, filters):
    ulb_list = frappe.get_all("ULB",
    filters=filters,
    fields=['name'], as_list=1)
    return ulb_list

@frappe.whitelist()
def initiate_demand_report_generation(filters):
    filters = json.loads(filters)

    if len(filters.get("month")):
        month_string = f"({', '.join(map(str, filters.get('month')))})"

    water_demand_table_name = get_demand_table_name(filters.get('ulb'))

    query = f'''select  water_id , tax_type , `type`, SUM(amount) AS amount from `tab{water_demand_table_name}`
        where assessment_year = '{filters.get('fiscal_year')}' and ulb = '{filters.get('ulb')}' and `month` in {month_string}
        GROUP BY water_id, tax_type, `type` ;'''
    
    frappe.enqueue(get_excel_data, timeout=10000, query=query, ulb=filters.get('ulb'),
        fiscal_year=filters.get('fiscal_year'), months=json.dumps(filters.get("month")), queue='long')


def get_excel_data(query, ulb, fiscal_year, months):
    try:
        result = frappe.db.sql(query, as_dict=True)
        demand_report = frappe.new_doc("Download Water Report")
        demand_report.ulb = ulb 
        demand_report.assessment_year = fiscal_year
        demand_report.months = months
        demand_report.report_data = json.dumps(result)

        demand_report.flags.ignore_links = True
        demand_report.insert(ignore_permissions=True)

        generate_excel_file(demand_report, json.dumps(result), attachment_field="demand_report")
    except Exception as e:
        demand_report.status = "Failed"
        demand_report.flags.ignore_links = True
        demand_report.save(ignore_permissions=True)