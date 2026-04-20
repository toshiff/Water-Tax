# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.schedule_events.water_connection import calculate_bill_logs_on_ulbs


class DemandBillingULBWise(Document):
    def after_insert(self):
        try:
            billing_status_details = calculate_bill_logs_on_ulbs(
                [self.ulb], self.posting_date, self.month, self.year, self.name
            )
            frappe.db.set_value(
                "Demand Billing ULB Wise",
                self.name,
                "total_consumer",
                billing_status_details.get("total_consumer", 0),
            )
        except Exception as e:
            frappe.log_error(
                title="Error saving demand billing", message=frappe.get_traceback()
            )
