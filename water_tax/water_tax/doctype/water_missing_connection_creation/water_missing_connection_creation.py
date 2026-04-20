# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import now, getdate
from frappe.model.mapper import get_mapped_doc
from water_tax.api.tax_calculation import initiate_jv_for_new_connection
from water_tax.utils.common_utils import is_finance_enabled
from frappe import _
from water_tax.utils.water_tax_calculation import get_demand_table_name



class WaterMissingConnectionCreation(Document):
    def on_update(self):
        existing_record = None
        if self.ulb and self.old_water_id: 
            existing_record = frappe.get_value('Water', {'old_water_id': self.old_water_id, "ulb":self.ulb}, 'old_water_id')
        
        if existing_record:
            frappe.throw(_(f"Record already exists for Old Water ID: {self.old_water_id} and ULB: {self.ulb}"))
        else:
             self.create_water()
             
             
    def create_water(self, confirmation=True):   
        if not self.get("__islocal"):
            water_doc = get_mapped_doc(
                "Water Missing Connection Creation",
                self.name,
                {
                    "Water Missing Connection Creation": {
                        "doctype": "Water",
                        "water_missing_connection_reference": self.name,
                    },
                },
                None,
            )
            user_email = frappe.session.user
            user_full_name = frappe.db.get_value(
                "User", frappe.session.user, "full_name"
            )
            self.approved_by = f"{user_email}/{user_full_name}"
            self.approval_date = now()
            water_doc.name = self.name
            water_doc.insert(ignore_permissions=True)
            self.application_number = water_doc.name
            if self.amount > 0 :
                self.create_demand_missing_conn(water_doc.name)
                self.create_credit_missing_conn(water_doc.name)
            self.set("water_id", water_doc.name, None)  

    def get_payment_time_details(self):     
        payment_date = getdate(self.collection_date)
        payment_month = payment_date.strftime('%-m')
        fiscal_year_start = payment_date.year if payment_date.month >= 4 else payment_date.year - 1
        fiscal_year_end = fiscal_year_start + 1
        fiscal_year_range = f"{fiscal_year_start}-{str(fiscal_year_end)[2:]}"

        return frappe._dict({
            "payment_date": payment_date,
            "payment_month": payment_month,
            "fiscal_year_range": fiscal_year_range,
        })

    def create_credit_missing_conn(self,water_id):
        payment_time_details = self.get_payment_time_details()
        # Check if the water credit already exists
        existing_credit = frappe.get_all('Water Credit', filters={
            'reference_document': self.name,
            'month': payment_time_details.payment_month,
            'assessment_year': payment_time_details.fiscal_year_range,
            'amount': self.amount
        })
        if existing_credit:
            return
        water_credit = frappe.get_doc({
            "doctype":"Water Credit",
            "water_id": water_id,
            "ulb": self.ulb,
            "credit_type": "Cash Payment",
            "amount": self.amount,
            "remark": "Payment from Missing Connection",
            "zone": self.zone,
            "ward": self.ward,
            "posting_date": payment_time_details.payment_date,
            "month": payment_time_details.payment_month,
            "book_number": self.book_number,
            "receipt_number": self.receipt_no,
            "assessment_year": payment_time_details.fiscal_year_range,
            "reference_document": self.name,
            "reference_document_type": "Water Missing Connection Creation",
            "usage_type": self.water_usage_type
        })
        water_credit.flags.ignore_links = True
        water_credit.insert(ignore_permissions=True)

    def create_demand_missing_conn(self, water_id):
        payment_time_details = self.get_payment_time_details()
        water_demand_table_name = get_demand_table_name(self.ulb)
        existing_demand = frappe.get_all( water_demand_table_name, filters={
            'reference_document': self.name,
            'month': payment_time_details.payment_month,
            'assessment_year': payment_time_details.fiscal_year_range,
            'amount': self.amount
        })
        if existing_demand:
            return
        water_demand = frappe.get_doc({
            "doctype": water_demand_table_name,
            "water_id": water_id,
            "ulb": self.ulb,
            "type": "Fees",
            "tax_type": "MG",
            "amount": self.amount,
            "remark": "Demand For Missing Connection",
            "zone": self.zone,
            "ward": self.ward,
            "posting_date": payment_time_details.payment_date,
            "month": payment_time_details.payment_month,
            "assessment_year": payment_time_details.fiscal_year_range,
            "is_security_collected": 1,
            "deposit_collected": self.amount,
            "reference_document_type": "Water Missing Connection Creation",
            "reference_document": self.name
	    })
        water_demand.flags.ignore_links = True
        water_demand.insert(ignore_permissions=True)

        # need to work on creating water security log (missed Here)
            



        
   