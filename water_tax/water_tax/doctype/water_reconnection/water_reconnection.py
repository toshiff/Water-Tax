# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import cint, now, getdate, flt
from frappe.model.mapper import get_mapped_doc
from frappe.query_builder.functions import Concat
from water_tax.api.tax_calculation import initiate_jv_for_disconnetion_and_reconnection
from water_tax.utils.common_utils import is_finance_enabled, create_demand_water_conn, create_credit_water_conn
from frappe import _
from frappe.model.document import Document
import time


class WaterReconnection(Document):
    def on_update(self):
        self.reconnect_water()
        self.update_payment_collected()
        self.update_on_payment_collected()
       

    @frappe.whitelist()
    def save_water_reconnection(self):
        water_doc = frappe.get_doc("Water", self.water_connection)
        water_doc.reconnect_in_progress = 1
        water_doc.save(ignore_permissions=True)
        self.save()
        return self.name

    def reconnect_water(self):
        if self.get("__islocal"):
            return
        doc_before_save = self.get_doc_before_save()
        if not doc_before_save or doc_before_save.workflow_state == "Approved":
            return
        if not frappe.db.exists("Water", self.water_connection):
            frappe.throw(
                _(f"Water Application not found for ID: {self.water_connection}")
            )
            return
        water_doc = frappe.get_doc("Water", self.water_connection)
        if self.workflow_state == "Approved":
            water_doc.update(
                {
                    "disconnect": 0,
                    "disconnection_type": "",
                    "reconnect": 1,
                    "reconnect_in_progress": 1,
                    "disconnect_in_progress": 0,
                    "water_reconnection_reference": self.name,
                }
            )
            frappe.msgprint(
                f"Your Application {self.name} for Reconnection of {water_doc.name} (Water ID) has been approved."
            )
            
        elif self.workflow_state == "Rejected":
            water_doc.update(
                {
                    "reconnect": 0,
                    "reconnect_in_progress": 0,
                }
            )
        water_doc.save(ignore_permissions=True)
        
        
        
    def update_payment_collected(self):
        if not self.get("__islocal"):
            doc_before_save = self.get_doc_before_save()
            if (
                doc_before_save
                and doc_before_save.workflow_state != "Approved"
                and self.workflow_state == "Demand Generated"
            ):
                if flt(self.total_charges) > 0 :
                    create_demand_water_conn(self,"Demand generated from Water Reconnection")
                    self.demand_date = now()
                
    def update_on_payment_collected(self):
        if not self.get("__islocal"):
            doc_before_save = self.get_doc_before_save()
            if (
                doc_before_save
                and doc_before_save.workflow_state != "Approved"
                and self.workflow_state == "Payment Collected"
            ):
                if flt(self.total_charges) > 0 :
                    create_credit_water_conn(self,"Payment from Water Reconnection", self.usage_type)
                
                if self.cheque==1:
                    self.create_cheque_payment()
               
                        
                
    def create_jv_for_reconnection(self):
        demands_and_credits = initiate_jv_for_disconnetion_and_reconnection(self)
        self.demand_and_credits = demands_and_credits
        
    def create_cheque_payment(self):
        dd = frappe.get_doc('Water Reconnection', self.name)

        if dd.applicant_details:
            m_no = dd.applicant_details[0].mobile_number
        else:
            frappe.throw(_("No applicant details found in Water Reconnection"))
            
        existing_cheque_payment = frappe.get_all('Water Cheque Payment', filters={
            'source_id': self.name,
            'cheque_issue_date': self.cheque_date,
            'cheque_number': self.cheque_number
        })
        
        if existing_cheque_payment:
            return
            
        
        ccl = frappe.get_doc({
            "doctype": "Water Cheque Payment",
            "cheque_issue_date": self.cheque_date,
            "cheque_number": self.cheque_number,
            "account_holder_name": self.cheque_drawer_name,
            "bank_name": self.cheque_bank_name,
            "status": "Pending",
            "source_doctype": "Water Reconnection",
            "source_id": self.name,
            "user_id": frappe.session.user,
            "water_connection": self.water_connection,
            "amount": self.total_charges,
            "mobile_no": m_no,
            "ulb": self.ulb
        })

        if self.cheque_number:
            ccl.save(ignore_permissions=True)
            

@frappe.whitelist()
def save_approval_attachments(docname, attachment, remarks, verification_type, action):
    doc = frappe.get_doc("Water Reconnection", docname)
    doc.append(
        "approval_attachment",
        {
            "action_by": frappe.session.user,
            "remark": remarks,
            "submittedcomment_datetime": now(),
            "verification_type": verification_type,
            "status": action,
            "attachment": attachment,
        },
    )
    doc.save()
    frappe.db.commit()
