# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import add_days, get_first_day, today, getdate, cint, nowdate


class WaterDemandLog(Document):
    pass
