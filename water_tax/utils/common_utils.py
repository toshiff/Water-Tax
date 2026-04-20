import frappe
from frappe import cint
import os, json
import math
from frappe.utils.file_manager import save_file
from frappe.model.naming import set_name_from_naming_options
import pandas as pd
from frappe.utils import cint, now, getdate, today, cstr
from water_tax.utils.security_deposit_utils import create_water_security_return_log
import xlsxwriter
from frappe.query_builder import DocType
from rental.utils.demand import _get_current_fiscal_year
from rental.utils import _get_last_fiscal_year, mask_string
from frappe import _
from erpnext.accounts.utils import get_fiscal_year


def is_finance_enabled():
    """Check if finance impact is enabled in Water Admin Settings."""
    return cint(
        frappe.db.get_single_value("Water Admin Settings", "enable_finance_impact")
    )


def water_error_log(
    method=None, error=None, water_id=None, ulb=None, reference_name=None
):
    water_error_log = frappe.get_doc(
        doctype="Water Tax Error Log",
        error=error,
        method=method,
        water=water_id,
        ulb=ulb,
        reference_name=reference_name,
    )
    water_error_log.flags.ignore_permissions = True
    water_error_log.insert()


def get_water_error_log(reference_name):
    return frappe.get_all(
        "Water Tax Error Log", filters={"reference_name": reference_name}, fields=["*"]
    )


def water_failed_demand_log(failed_billing_log_details):
    water_demand_log = frappe.get_doc(
        doctype="Water Demand Log",
        ulb=failed_billing_log_details.get("ulb"),
        water_id=failed_billing_log_details.get("water_id"),
        type=failed_billing_log_details.get("type", "Fees"),
        reference_name=failed_billing_log_details.get("reference_name"),
        posting_date=failed_billing_log_details.get("posting_date"),
        month=failed_billing_log_details.get("month"),
        fiscal_year=failed_billing_log_details.get("fiscal_year"),
        status="Failed",
        error=failed_billing_log_details.get("error"),
        traceback=failed_billing_log_details.get("traceback"),
    )

    water_demand_log.flags.ignore_permission = True
    water_demand_log.flags.ignore_links = True
    water_demand_log.insert()


def get_water_failed_demand_log(reference_name):
    return frappe.get_all(
        "Water Demand Log", filters={"reference_name": reference_name}, fields=["*"]
    )


def get_water_failed_penalty_log(reference_name):
    return frappe.get_all(
        "Water Penalty Log", filters={"ref_document": reference_name}, fields=["*"]
    )


# -----------------Excel Generation----------------------------------------------------


def generate_excel_file(doc, data, attachment_field=None):
    """
    args {
            doc: frappe doc to attach file,
            data: works with frappe object
            attachment_field: to save attachment
    }

    The Excel Generation Simulated with 100000(1 Lakh),
    rq job completion time 13s, for excel generation.
    Works with any frappe object
    """
    data = json.loads(data)
    filename = "MisData-" + doc.name + ".xlsx"
    file_path = "/tmp/" + filename
    df = pd.DataFrame(data)
    chunk_size = 20000
    with pd.ExcelWriter(file_path, engine="xlsxwriter") as writer:
        for start_row in range(0, len(df), chunk_size):
            chunk = df.iloc[start_row : start_row + chunk_size]
            chunk.to_excel(
                writer,
                sheet_name="Sheet1",
                startrow=start_row,
                index=False,
                header=(start_row == 0),
            )
    # Save the file to Frappe's file system
    file_data = open("/tmp/" + filename, "rb").read()
    file = save_file(filename, file_data, doc.doctype, doc.name)

    os.remove("/tmp/" + filename)
    if doc.doctype == "Outstanding Dues ULB Wise":
        doc.mis_file_generation_status = "Completed"
    if doc.doctype == "Download Water Report":
        doc.status = "Completed"
    if attachment_field:
        doc.set(attachment_field, file.file_url)
    doc.save()


def generate_excel_file_and_download_template():
    # Create a new Excel workbook and add a worksheet
    pass


# ----------------------------------------Rename-----------------------


def rename_temporarily_named_docs(doctype):
    """Rename temporarily named docs using autoname options"""
    docs_to_rename = frappe.get_all(
        doctype, {"to_rename": "1"}, order_by="creation", limit=50000
    )
    for doc in docs_to_rename:
        oldname = doc.name
        set_name_from_naming_options(frappe.get_meta(doctype).autoname, doc)
        newname = doc.name
        frappe.db.sql(
            f"UPDATE `tab{doctype}` SET name = %s, to_rename = 0 where name = %s",
            (newname, oldname),
            auto_commit=True,
        )


# Create Demand from All docs
def create_demand_water_conn(doc, remarks, id=None):
    payment_date = getdate()
    fiscal_year = get_fiscal_year(payment_date)
    if len(fiscal_year) >= 1:
        fiscal_year = fiscal_year[0]

    water_demand_table_name = get_demand_table_name(doc.ulb)
    # Check if the water demand already exists
    existing_demand = frappe.db.sql(
        f"""
        select name from `tabWater Demand` 
        where 
            reference_document = '{doc.name}'
            and month = '{payment_date.month}'
            and assessment_year = '{fiscal_year}'
            and amount = ' {doc.total_charges}'
            and cancelled != 1
        """,
        as_dict=True,
    )

    if len(existing_demand):
        return

    water_demand = frappe.get_doc(
        {
            "doctype": water_demand_table_name,
            "water_id": id if id else doc.name,
            "ulb": doc.ulb,
            "type": "Fees",
            "tax_type": "MG",
            "amount": doc.total_charges,
            "remark": remarks,
            "zone": doc.zone,
            "ward": doc.ward,
            "posting_date": getdate(),
            "month": payment_date.month,
            "assessment_year": fiscal_year,
            "reference_document": id if id else doc.name,
            "reference_document_type": doc.doctype,
        }
    )

    water_demand.ignore_links = True
    water_demand.insert(ignore_permissions=True)


# Create Credit from All docs
def create_credit_water_conn(doc, remarks, usage_type, id=None):
    payment_date = getdate()
    fiscal_year = get_fiscal_year(payment_date)
    if len(fiscal_year) >= 1:
        fiscal_year = fiscal_year[0]

    # Check if the water credit already exists
    existing_credit = frappe.db.sql(
        f"""
        select name from `tabWater Credit` 
        where 
            reference_document = '{doc.name}'
            and month = '{payment_date.month}'
            and assessment_year = '{fiscal_year}'
            and amount = ' {doc.total_charges}'
            and reverse != 1
        """,
        as_dict=True,
    )
    if len(existing_credit):
        return
    
    c_type = "Other"
    if doc.cash == 1:
        c_type = "Cash Payment"
    if doc.cheque == 1:
        c_type = "Cheque Payment"
    if doc.pos == 1:
        c_type = "POS Payment"
    if doc.upi == 1:
        c_type = "Online Web Payment"
    if doc.get("other_payment", False):
        c_type = "Other"
 

    if doc.doctype not in ["Water Disconnection", "Water Reconnection"] and doc.get(
        "security_deposit", 0
    ):
        create_water_security_return_log(doc)

    water_credit = frappe.get_doc(
        {
            "doctype": "Water Credit",
            "water_id": id if id else doc.name,
            "ulb": doc.ulb,
            "credit_type": c_type,
            "amount": doc.total_charges,
            "remark": remarks,
            "zone": doc.zone,
            "ward": doc.ward,
            "posting_date": payment_date,
            "month": payment_date.month,
            "billing_type": doc.billing_type,
            "assessment_year": fiscal_year,
            "reference_document": id if id else doc.name,
            "reference_document_type": doc.doctype,
            "usage_type": usage_type if usage_type else "",
            "billing_type": doc.billing_type if doc.billing_type else "",
        }
    )
    if c_type == "Other": 
        water_credit.update({
            "transaction_id": doc.other_payment_transaction_id,
            "other_payment_method": doc.other_payment_method,
            "bank_name": doc.bank_name,
            "account_holder_name": doc.account_holder_name  
        })

    water_credit.ignore_links = True
    water_credit.insert(ignore_permissions=True)


# ----------------------------------------data mapping-----------------------


def get_ward_zone_and_colony_names_map(colony_ids=[], ward_ids=[], zone_ids=[]):
    colony_names_lookup = get_colony_names_map(colony_ids)
    ward_names_lookup = get_ward_names_map(ward_ids)
    zone_names_lookup = get_zone_names_map(zone_ids)

    return [colony_names_lookup, ward_names_lookup, zone_names_lookup]


def get_ward_names_map(ward_ids=[]):
    ward_names_lookup = {}
    if len(ward_ids):
        wards = frappe.get_all(
            "Ward", filters={"name": ["in", ward_ids]}, fields=["name", "ward_name"]
        )
        ward_names_lookup = {ward["name"]: ward["ward_name"] for ward in wards}
        return ward_names_lookup
    return {}


def get_zone_names_map(zone_ids=[]):
    zone_names_lookup = {}
    if len(zone_ids):
        zones = frappe.get_all(
            "Zone", filters={"name": ["in", zone_ids]}, fields=["name", "zone_name"]
        )
        zone_names_lookup = {zone["name"]: zone["zone_name"] for zone in zones}
        return zone_names_lookup
    return {}


def get_colony_names_map(colony_ids=[]):
    colony_names_lookup = {}
    if len(colony_ids):
        colonies = frappe.get_all(
            "Colony", filters={"name": ["in", colony_ids]}, fields=["name", "colony"]
        )
        colony_names_lookup = {col["name"]: col["colony"] for col in colonies}
        return colony_names_lookup
    return {}


@frappe.whitelist()
def get_ulb_division_map(d_type, txt, searchfield, start, page_len, filters):
    division = filters.get("division")
    ulb = DocType("ULB")

    conditions = []
    if division:
        conditions.append(ulb.division == division)

    if txt:
        conditions.append((ulb.name.like(f"%{txt}%")) | (ulb.ulb_name.like(f"%{txt}%")))

    query = (
        frappe.qb.from_(ulb)
        .select(ulb.name, ulb.ulb_name)
        .where(*conditions)
        .offset(start)
        .limit(page_len)
    )

    results = query.run(as_dict=True)

    if d_type == "wt_transaction":
        return [row["name"] for row in results]

    else:
        return [(row["name"], f"{row['name']} : {row['ulb_name']}") for row in results]
    
def get_missing_data_for_report_map(doctype, ids, billing_type=None, usage_type=None):
    """
    Fetches missing data for the given doctype and ids.
    """
    if not ids:
        return {}
    
    filters = {"name": ["in", ids]}

    if billing_type:
        filters["billing_type"] = billing_type

    if doctype == "Water Disconnection":
        fields = ["consumer_name","mobile_number","water_connection_id as water_id","old_water_id","connection_usage_type as usage_type", "address"]     
        if usage_type:
            filters["connection_usage_type"] = usage_type
    elif doctype == "Water Connection":
        fields = ["application_number as water_id","water_usage_type as usage_type",
        "'N/A' as old_water_id", "house_no_english as house_no", "locality_english as locality", "colony_name"]
        if usage_type:
            filters["water_usage_type"] = usage_type
    elif doctype == "Water Reconnection":
        fields = ["old_water_id", "water_connection as water_id", "usage_type", "building_name as locality", "house_no", "colony_name"]
        if usage_type:
            filters["usage_type"] = usage_type
            
    fields.append("name")
    fields.append("billing_type") 
    missing_data = frappe.get_all(doctype, filters=filters, fields=fields)
    if not missing_data:
        return {}

    missing_data = {data["name"]: data for data in missing_data}

    if doctype != "Water Disconnection":
        applicant_details = frappe.get_all(
            "Water Applicant Details",
            filters={"parent": ["in", ids]},  
            fields=["applicant_name_english", "mobile_number", "parent"],
        )
        if applicant_details:
            for detail in applicant_details:
                print(detail)
                if detail["parent"] in missing_data:
                    print(detail["parent"])
                    missing_data[detail["parent"]].update({
                        "consumer_name": detail.get("applicant_name_english"),
                        "mobile_number": detail.get("mobile_number")
                })
                
    
    return missing_data

def get_current_period_details():
    current_month = getdate(today()).month
    current_fiscal_year = _get_current_fiscal_year(today())

    if cint(current_month) == 4:  # Special handling for April
        last_fiscal_year = _get_last_fiscal_year()
        return cint(current_month) - 1, last_fiscal_year

    if cint(current_month) == 1:
        return 12, current_fiscal_year
    else:
        month = cint(current_month) - 1
        return month, current_fiscal_year


def get_demand_table_name(ulb, table_name=False):
    if not get_new_demand_structure_setting(ulb):
        if table_name:
            return "tabWater Demand"
        else:
            return "Water Demand"
    else:
        table_key = frappe.db.get_value(
            "ULB Wise Water Demand Table Mapping",
            {"ulb_city_code": ulb},
            "demand_table_key",
        )
        if not table_key:
            frappe.throw(
                _("Demand table key not found for ULB City Code: {0}").format(ulb)
            )
        if table_name:
            return f"tabWater Demand {table_key}"
        else:
            return f"Water Demand {table_key}"


def get_new_demand_structure_setting(ulb):
    """Check if New Demand Table is enabled"""
    return cint(
        frappe.db.get_value("Water ULB Mapping", ulb, "depends_on_new_demand_structure")
    )


def enp_round(value):
    # Custom rounding: .5 rounds up
    return math.floor(value + 0.5)
