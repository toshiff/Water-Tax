# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class BulkDemandPenaltyULBWise(Document):
    @frappe.whitelist()
    def create_bulk_penalty(self):
        for row in self.bulk_demand_penalty_ulb_wise_details:
            doc = frappe.get_doc(
                dict(
                    doctype="Demand Penalty ULB Wise",
                    ulb=row.ulb,
                    month=self.month,
                    posting_date=row.posting_date,
                    assessment_year=self.assessment_year,
                )
            ).insert(ignore_permissions=True)
            doc.create_penalty()
        return True
