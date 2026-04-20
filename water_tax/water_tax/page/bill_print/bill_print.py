import frappe, json
from frappe.utils.pdf import get_pdf
from frappe import _
from frappe import render_template
from water_tax.constants.signature import SIGNATURE_MAP
from water_tax.utils.print_utils import get_logo_base64

@frappe.whitelist()
def download_custom_pdf(document_ids, section, language=None, ulb=None):
    try:
        # document_ids = document_ids.split(',') if isinstance(document_ids, str) else document_ids
        if isinstance(document_ids, str):
            document_ids = json.loads(document_ids)

        html_data = {"doc": document_ids}
        if ulb:
            ulb_name = frappe.db.get_value("ULB", ulb, "ulb_name")
            html_data["ulb_name"] = ulb_name
            html_data["digital_signature"] = SIGNATURE_MAP
            logo_base64 = get_logo_base64(frappe.get_site_path("public", "files", "logo.png"))
            html_data["logo_base64"] = logo_base64
            if frappe.db.exists("Water ULB Representative Signature", {"ulb": ulb}):
                digi_signature = frappe.db.get_value(
                    "Water ULB Representative Signature",
                    ulb,
                    ["signature_173", "signature_174"],
                    as_dict=1,
                )
                SIGNATURE_MAP["signature_173"] = digi_signature.get("signature_173")
                SIGNATURE_MAP["signature_174"] = digi_signature.get("signature_174")
                html_data["digital_signature"] = SIGNATURE_MAP
        if section == "173":
            if language == "en":
                template_path = (
                    "water_tax/templates/print_formats/billprint_173_feature.html"
                )
            elif language == "hindi":
                template_path = (
                    "water_tax/templates/print_formats/173_water_hindi_bill.html"
                )
        elif section == "174":
            if language == "en":
                template_path = (
                    "water_tax/templates/print_formats/billprint_174_feature.html"
                )
            elif language == "hindi":
                template_path = (
                    "water_tax/templates/print_formats/174_water_hindi_bill.html"
                )
        else:
            frappe.throw(_("Invalid section value. Please select a valid section."))
        html = render_template(template_path, html_data)
        # Generate PDF
        pdf = get_pdf(html)
        if pdf:
            # Return PDF as response
            frappe.local.response.filename = "water_bill.pdf"
            frappe.local.response.filecontent = pdf
            frappe.local.response.type = "download"
        else:
            frappe.throw(_("Pdf Not Generated"))
    except Exception as e:
        frappe.log_error(title="water bill print", message=frappe.get_traceback())
