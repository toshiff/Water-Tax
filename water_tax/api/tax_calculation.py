import frappe
from frappe import _
from frappe.utils import today
from datetime import datetime, date
from frappe.utils import nowdate
from frappe.query_builder import Order, Case
from frappe.query_builder.functions import Cast
from erpnext.accounts.utils import get_fiscal_year
from water_tax.utils.common_utils import get_demand_table_name
import json


#--------------------------------------------------------------------------------------------------------------
#----------------------------------------Fess Calculation----------------------------------------------

@frappe.whitelist()
def get_charges_data(get_meter_details=False, **kwargs):
    if not kwargs:
        return "Invalid Filters"

    # Parse filters from kwargs
    filters = frappe.parse_json(kwargs)
    tax_rate = frappe.qb.DocType("Water Tax Rate")

    # Base query
    query = (
        frappe.qb.from_(tax_rate)
        .where(tax_rate.parent == filters.get("ulb"))
        .where(tax_rate.connection_type == filters.get("connection_type"))
        .where(tax_rate.connection_size == filters.get("connection_size"))
        .where(tax_rate.billing_type == filters.get("billing_type"))
        .where(tax_rate.start_date <= filters.get("posting_date"))
        .where(tax_rate.end_date >= filters.get("posting_date"))
        .where(tax_rate.usage_type == filters.get("water_usage_type"))
    )

    # Handle optional filters
    if filters.get("for_connection") or not filters.get("serial_number"):
        query = query.where((tax_rate.serial_number.isnull()) | (tax_rate.serial_number == ""))

    if filters.get("water_usage_sub_type"):
        query = query.where(tax_rate.water_sub_usage_type == filters.get("water_usage_sub_type"))

    if filters.get("serial_number"):
        query = query.where(tax_rate.serial_number == filters.get("serial_number"))

    # Select required fields
    query = query.select(
        tax_rate.type,
        tax_rate.is_fixed,
        tax_rate.fixed_value,
        tax_rate.percentage_value,
        tax_rate.serial_number,
        tax_rate.minimum_amount_metered,
        tax_rate.meter_unit
    )

    # Execute query
    results = query.run(as_dict=True)
    if not results:
        return  0

    total_fees = 0
    minimum_amount_metered = 0
    meter_unit = None
    billing_type = filters.get("billing_type")

    rate = kwargs.get("rate") if kwargs.get("rate") else 0

    for record in results:

        # Calculate total fees
        if filters.get("for_fees") and record.type == "Fee":
            total_fees += claculate_amount(record, rate=rate, billing_type=billing_type)
            if billing_type=="Metered" and get_meter_details:
                minimum_amount_metered = record.minimum_amount_metered
                meter_unit = record.meter_unit

    if billing_type=="Metered" and get_meter_details:
        return frappe._dict({
            "total_fees": total_fees,
            "minimum_amount_metered": minimum_amount_metered,
            "meter_unit": meter_unit
        })

    return total_fees

def claculate_amount(config, rate=0, billing_type=None):
    if (config.is_fixed or billing_type=="Metered"):
        return config.fixed_value
    else:
        return (config.percentage_value * rate) / 100	
    

#------------------------------------------------------------------------------------------------------------------------
#----------------------------------------Penalty details-----------------------------------------------------------------

def get_penalty_data(get_mapped_doc = False, **kwargs):
    if not kwargs:
        return "Invalid Filters"
    
    posting_date = kwargs.get("posting_date")

    filters = {
            "start_date": ["<=", posting_date],
            "end_date": [">=", posting_date]
        }
    
    if not posting_date:
        return "Missing required filter data."
    
    if kwargs.get("ulb_list"):
        filters["parent"] = ["in", kwargs.get("ulb_list")]
    
    if kwargs.get("water_usage_type"):
        filters["usage_type"] =  kwargs.get("water_usage_type")

    results = frappe.get_all("Water Penatly Rate", filters=filters, fields=["parent", "usage_type" ,"penalty_type", "calculation_type", "value", "start_date", "end_date"])

    if not get_mapped_doc:
        return results
    ulb_mapped_doc = {}	
    for data in results:
        if data.parent in ulb_mapped_doc:
            ulb_mapped_doc[data.parent].append(data)
        else:
            ulb_mapped_doc[data.parent] = [data]

    return ulb_mapped_doc

#---------------------------------------------------------------------------------------------------------------------
#--------------------------------------------------Water Demand Settlement--------------------------------------------
         
def settle_water_demand(water_id,ignore_mis_summary_update=False):
    """Create water demand documents based on calculated demands"""
    try:
        water_data = get_water_demand_and_credit(water_id)
        water_demand_settlement = frappe.new_doc("Water Demand Settlement Log")
        water_demand_settlement.water_id = water_id
        water_demand_settlement.update(water_data)
        water_demand_settlement.flags.ignore_permissions = True
        water_demand_settlement.ignore_mis_summary_update = ignore_mis_summary_update
        water_demand_settlement.save()
        return water_demand_settlement
    except Exception as e:
        frappe.log_error(title="create_water_demand_settlement_record", message=frappe.get_traceback())

def serialize_demand(demand):
    """Helper function to convert datetime/date fields to strings."""
    for key, value in demand.items():
        if isinstance(value, (datetime, date)):
            demand[key] = value.strftime('%Y-%m-%d')
    return demand

def get_water_demand_and_credit(water_id):
    # Fetch demands from the database
    demands = fetch_demands(water_id)
    
    # Calculate total collection and total demand amount
    total_collection = get_credit_amount(water_id)

    return {
        "total_demand_amount": 0,
        "total_collection": total_collection,
        "water_demands": json.dumps(demands) if len(demands) else json.dumps([])
    }

def get_credit_amount(water_id):
    query = """
        SELECT SUM(amount)
        FROM `tabWater Credit`
        WHERE water_id = %s
          AND cleared = 0
          AND deletion_status = 0
          AND reverse = 0
    """
    result = frappe.db.sql(query, (water_id,))
    return result[0][0] if result and result[0][0] else 0

def get_rebate_config(ulb):
    rebate_config = frappe.get_all(
        "Water Advance Payment",
        filters={
            "parent": ulb,
            'from_date': ['<=', today()],
            'to_date': ['>=', today()]
        },
        fields=['from_date', 'to_date', 'type', 'based_on', 'amount', 'parent', 'number_of_month']
    )

    return rebate_config

def get_tax_rate(filters):
    monthly_rate = get_charges_data(for_fees=True, **filters)
    return monthly_rate


def fetch_demands(water_id):
    ulb = frappe.db.get_value("Water", water_id, "ulb")
    wd = frappe.qb.DocType(get_demand_table_name(ulb))
    fy = frappe.qb.DocType("Fiscal Year")  

    # Define date formats if needed, for example '%Y-%m-%d'
    formatted_due_date = Cast(wd.due_date, "char")
    formatted_posting_date = Cast(wd.posting_date, "char")
    formatted_year_start_date = Cast(fy.year_start_date, "char")
    formatted_month = Cast(wd.month, "int")

    demands = (
        frappe.qb.from_(wd)
        .inner_join(fy)
        .on(wd.assessment_year == fy.name)
        .select(
            wd.amount,
            wd.name,
            formatted_due_date.as_("due_date"),
            formatted_posting_date.as_("posting_date"),
            formatted_month.as_("month"),
            wd.type,
            wd.assessment_year,
            formatted_year_start_date.as_("year_start_date")
        )
        .where(
            (wd.water_id == water_id) & 
            (wd.cancelled == 0)
        )
        .orderby(fy.year_start_date) # sorted by Fiscal Year
        .orderby(Case()
            .when(formatted_month == 4, 1)
            .when(formatted_month == 5, 2)
            .when(formatted_month == 6, 3)
            .when(formatted_month == 7, 4)
            .when(formatted_month == 8, 5)
            .when(formatted_month == 9, 6)
            .when(formatted_month == 10, 7)
            .when(formatted_month == 11, 8)
            .when(formatted_month == 12, 9)
            .when(formatted_month == 1, 10)
            .when(formatted_month == 2, 11)
            .when(formatted_month == 3, 12)
        )
        .orderby(wd.posting_date)
        .orderby(wd.type, order=Order.desc)
        .run(as_dict=True)
    )

    return demands

def get_or_create_customer(water_id = None):
    # Check if customer exists
    customer = frappe.db.exists("Customer", water_id)

    if not customer:
        # Create new customer
        customer = frappe.new_doc("Customer")
        customer.customer_name = water_id
        customer.customer_group = "All Customer Groups"
        customer.territory = "All Territories"
        customer.insert(ignore_permissions = True)
        return customer.name
    else:
        return water_id
    
#-----------------------------------------------------------------------------------------------------------------
#----------------------------------------Water Demand General Ledger ---------------------------------------------

def create_jv_for_demand(demand_doc):
    try:
        water_doc = frappe.get_doc("Water", demand_doc.water_id)

        if demand_doc.reference_document_type in ["Water Disconnection", "Water Reconnection"]:
            tax_component_gl_mapping = get_disconnection_and_reconnection_gl_mapping(demand_doc.ulb)
            tax_component_gl_mapping = [item for item in tax_component_gl_mapping if item['water_charges_component_code'] == demand_doc.remark]
        else:
            tax_component_gl_mapping = frappe.get_all("Water Tax Code",
                {"parent": demand_doc.ulb, "billing_type": water_doc.billing_type, "usage_type": water_doc.water_usage_type, "water_charges_component_code": demand_doc.type}, 
                ["billing_type", "usage_type", "gl_code_credit", "gl_code_debit", "water_charges_code_description"]
            )

        if not len(tax_component_gl_mapping):
            frappe.log_error("Please define correct Water Tax code")
            frappe.throw(_("Please define Water Tax code in ULB Wise Water Charges Configuration"))

        gl_code_credit = tax_component_gl_mapping[0]["gl_code_credit"]
        gl_code_debit = tax_component_gl_mapping[0]["gl_code_debit"]
        water_charges_code = tax_component_gl_mapping[0]["water_charges_code_description"]

        if demand_doc.amount == 0:
            return

        party = get_or_create_customer(demand_doc.water_id)

        if gl_code_credit and gl_code_debit:
            # Create a new Journal Entry
            jv_doc = frappe.new_doc("Journal Entry")
            jv_doc.voucher_type = "Journal Entry"
            jv_doc.company = demand_doc.ulb
            jv_doc.posting_date = nowdate()
            jv_doc.append("accounts", {
                "account": gl_code_debit,
                "party_type": "Customer",
                "party": party,
                "debit_in_account_currency": demand_doc.amount,
                "debit": demand_doc.amount,
                "user_remark": f"{water_charges_code}for Water ID {demand_doc.water_id}" #{water_charges_code_description} 
            })

            jv_doc.append("accounts", {
                "account": gl_code_credit,
                "credit_in_account_currency": demand_doc.amount,
                "credit": demand_doc.amount,
                "user_remark": f"{water_charges_code}for water ID {demand_doc.water_id}"
            })

            # Save and Submit JV
            jv_doc.flags.ignore_permissions = True
            jv_doc.insert()
            jv_doc.submit()
        else:
            frappe.log_error(f"GL codes not found in configuration")
            frappe.throw(_("Please define Correct Water Tax code in ULB Wise Water Charges Configuration"))
            return

    except Exception as e:
        frappe.log_error("create_demand_journal_entry", frappe.get_traceback())
        frappe.throw(_("Please define Water Correct Tax code in ULB Wise Water Charges Configuration"))
#-------------------------------------------------------------------------------------------------
#-------------------------------Water Credit General Ledger --------------------------------------

def create_jv_for_credit(credit_doc):
    try:
        water_doc = frappe.get_doc("Water", credit_doc.water_id)

        if credit_doc.reference_document_type in ["Water Disconnection", "Water Reconnection"]:
            tax_component_gl_mapping = get_disconnection_and_reconnection_gl_mapping(credit_doc.ulb)
            tax_component_gl_mapping = [item for item in tax_component_gl_mapping if item['water_charges_component_code'] == credit_doc.remark]
        
        tax_component_gl_mapping = frappe.get_all("Water Tax Code",
            {"parent": credit_doc.ulb, "billing_type": water_doc.billing_type, "usage_type": water_doc.water_usage_type}, 
            ["billing_type", "usage_type", "gl_code_credit", "gl_code_debit", "water_charges_code_description"]
        )

        if not len(tax_component_gl_mapping):
            frappe.log_error("Please define correct Water Tax code")
            frappe.throw(_("Please define Correct Water Tax code in ULB Wise Water Charges Configuration"))
        

        gl_code_credit = tax_component_gl_mapping[0]["gl_code_credit"]
        gl_code_debit = tax_component_gl_mapping[0]["gl_code_debit"]
        water_charges_code = tax_component_gl_mapping[0]["water_charges_code_description"]


        if credit_doc.amount == 0:
            return

        party = get_or_create_customer(credit_doc.water_id)

        if gl_code_credit and gl_code_debit:
            # Create a new Journal Entry
            jv_doc = frappe.new_doc("Journal Entry")
            jv_doc.voucher_type = "Journal Entry"
            jv_doc.company = credit_doc.ulb
            jv_doc.posting_date = nowdate()

            jv_doc.append("accounts", {
                "account": gl_code_debit,
                "party_type": "Customer",
                "party": party,
                "credit_in_account_currency": credit_doc.amount,
                "credit": credit_doc.amount,
                "user_remark": f"{water_charges_code} for Water ID {credit_doc.water_id}"
            })

            cash_ledger = frappe.db.get_value("Company", credit_doc.ulb, "default_cash_account")
            jv_doc.append("accounts", {
                "account": cash_ledger,
                "debit_in_account_currency": credit_doc.amount,
                "debit": credit_doc.amount,
                "user_remark": f"{water_charges_code} for Water ID {credit_doc.water_id}"
            })

            # Save and Submit JV
            jv_doc.flags.ignore_permissions = True
            jv_doc.insert()
            jv_doc.submit()
        else:
            frappe.log_error(f"GL codes not found in configuration")
            frappe.throw(_("Please define Correct Water Tax code in ULB Wise Water Charges Configuration"))
            return

    except Exception as e:
        frappe.log_error("create_credit_journal_entry", frappe.get_traceback())
        frappe.throw(_("Please define Correct Water Tax code in ULB Wise Water Charges Configuration"))

#--------------------------------------------------------------------------------------
#--------------------------------New Connection General Ledger-------------------------

def initiate_jv_for_new_connection(new_connection_amounts_map, ulb, temporaray_id, payment_account):

    new_connection_gl_mapping = frappe.get_all("Water New Connection Tax Code",
        {"parent": ulb}, 
        ["water_charges_component_code", "gl_code_credit", "water_charges_code_description"]
    )

    new_connection_gl_map = {}

    for data in new_connection_gl_mapping:
        new_connection_gl_map[data.water_charges_component_code] = data

    if not len(new_connection_gl_mapping):
        frappe.log_error("Please define correct New Connection Tax code")
        frappe.throw(_("Please define correct New Connection Tax code in ULB Wise Water Charges Configuration"))

            
    expected_codes = [
        'Meter Charges', 'Road Cutting Charges', 'Security Deposit', 'New Connection Charges', 
        'Installation Charges', 'Illegal Colony Development Charges', 'Other Charges', 
        'Labor Charges', 'Material Charges'
    ]

    present_codes = [item['water_charges_component_code'] for item in new_connection_gl_mapping]

    missing_codes = [code for code in expected_codes if code not in present_codes]

    if missing_codes:
        raise frappe.throw(f"Missing water charge component codes: {', '.join(missing_codes)}")

    charge_mapping = get_new_connection_amount_new_connection_gl_mapping_mapping(new_connection_amounts_map, new_connection_gl_map)

    for charge, details in charge_mapping.items():
        type = charge
        value = details['value']
        account = details['account']
        create_jv_for_new_connection(type, value, account, temporaray_id, ulb, payment_account)


def create_jv_for_new_connection(type, amount, account, temporary_id, ulb, payment_account):

        if amount == 0:
            return

        party = get_or_create_customer(temporary_id)

        if account:
            # Create a new Journal Entry
            jv_doc = frappe.new_doc("Journal Entry")
            jv_doc.voucher_type = "Journal Entry"
            jv_doc.company = ulb
            jv_doc.posting_date = nowdate()

            jv_doc.append("accounts", {
                "account": account,
                "credit_in_account_currency": amount,
                "credit": amount,
                "user_remark": f"{type} for Water Connection Application {temporary_id}"
            })

            jv_doc.append("accounts", {
                "account": payment_account,
                "party_type": "Customer",
                "party": party,
                "debit_in_account_currency": amount,
                "debit": amount,
                "user_remark": f"{type} for Water Connection Application {temporary_id}"
            })

            # Save and Submit JV
            jv_doc.flags.ignore_permissions = True
            jv_doc.insert()
            jv_doc.submit()
        else:
            frappe.log_error(f"new connection GL codes not found in configuration")
            frappe.throw(_("Please define Correct Water Tax code in ULB Wise Water Charges Configuration"))
            return	

def get_new_connection_amount_new_connection_gl_mapping_mapping(new_connection_amounts_map, new_connection_gl_map):
    return {
        'Meter Charges': {"value": new_connection_amounts_map['meter_charges'],
            "account": new_connection_gl_map['Meter Charges'].get('gl_code_credit')},
        'Road Cutting Charges': {"value": new_connection_amounts_map['road_cutting_charges'],
            "account": new_connection_gl_map['Road Cutting Charges'].get('gl_code_credit')},
        'Security Deposit': {"value": new_connection_amounts_map['security_deposit'],
            "account": new_connection_gl_map['Security Deposit'].get('gl_code_credit')},
        'New Connection Charges': {"value": new_connection_amounts_map['new_connection_charges'],
            "account": new_connection_gl_map['New Connection Charges'].get('gl_code_credit')},
        'Installation Charges': {"value": new_connection_amounts_map['installation_charges'],
            "account": new_connection_gl_map['Installation Charges'].get('gl_code_credit')},
        'Illegal Colony Development Charges': {"value": new_connection_amounts_map['illegal_colony_development_charges'],
            "account": new_connection_gl_map['Illegal Colony Development Charges'].get('gl_code_credit')},
        'Other Charges': {"value": new_connection_amounts_map['other_charges'],
            "account": new_connection_gl_map['Other Charges'].get('gl_code_credit')},
        'Labor Charges': {"value": new_connection_amounts_map['labour_charges'],
            "account": new_connection_gl_map['Labor Charges'].get('gl_code_credit')},
        'Material Charges': {"value": new_connection_amounts_map['material_charges'],
            "account": new_connection_gl_map['Material Charges'].get('gl_code_credit')}
    }

#----------------------------------------------------------------------------------------------------------------------
#-----------------------------------Disconnection/Reconnection General Ledger-------------------------------------------

def initiate_jv_for_disconnetion_and_reconnection(doc):

    disconnection_and_reconnection_gl_mapping = get_disconnection_and_reconnection_gl_mapping(doc.ulb)

    disconnection_and_reconnection_gl_map = {}

    for data in disconnection_and_reconnection_gl_mapping:
        disconnection_and_reconnection_gl_map[data.water_charges_component_code] = data

    if not len(disconnection_and_reconnection_gl_mapping):
        frappe.log_error("Please define correct New Connection Tax code")
        frappe.throw(_("Please define correct New Connection Tax code in ULB Wise Water Charges Configuration"))
    
    expected_codes = [
        'Other Charges'  
    ]
    amt_map = {
        "other_charges": doc.other_charges
    }

    if doc.doctype == "Water Disconnection":
        expected_codes.append("Disconnection Charges")
        amt_map["disconnection_charges"] = doc.disconnection_charges
    elif doc.doctype == "Water Reconnection":
        expected_codes.append("Reconnection Charges")
        amt_map["reconnection_charges"] = doc.reconnection_charges
        
    present_codes = [item['water_charges_component_code'] for item in disconnection_and_reconnection_gl_mapping]
    missing_codes = [code for code in expected_codes if code not in present_codes]

    if missing_codes:
        raise frappe.throw(f"Missing water charge component codes: {', '.join(missing_codes)}")
    
    charge_mapping = get_disconnection_amount_disconnection_and_reconnection_gl_mapping(amt_map, disconnection_and_reconnection_gl_map, doc.doctype)

    demand_names = []
    credit_names = []

    for charge, details in charge_mapping.items():
        type = charge
        value = details['value']
        account = details['account']
        demand_name = create_demand_for_disconnection_and_reconnection(type, value, doc)
        demand_names.append(demand_name)

        credit_name = create_credit_for_disconnection_and_reconnection(type, value, doc)
        credit_names.append(credit_name)

    return json.dumps({"demands": demand_names, "credits": credit_names})

def	create_demand_for_disconnection_and_reconnection(type, value, doc):
    billing_cycle_days = frappe.db.get_value("Water ULB Mapping", doc.ulb, "billing_due_date")
    if(billing_cycle_days):
        due_date = frappe.utils.add_days(today(), int(billing_cycle_days))

    if value:
            fee_demand = frappe.get_doc({
                "doctype":get_demand_table_name(doc.ulb),
                "ulb": doc.ulb,
                "water_id": doc.water_connection_id if doc.doctype == "Water Disconnection" else get_water_id_for_reconnection(doc.applicant_details),
                "posting_date": today(),
                "due_date": due_date,
                "zone": doc.zone,
                "ward": doc.ward,
                "type": "Fees",
                "amount": value,
                "assessment_year": get_fiscal_year(date=nowdate(),as_dict=1).get('name'),
                "month": frappe.utils.now_datetime().month,
                "remark": type,
                "reason": doc.doctype,
                "reference_document_type": doc.doctype,
                "reference_document": doc.name
            })

            fee_demand.flags.ignore_links = True
            fee_demand.insert(ignore_permissions=True)

            return fee_demand.name
    
def get_water_id_for_reconnection(details):
    return details[0].water_id
    
def create_credit_for_disconnection_and_reconnection(type, value, doc):
        if value:
            credit = frappe.get_doc({
                "doctype": "Water Credit",
                "ulb": doc.ulb,
                "water_id": doc.water_connection_id if doc.doctype == "Water Disconnection" else get_water_id_for_reconnection(doc.applicant_details),
                "posting_date": today(),
                "remark": type,
                "reference_document_type": doc.doctype,
                "reference_document": doc.name,
                "assessment_year": get_fiscal_year(date=nowdate(),as_dict=1).get('name'),
                "month": frappe.utils.now_datetime().month,
                "credit_type": "Credit Modification",
                "amount": value,
            })
            credit.flags.ignore_links = True
            credit.save(ignore_permissions=True)

            return credit.name

def get_disconnection_and_reconnection_gl_mapping(ulb):
    return frappe.get_all("Water Disconnection and Reconnection Tax Code",
        {"parent": ulb}, 
        ["water_charges_component_code", "gl_code_credit", "gl_code_debit", "water_charges_code_description"]
    )
    
def get_disconnection_amount_disconnection_and_reconnection_gl_mapping(amt_map, disconnection_and_reconnection_gl_map, doctype):
    mapping = {
        'Other Charges': {"value": amt_map['other_charges'],
            "account": disconnection_and_reconnection_gl_map['Other Charges'].get('gl_code_credit')},
    }

    if doctype == "Water Disconnection":
        mapping['Disconnection Charges'] = {"value": amt_map['disconnection_charges'],
            "account": disconnection_and_reconnection_gl_map['Disconnection Charges'].get('gl_code_credit')}
    elif doctype  == "Water Reconnection":
        mapping['Reconnection Charges'] = {"value": amt_map['reconnection_charges'],
            "account": disconnection_and_reconnection_gl_map['Reconnection Charges'].get('gl_code_credit')}
        
    return mapping