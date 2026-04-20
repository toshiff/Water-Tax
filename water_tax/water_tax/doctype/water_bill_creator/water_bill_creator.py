# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.schedule_events.water_connection import batch_process
from water_tax.utils.water_tax_calculation import bulk_water_bill_create

class WaterBillCreator(Document):
    def after_insert(self):
        batch_size = 2500  # Define batch size once

        # Fetch water connections in batches
        filters = {"ulb": self.ulb, "disconnect": ["!=", 1]}
        water_connection = batch_process(filters_water=filters)
        for i in range(0, len(water_connection), batch_size):
            batch = water_connection[i : i + batch_size]
            frappe.enqueue(
                bulk_water_bill_create,
                batch=batch,
                bill_date=self.bill_date,
                due_date=self.due_date,
                month=self.month,
                year=self.assessment_year,
                use_deferred_autoname=1,
                timeout=100000,
                queue="long",
            )
            # bulk_water_bill_create(batch,self.bill_date,self.due_date,self.month,self.assessment_year,1)
