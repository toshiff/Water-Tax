# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from erpnext.accounts.doctype.gl_entry.gl_entry import rename_temporarily_named_docs
from frappe.model.naming import set_name_from_naming_options
from frappe.utils import now
from frappe import _


class WaterBill(Document):
	pass