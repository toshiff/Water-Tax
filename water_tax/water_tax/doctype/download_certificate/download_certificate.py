# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt
import frappe
from frappe.model.document import Document
from frappe import _


class DownloadCertificate(Document):
	pass

@frappe.whitelist()
def search_certificates(filters,certificate_type):
    doctype_map = {
        "Water Connection": "Water Connection",
        "Water Charges Apply for NOC" : "Water Charges Apply for NOC",
    }
    
    target_doctype = doctype_map.get(certificate_type)
    if not target_doctype:
        frappe.throw(_("Invalid Certificate Type"))
        
    certificates = frappe.get_all(
        target_doctype,
        filters=filters,
        fields=['*']
    )
    if not certificates:
        frappe.throw(_("No Data Found"))
        return False
    return certificates

