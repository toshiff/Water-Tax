import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from frappe import _
import json
import zipfile
import io
from frappe import render_template

@frappe.whitelist()
def search_applications(**kwargs):
    if isinstance(kwargs, dict):
        kwargs = frappe._dict(kwargs)

    if not kwargs.get("ulb"):
        frappe.throw(_("ULB is required for search application"))
    if not kwargs.get("year"):
        frappe.throw(_("Please select year before search application"))
    if not kwargs.get('month'):
            frappe.throw(_("Please select month before search application"))

    doctype_mapping = {
        "Reconnection": get_reconnection_applications,
        "New Connection": get_new_connection_applications,
        "Disconnection": get_disconnection_applications,
        "Cashdesk":get_cashdesk_applications
    }

    func = doctype_mapping.get(kwargs.get("receipt_type"))
    if func:
        return func(**kwargs)
    else:
        frappe.throw(_("Invalid Receipt Type"))

def get_new_connection_applications(**filters):
    conditions = []
    water_connection_fields = ["zone", "ward", "colony", "ulb", 'city', 'name', 'application_number', 'water_connection_reference', 'colony_name']
    water_applicant_details = ["mobile_number", "applicant_name_english"]

    # Filtering based on the provided fields
    for field, value in filters.items():
        if value:
            if field in water_connection_fields:
                conditions.append(f"WC.{field} = '{value}'")
            elif field == "receipt_number":
                conditions.append(f"WC.water_connection_reference = '{value}'")
            elif field in water_applicant_details:
                conditions.append(f"wad.{field} = '{value}'")
            

    # Filtering based on date range
    if filters.get("year"):
        fiscal_year_doc = frappe.get_doc("Fiscal Year", filters.get('year'))
        start_date = fiscal_year_doc.year_start_date
        end_date = fiscal_year_doc.year_end_date
        conditions.append(
            f"date(WC.creation) >= '{start_date}' AND date(WC.creation) <= '{end_date}'"
        )
    if filters.get("month"):
        conditions.append(f"MONTH(WC.creation) = {filters.get('month')}")

    # Combine conditions
    condition_str = " AND ".join(conditions) if conditions else "WC.docstatus = 0"
    print(condition_str,'....')
    # Construct the SQL query
    results = frappe.db.sql(
        f"""
        SELECT 
            WC.water_connection_reference AS receipt_number,
            WC.water_connection_reference AS application_number,
            WC.name as consumer_id,
            WC.zone,
            (SELECT colony FROM `tabColony` WHERE name = WC.colony) AS colony, 
            WC.ward,
            CONCAT_WS(', ', WC.house_no_english, WC.locality_english) AS address,
            wcc.security_deposit,
            wcc.new_connection_charges,
            wcc.meter_charges,
            wcc.installation_charges,
            wcc.meterial_charges,
            wcc.road_cutting_charges,
            wcc.illegal_colony_development_charges,
            wcc.labor_charges,
            wcc.other_charges,
            wcc.total_charges,
            WC.connection_type,
            wad.applicant_name_english,
            wad.mobile_number,
            'Newconnection' AS receipt_type
        FROM `tabWater` WC
        LEFT JOIN `tabWater Applicant Details` wad ON WC.name = wad.parent
        LEFT JOIN `tabWater Connection` wcc ON WC.water_connection_reference = wcc.name  
        WHERE {condition_str}
        ORDER BY WC.creation DESC  -- Sort by creation date, latest first
        """,
        as_dict=True,
    )
    return results



def get_reconnection_applications(**filters):
    conditions = []
    water_reconnection_fields = ["ulb",'water_connection']
    water_applicant_details = ["mobile_number",'applicant_name_english']

    # Filtering based on the provided fields
    for field, value in filters.items():
        if value:
            if field in water_reconnection_fields:
                conditions.append(f"WR.{field} = '{value}'")
            elif field == "name":
                conditions.append(f"WR.water_connection = '{value}'")
            elif field == "receipt_number":
                conditions.append(f"WR.name = '{value}'")
            elif field == "water_connection_reference":
                conditions.append(f"WR.name = '{value}'")
            elif field in water_applicant_details:
                conditions.append(f"wad.{field} = '{value}'")

    if filters.get("year"):
          fiscal_year_doc = frappe.get_doc("Fiscal Year",filters.get('year'))
          start_date = fiscal_year_doc.year_start_date
          end_date = fiscal_year_doc.year_end_date
          conditions.append(
            f"date(WR.creation) >= '{start_date}' AND date(WR.creation) <= '{end_date}'"
        )
    if filters.get("month"):
            conditions.append(f"MONTH(WR.creation) = {filters.get('month')}")
    # Combine conditions
    condition_str = " AND ".join(conditions) if conditions else "WR.docstatus = 0"

    results = frappe.db.sql(
    f"""
    SELECT 
        WR.name,
        WR.name AS application_number,
        WR.name AS receipt_number,
        WR.zone,
        WR.water_connection as consumer_id,
        WR.ward,
        CONCAT_WS(', ', WR.house_no, WR.street) AS address,
        WR.colony_name as colony,
        WR.reconnection_charges,
        WR.other_charges,
        WR.total_charges,
        wad.mobile_number,
        wad.applicant_name_english,
        DATE(WR.creation) AS submitted_on,
        'Reconnection' AS receipt_type,
        WR.owner AS applied_by
    FROM `tabWater Reconnection` WR
    LEFT JOIN `tabWater Applicant Details` wad ON WR.name = wad.parent
    WHERE {condition_str}
    ORDER BY WR.creation DESC  -- Sort by creation date, latest first
    """,
    as_dict=True,
)

    return results


def get_disconnection_applications(**filters):
    conditions = []
    water_disconnection_fields = ["ulb","mobile_number",'consumer_name']
    # Filtering based on the provided fields


    for field, value in filters.items():
        if value:
            if field in water_disconnection_fields:
                conditions.append(f"WD.{field} = '{value}'")
            elif field == "name":
                conditions.append(f"WD.water_connection_id = '{value}'")
            elif field == "receipt_number":
                conditions.append(f"WD.name = '{value}'")
            elif field == "water_connection_reference":
                conditions.append(f"WD.name = '{value}'")
    # Filtering based on date range
    if filters.get("year"):
          fiscal_year_doc = frappe.get_doc("Fiscal Year",filters.get('year'))
          start_date = fiscal_year_doc.year_start_date
          end_date = fiscal_year_doc.year_end_date
          conditions.append(
            f"date(WD.creation) >= '{start_date}' AND date(WD.creation) <= '{end_date}'"
        )
    if filters.get("month"):
            conditions.append(f"MONTH(WD.creation) = {filters.get('month')}")

    # Combine conditions
    condition_str = " AND ".join(conditions) if conditions else "WD.docstatus = 0"

    results = frappe.db.sql(
        f"""
        SELECT 
            WD.name AS application_number,
            WD.name AS receipt_number,
            WD.water_connection_id as consumer_id,
            WD.name,
            WD.consumer_name AS applicant_name_english,
            WD.zone,
            WD.colony_name as colony,
            WD.ward,
            WD.address,
            WD.disconnection_charges,
            WD.other_charges,
            WD.total_charges,
            WD.mobile_number,
            date(WD.creation) as submitted_on,
            'Disconnection' AS receipt_type,
            WD.owner as applied_by
        FROM `tabWater Disconnection` WD
        WHERE {condition_str}
        ORDER BY WD.creation DESC  -- Sort by creation date, latest first
        """,
        as_dict=True,
    )
    return results


def get_cashdesk_applications(**filters):
    conditions = []
    water_cashdesk_fields = [ "ulb","mobile_number"]
    for field, value in filters.items():
        if value:
            if field in water_cashdesk_fields:
                conditions.append(f"WCC.{field} = '{value}'")
            elif field == "name":
                conditions.append(f"WCC.water_connection = '{value}'")
            elif field == "receipt_number":
                conditions.append(f"WCC.name = '{value}'")
    if filters.get("year"):
          fiscal_year_doc = frappe.get_doc("Fiscal Year",filters.get('year'))
          start_date = fiscal_year_doc.year_start_date
          end_date = fiscal_year_doc.year_end_date
          conditions.append(
            f"date(WCC.creation) >= '{start_date}' AND date(WCC.creation) <= '{end_date}'"
        )
    if filters.get("month"):
            conditions.append(f"MONTH(WCC.creation) = {filters.get('month')}")

    # Combine conditions
    conditions.append(f"WCC.bill_canceled = '{0}'")
    conditions.append(f"WCC.payment_status = 'Completed'")

    condition_str = " AND ".join(conditions) if conditions else "WCC.docstatus = 0"
    results = frappe.db.sql(
        f"""
        SELECT 
            WCC.name AS application_number,
            WCC.water_connection as consumer_id,
            WCC.name,
            WCC.name as receipt_number,
            WCC.consumer_name AS applicant_name_english,
            WCC.zone,
            (SELECT colony FROM `tabColony` WHERE name = WCC.colony) AS colony, 
            WCC.ward,
            WCC.address,
            WCC.mobile_number,
            date(WCC.creation) as submitted_on,
            WCC.owner as applied_by,
            'Cashdesk' AS receipt_type

        FROM `tabWater Tax Cash Desk` WCC
        WHERE {condition_str}
        ORDER BY WCC.creation DESC  -- Sort by creation date, latest first
        """,
        as_dict=True,
    )
    return results


@frappe.whitelist(allow_guest=True)
def download_custom_pdf(document_ids, doctype, print_format):
   
    if isinstance(document_ids, str):
        document_ids = document_ids.split(',')

    if len(document_ids) == 1:
        document_id = document_ids[0]
        try:
            doc = frappe.get_doc(doctype, {'name': document_id})
            html = frappe.get_print(doctype, doc.name, print_format)
            pdf_content = get_pdf(html)
            
            frappe.local.response.filename = f"{document_id}.pdf"
            frappe.local.response.filecontent = pdf_content
            frappe.local.response.type = "pdf"
            return frappe.local.response
        except frappe.DoesNotExistError:
            frappe.throw(_(f"Document with ID {document_id} not found"))

    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, 'w') as zf:
        for document_id in document_ids:
            try:
                doc = frappe.get_doc(doctype, {'name': document_id})
                html = frappe.get_print(doctype, doc.name, print_format)
                pdf_content = get_pdf(html)
                
                zf.writestr(f"{document_id}.pdf", pdf_content)
            except frappe.DoesNotExistError:
                frappe.throw(_(f"Document with ID {document_id} not found"))

    frappe.local.response.filename = "DuplicateReceipt.zip"
    frappe.local.response.filecontent = zip_buffer.getvalue()
    frappe.local.response.type = "download"
    return frappe.local.response

@frappe.whitelist()
def duplicate_receipt_pdf(document_ids, receipt_type, office_copy=False):
    receipt_mapping = {
        "Cashdesk": {
            "doctype": "Water Tax Cash Desk",
            "template": "water_tax/water_tax/doctype/water_tax_cash_desk/water_cashdesk_duplicatereceipt.html",
        },
        "Newconnection": {
            "doctype": "Water Connection",
            "template": "water_tax/templates/print_formats/water_newconnection_payment_receipt.html",
        },
        "Reconnection": {
            "doctype": "Water Reconnection",
            "template": "water_tax/templates/print_formats/water_reconnection_payment_receipt.html",
        },
        "Disconnection": {
            "doctype": "Water Disconnection",
            "template": "water_tax/templates/print_formats/water_disconnection_payment_receipt.html",
        },
         "Siteinspection": {
            "doctype": "Water Connection",
            "template": "water_tax/templates/print_formats/water_newconnection_site_inspection.html",
        }
    }

    if receipt_type not in receipt_mapping:
        frappe.throw(_("Invalid Receipt Type: {0}".format(receipt_type)))

    doctype = receipt_mapping[receipt_type]["doctype"]
    template_path = receipt_mapping[receipt_type]["template"]

    doc = frappe.get_doc(doctype, document_ids)
    
    html = render_template(template_path, {"doc": doc, "office_copy": office_copy})

    pdf = get_pdf(html)
    if pdf:
        filename = f"{receipt_type.lower().replace(' ', '_')}_receipt_{document_ids}.pdf"
        frappe.local.response.filename = filename
        frappe.local.response.filecontent = pdf
        frappe.local.response.type = "download"
    else:
        frappe.throw(_("PDF Not Generated for document ID: {0}".format(document_ids)))



    