# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.utils.water_tax_calculation import get_water_fees_amount


class WaterBillCurrentAmountUpdateTool(Document):
    def after_insert(self):
        frappe.enqueue(self.update_amount, ulb=self.ulb, queue="long", timeout=40000)

    def update_amount(self, ulb=None):
        bills = frappe.get_all("Water Bill", filters={"ulb": ulb}, fields=["*"])
        for row in bills:
            water_details = frappe.db.get_value(
                "Water",
                row.water_id,
                ["water_usage_type", "water_usage_sub_type"],
                as_dict=True,
            )

            if water_details:
                # Update row with water_usage_type and water_usage_sub_type
                row.water_usage_type = water_details.get("water_usage_type")
                row.water_usage_sub_type = water_details.get("water_usage_sub_type")

                # Now calculate fees based on updated row
                fees = get_water_fees_amount(
                    row,
                    row.get("bill_date"),
                    row.get("month"),
                    row.get("assessment_year"),
                )

                # Set all three fields in one db call
                frappe.db.set_value(
                    "Water Bill",
                    row.name,
                    {
                        "water_usage_type": row.water_usage_type,
                        "water_usage_sub_type": row.water_usage_sub_type,
                        "current_fees": fees,
                    },
                )
