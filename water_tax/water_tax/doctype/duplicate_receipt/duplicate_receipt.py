# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document


class DuplicateReceipt(Document):
    pass


@frappe.whitelist()
def search_receipts(filters, receipt_type):
    doctype_map = {
        "Water Connection": "Water Connection",
        "Water Charges": "Water Charges",
    }
    target_doctype = doctype_map.get(receipt_type)
    if not target_doctype:
        frappe.throw(_("Invalid receipt type"))

    receipts = frappe.get_all(target_doctype, filters=filters, fields=["*"])
    if not receipts:
        frappe.throw(_("No Data Found"))
        return False
    return receipts
