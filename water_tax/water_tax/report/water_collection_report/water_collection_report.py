# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
import frappe
from frappe import _
from frappe.utils import flt
from water_tax.utils.report_function import get_details

def execute(filters=None):
	filters = frappe._dict(filters or {})
	if filters.from_date > filters.to_date:
		frappe.throw(_("From Date cannot be greater than To Date"))

	columns = get_columns()
	data = get_data(filters)
	
	return columns, data, None


def get_columns():
	return [
        {
            "label": _("Transaction ID"),
            "fieldtype": "Link",
            "fieldname": "payment_entry",
            "options": "Payment Entry",
            "width": 200,
        },
        {
            "label": _("Date"),
            "fieldtype": "Date",
            "fieldname": "posting_date",
            "options": "Date",
        },
        {
            "label": _("Water ID"),
            "fieldtype": "Link",
            "fieldname": "water",
            "options": "Water",
			"width": 200,
        },
        {
            "label": _("Owner Name"),
            "fieldtype": "Data",
            "fieldname": "applicant_name_english",
			"width": 300,
        },
        {
            "label": _("Mobile No"),
            "fieldtype": "Data",
            "fieldname": "mobile_number",
			"width": 150,
        },
        {
            "label": _("Mode of Payment"),
            "fieldtype": "Link",
            "fieldname": "credit_type",
            "options": "Mode of Payment",
			"width": 200,
        },
        {
            "label": _("Amount"),
            "fieldtype": "Currency",
            "fieldname": "amount",
			"width": 100,
        },
        # {
        #     "label": _("User ID"),
        #     "fieldtype": "Data",
        #     "fieldname": "owner",
        # },
    ]


def get_data(filters):
	data = []
	data = get_details(filters)
	return data




