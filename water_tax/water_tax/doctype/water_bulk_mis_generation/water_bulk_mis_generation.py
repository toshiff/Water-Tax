# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.utils.common_utils import water_error_log
from frappe.utils import today


class WaterBulkMISGeneration(Document):
    def after_insert(self):
        frappe.enqueue(create_bulk_mis, timeout=10000,
            ulb_list = self.ulb_list, posting_date=self.posting_date,
            reference_name=self.name, queue='long')
    
def create_bulk_mis(ulb_list, posting_date, reference_name):
    for item in ulb_list:
        try:
            mis_generator = frappe.new_doc("Outstanding Dues ULB Wise")
            mis_generator.ulb = item.ulb
            mis_generator.posting_date = posting_date
            mis_generator.insert()
        except Exception as e:
            water_error_log(
                "create_bulk_mis",
                frappe.get_traceback(),
                reference_name,
                item.ulb,
                reference_name
            )

@frappe.whitelist()
def sync_mis_summary():
    ulbs = frappe.get_list("Ulb")
    create_bulk_mis(ulbs, today(), "Scheduled MIS Job")

                  
