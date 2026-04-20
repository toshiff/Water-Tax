import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from frappe import _
import json
import io
import zipfile
from frappe.utils.file_manager import save_file_on_filesystem


@frappe.whitelist()
def search_applications(**kwargs):
    if isinstance(kwargs, dict):
        kwargs = frappe._dict(kwargs)

    if not kwargs.get("ulb"):
        frappe.throw(_("ULB is required for search application"))

    doctype_mapping = {
        "New Connection": get_new_connection_applications,
        "NOC":get_noc_applications
    }

    func = doctype_mapping.get(kwargs.get("certificate_type"))
    if func:
        return func(**kwargs)
    else:
        frappe.throw(_("Invalid Certificate Type"))


def get_new_connection_applications(**filters):
    conditions = []
    water_connection_fields = ["ulb","application_number"]
    water_applicant_details = ["mobile_number","applicant_name_english"]

    # Filtering based on the provided fields
    for field, value in filters.items():
        if value:
            if field in water_connection_fields:
                conditions.append(f"WC.{field} = '{value}'")
            elif field == "application_number":
                conditions.append(f"WC.name = '{value}'")
            elif field in water_applicant_details:
                conditions.append(f"wad.{field} = '{value}'")

    # Filtering based on date range
    if filters.get("from_date") and filters.get("to_date"):
        conditions.append(
            f"date(WC.creation) >= '{filters.get('from_date')}' AND date(WC.creation) <= '{filters.get('to_date')}'"
        )

    # Combine conditions
    condition_str = " AND ".join(conditions) if conditions else "WC.docstatus = 0"
    results = frappe.db.sql(
                    f"""
            SELECT 
                WC.application_number,
                WC.zone,
                (SELECT colony_name FROM `tabColony` WHERE name = WC.colony) AS colony, 
                WC.ward,
                WC.city,
                WC.ulb,
                CONCAT_WS(', ', WC.house_no_english, WC.locality_english) AS address,
                WC.name,
                WC.connection_type,
                WC.water_usage_type,
                WC.water_usage_sub_type,
                WC.connection_size,
                WC.certificate_url,
                WC.esigned_cerificate_url,
                wad.applicant_name_english,
                wad.mobile_number,
                'New Connection' AS application_type,
                'Water Connection' as doctype
            FROM `tabWater Connection` WC
            LEFT JOIN `tabWater Applicant Details` wad ON WC.name = wad.parent
            WHERE {condition_str} AND WC.workflow_state = 'Approved'
            ORDER BY WC.creation DESC  -- Sort by creation date, latest first
            """,
            as_dict=True,
            )

    return results


def get_noc_applications(**filters):
    filters['water_connection_id']=filters.get("application_number")
    conditions = []
    fields = [
        "ulb",
        "mobile_number",
        "water_connection_id"  
    ]
    # Filtering based on the provided fields
    for field, value in filters.items():
        if value:
            if field in fields:
                conditions.append(f"WNOC.{field} = '{value}'")
            elif field == "water_connection_id":
                conditions.append(f"WNOC.water_connection_id = '{value}'")

    # Combine conditions
    condition_str = " AND ".join(conditions) if conditions else "WNOC.docstatus = 0"

    results = frappe.db.sql(
        f"""
        SELECT 
            
            WNOC.water_connection as application_number, 
            WNOC.consumer_name as applicant_name_english,
            WNOC.name,
            WNOC.zone,
            WNOC.ulb,
            (SELECT colony_name FROM `tabColony` WHERE name = WNOC.colony) AS colony, 
            WNOC.ward,
            WNOC.mobile_number,
            WNOC.address,
            WNOC.connection_type,
            WNOC.connection_usage_type as water_usage_type,
            WNOC.connection_usage_sub_type as water_usage_sub_type,
            WNOC.connection_size,
            WNOC.is_digitally_signed,
            WNOC.certificate_url,
            WNOC.esigned_cerificate_url,
            'NOC' AS application_type,
            'Water Charges Apply for NOC' as doctype
        FROM `tabWater Charges Apply for NOC` WNOC
        WHERE {condition_str} AND WNOC.workflow_state = 'Approved'
        ORDER BY WNOC.creation DESC  -- Sort by creation date, latest first
        """,
        as_dict=True,
    )
    return results

@frappe.whitelist(allow_guest=True)
def download_custom_pdf(document_ids, doctype, reference_document=None, reference_document_type=None, print_format=None):
    if isinstance(document_ids, str):
        document_ids = document_ids.split(',')
    if len(document_ids) == 1:
        document_id = document_ids[0]
        try:
            doc = frappe.get_doc(doctype, {'name': document_id})
            if reference_document and reference_document_type:
                document = frappe.get_doc(reference_document_type, reference_document)
                if not document.certificate_url:
                    template_path=get_template_path(doctype)
                    html = frappe.render_template(template_path, {"doc": doc})
                    pdf_content = get_pdf(html)
                    file = save_file_on_filesystem(f"{reference_document}-Certificate.pdf", pdf_content)
                    document.certificate_url = file.get("file_url")
                    document.flags.ignore_mandatory = True
                    document.flags.ignore_validation = True
                    document.save()
                    frappe.db.commit()
                return document.certificate_url
            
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
                template_path=get_template_path(doctype)
                html = frappe.render_template(template_path, {"doc": doc})               
                pdf_content = get_pdf(html) 
                zf.writestr(f"{document_id}.pdf", pdf_content)
            except frappe.DoesNotExistError:
                frappe.throw(_(f"Document with ID {document_id} not found"))

    frappe.local.response.filename = "Certificates.zip"
    frappe.local.response.filecontent = zip_buffer.getvalue()
    frappe.local.response.type = "download"
    return frappe.local.response


def get_template_path(doctype):
    mapping = {
        "Water Connection": "water_tax/templates/print_formats/water_new_connection_certificate.html",
        "Water": "water_tax/templates/print_formats/water_noc_english.html"
    }
    if doctype in mapping:
        return mapping[doctype]
    else:
        frappe.throw(_(f"No template defined for doctype: {doctype}"))
