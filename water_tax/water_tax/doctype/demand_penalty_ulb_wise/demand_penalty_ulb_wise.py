# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class DemandPenaltyULBWise(Document):
    @frappe.whitelist()
    def create_penalty(self):
        frappe.enqueue(
            "water_tax.schedule_events.water_penalty_v2.create_penalty_manually",
            ulb=self.ulb,
            date=self.posting_date,
            month=self.month,
            penalty_document_no=self.name,
            fiscal_year=self.assessment_year,
            timeout=10000,
            queue="long",
        )
