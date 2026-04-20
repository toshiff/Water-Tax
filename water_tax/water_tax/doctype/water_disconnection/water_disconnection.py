# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import cint, now, nowdate, flt, nowtime, getdate, today
from frappe.query_builder.functions import Concat
from frappe import _
from water_tax.api.tax_calculation import settle_water_demand, initiate_jv_for_disconnetion_and_reconnection
from water_tax.utils.common_utils import is_finance_enabled, create_demand_water_conn, create_credit_water_conn
from water_tax.api.water_connection import get_connections


class WaterDisconnection(Document):
    def validate(self):
        self.validate_dues()

    @frappe.whitelist()
    def tax_amount(self):
        settle_water_demand(self.water_connection_id)
        self.set_amount()
    
    def set_amount(self):
        cash_doc = frappe.new_doc("Water Tax Cash Desk")
        cash_doc.water_connection = self.water_connection_id
        cash_doc.get_water_details()
        self.set("total_due", cash_doc.total_payable)
        return cash_doc
    
    @frappe.whitelist()
    def save_water_disconnection(self):
        water_doc = frappe.get_doc("Water", self.water_connection_id)
        water_doc.disconnect_in_progress = 1
        water_doc.save(ignore_permissions=True)
        self.save()
        return self.name

    def on_update(self):
        self.disconnect_water()
        self.update_payment_collected()
        self.update_on_payment_collected()

    def validate_dues(self):
        if self.disconnection_type == "Permanent":
            if self.total_due and self.total_due > 0:
                frappe.throw(_("You need to clear your pending dues first."))

    def disconnect_water(self):
        if self.get("__islocal"):
            return
        doc_before_save = self.get_doc_before_save()
        if not doc_before_save or doc_before_save.workflow_state == "Approved":
            return
        if not frappe.db.exists("Water", self.water_connection_id):
            frappe.throw(
                _(f"Water Application not found for ID: {self.water_connection_id}")
            )
            return
        water_doc = frappe.get_doc("Water", self.water_connection_id)
        if self.workflow_state == "Approved":
            water_doc.update(
                {
                    "disconnect": 1,
                    "disconnection_type": self.disconnection_type,
                    "reconnect": 0,
                    "reconnect_in_progress": 0,
                    "disconnect_in_progress": 1,
                }
            )
            
        elif self.workflow_state == "Rejected":
            water_doc.update(
                {
                    "disconnect": 0,
                    "disconnection_type": "",
                    "disconnect_in_progress": 0,
                }
            )
        water_doc.save(ignore_permissions=True)
        
    def update_payment_collected(self):
        if not self.get("__islocal"):
            doc_before_save = self.get_doc_before_save()
            if (
                doc_before_save
                and doc_before_save.workflow_state != "Approved"
                and self.workflow_state == "Document Verified"
            ):
                if flt(self.total_charges) > 0:
                    create_demand_water_conn(self,"Demand generated from Water Disconnection")
                    self.demand_date = now()
                    
                    
    def update_on_payment_collected(self):
        if not self.get("__islocal"):
            doc_before_save = self.get_doc_before_save()
            if (
                doc_before_save
                and doc_before_save.workflow_state != "Approved"
                and self.workflow_state == "Payment Collected"
            ):
                if flt(self.total_charges) > 0:
                    create_credit_water_conn(self,"Payment from Water Disconnection", self.connection_usage_type)
                
                if self.cheque==1:
                    self.create_cheque_payment()
                                    
        
    def create_jv_for_diconnection(self):
        demands_and_credits = initiate_jv_for_disconnetion_and_reconnection(self)
        self.demand_and_credits = demands_and_credits
        
    def create_cheque_payment(self):
        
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
            "source_doctype": "Water Disconnection",
            "source_id": self.name,
            "user_id": frappe.session.user,
            "amount": self.total_charges,
            "water_connection": self.water_connection_id,
            "mobile_no": self.mobile_number,
            "ulb": self.ulb
        })

        if self.cheque_number:
            ccl.save(ignore_permissions=True)
            
    def create_cheque_payment_for_due(self):
        existing_cheque_payment = frappe.get_all('Water Cheque Payment', filters={
            'source_doctype': "Water",
            'source_id': self.water_connection_id,
            'cheque_issue_date': self.due_cheque_issue_date,
            'cheque_number': self.due_cheque_number
        })
        
        if existing_cheque_payment:
            return
        
        if self.due_cheque:
            ccl = frappe.get_doc({
            "doctype": "Water Cheque Payment",
            "cheque_issue_date": self.due_cheque_issue_date,
            "cheque_number": self.due_cheque_number,
            "account_holder_name": self.due_account_holder_name,
            "bank_name": self.due_bank_name,
            "status": "Pending",
            "source_doctype": "Water",
            "source_id": self.water_connection_id,
            "user_id": frappe.session.user,
            "amount": self.total_due,
            "water_connection": self.water_connection_id,
            "mobile_no": self.mobile_number,
            "ulb": self.ulb
            })
        if self.due_cheque_number:
            ccl.save(ignore_permissions=True)
        
   
    @frappe.whitelist()
    def get_water_details_pay(self):
        cash_doc = self.set_amount()
        try:
            cash_doc.remarks = "Payment Collected while Water Disconnection"
            if self.due_cash:
                cash_doc.cash = self.due_cash
            else:
                cash_doc.cheque = self.due_cheque
                cash_doc.cheque_issue_date = self.due_cheque_issue_date
                cash_doc.cheque_number = self.due_cheque_number
                cash_doc.account_holder_name = self.due_account_holder_name
                cash_doc.bank_name = self.due_bank_name
                cash_doc.cheque_status = "Pending"
                self.create_cheque_payment_for_due()
            cash_doc.insert(ignore_permissions=True)
            cash_doc.collect_water_charges()
            self.total_due = 0
            self.ref_doc = cash_doc.name
                   
            frappe.msgprint("Payment Successfully Completed")

            return {
                "message": "Record successfully saved to Water Tax Cash Desk",
                "water_tax_cash_desk": cash_doc.name
            }
        except frappe.ValidationError as ve:
            frappe.log_error(frappe.get_traceback(), "Validation Error in Water Tax Cash Desk")
            return {"error": f"Validation error: {ve}"}
        except Exception as e:
            frappe.log_error(frappe.get_traceback(), "Water Tax Cash Desk Insert Error")
            return {"error": f"An error occurred: {e}"}   

@frappe.whitelist()
def save_approval_attachments(docname, attachment, remarks, verification_type, action):
    doc = frappe.get_doc("Water Disconnection", docname)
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
    