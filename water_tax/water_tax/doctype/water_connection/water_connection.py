# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe 
from frappe.model.document import Document
from frappe.utils import cint, now, getdate, flt
from frappe.model.mapper import get_mapped_doc
from frappe.query_builder.functions import Concat
from water_tax.api.tax_calculation import initiate_jv_for_new_connection
from water_tax.utils.common_utils import is_finance_enabled, create_demand_water_conn, create_credit_water_conn
from frappe import _
from water_tax.utils.security_deposit_utils import check_security_log, create_water_security_return_log
from water_tax.utils import get_demand_table_name
import time
import json


class WaterConnection(Document):
    def on_update(self):
        self.create_water()
        self.update_payment_collected()
        self.update_on_payment_collected()
    
    def after_insert(self):
        if self.applied_by == "ULB":
            frappe.db.set_value('Water Connection', self.name, 'workflow_state', 'Document Verified')
    
    
    def create_water(self):
        if not self.get("__islocal"):
            doc_before_save = self.get_doc_before_save()
            if (
                doc_before_save
                and doc_before_save.workflow_state != "Approved"
                and self.workflow_state == "Approved"
            ):
                water_doc = get_mapped_doc(
                    "Water Connection",
                    self.name,
                    {
                        "Water Connection": {
                            "doctype": "Water",
                            "water_connection_reference": self.name,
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
                water_doc.insert(ignore_permissions=True)
                self.application_number = water_doc.name

                sdl = check_security_log(self.name)
                if sdl:
                    frappe.db.set_value(
                        "Security Deposit Log",
                        sdl,
                        "water_id",
                        water_doc.name,
                    )
                if self.cheque==1:
                    time.sleep(2)
                    self.update_cheque_payment()
                

    def update_payment_collected(self):
        if not self.get("__islocal"):
            doc_before_save = self.get_doc_before_save()
            demand_table = get_demand_table_name(self.ulb)
            if (
                doc_before_save
                and doc_before_save.workflow_state != "Demand Approved"
                and self.workflow_state == "Site Inspected"
            ):
                water_demand = frappe.get_value(demand_table, {"water_id": self.name, "cancelled": 0}, "name")
                if water_demand:
                    frappe.db.set_value(demand_table, water_demand, "cancelled", 1)
                    
            if (
                doc_before_save
                and doc_before_save.workflow_state != "Approved"
                and self.workflow_state == "Demand Approved"
            ):
                
                if flt(self.total_charges) > 0 :
                    create_demand_water_conn(self,"Demand generated from Water Connection")
                    self.demand_date = now()

                if self.cash==1 and is_finance_enabled():
                    self.create_jv_for_water_new_connection()
               
                    
                    
    def update_on_payment_collected(self):
        if not self.get("__islocal"):
            doc_before_save = self.get_doc_before_save()
            user_email = frappe.session.user
            user_full_name = frappe.db.get_value(
                "User", user_email, "full_name"
            )
            demand_table = get_demand_table_name(self.ulb)
            if (
                doc_before_save
                and doc_before_save.workflow_state != "Payment Collected"
                and self.workflow_state == "Demand Approved"
            ):
                water_demand = frappe.db.get_value(
                    demand_table, 
                    {"water_id": self.name, "cancelled": 0, "cleared": 1}, 
                    "name"
                )
                water_credit = frappe.db.get_value(
                    "Water Credit", 
                    {"water_id": self.name, "reverse": 0}, 
                    "name"
                )

                if water_demand:
                    frappe.db.set_value("Water Demand", water_demand, "cleared", 0)
                if water_credit:
                    frappe.db.set_value("Water Credit", water_credit, {
                        "reverse": 1,
                        "deletion_status": 1,
                        "reverse_date": now(),
                        "reverse_by": f"{user_email}/{user_full_name}",
                        "reverse_remarks": "Water Connection payment revoked"
                    })
                    
            if (
                doc_before_save
                and doc_before_save.workflow_state != "Approved"
                and self.workflow_state == "Payment Collected"
            ):
                if flt(self.total_charges) > 0 :
                    create_credit_water_conn(self,"Payment from Water Connection", self.water_usage_type)
                
                if self.cheque==1:
                    self.create_cheque_payment()

                user_email = frappe.session.user
                user_full_name = frappe.db.get_value(
                    "User", frappe.session.user, "full_name"
                )
                self.payment_collected_by = f"{user_email}/{user_full_name}"
                self.payment_date = now()
                

    @frappe.whitelist()
    def get_other_payments_methods(self):
        payment_methods = []
        if frappe.db.exists("Water ULB Mapping", {"name": self.ulb, "enable_other_payment_type": 1}):
            payment_methods = frappe.get_all(
                "Other Payments Detials",
                filters = {"parent": self.ulb},
                fields = ["name", "payment_method"]
            )  
        if len(payment_methods):
            return payment_methods  
        else:
            return []           
                
    def create_jv_for_water_new_connection(self):

        new_connection_amounts_map = {
            "security_deposit": self.get("security_deposit"),
            "installation_charges": self.get("installation_charges"),
            "new_connection_charges": self.get("new_connection_charges"),
            "material_charges": self.get("meterial_charges"),
            "other_charges": self.get("other_charges"),
            "labour_charges": self.get("labor_charges"),
            "meter_charges": self.get("meter_charges"),
            "road_cutting_charges": self.get("road_cutting_charges"),
            "illegal_colony_development_charges": self.get("illegal_colony_development_charges")
        } 

        initiate_jv_for_new_connection(new_connection_amounts_map, self.get("ulb", None),
            self.get("name", None), self.get_credit_account())

    def get_credit_account(self):
        return frappe.db.get_value("Company", self.ulb, "default_cash_account")
            
                
    def create_cheque_payment(self):
        dd = frappe.get_doc('Water Connection', self.name)

        if dd.details_of_applicant:
            m_no = dd.details_of_applicant[0].mobile_number
        else:
            frappe.throw(_("No applicant details found in Water Connection"))
            
        existing_cheque_payment = frappe.get_all('Water Cheque Payment', filters={
            'source_id': self.name,
            'cheque_issue_date': self.cheque_issue_date,
            'cheque_number': self.cheque_number
        })
        
        if existing_cheque_payment:
            return
        
        ccl = frappe.get_doc({
            "doctype": "Water Cheque Payment",
            "cheque_issue_date": self.cheque_issue_date,
            "cheque_number": self.cheque_number,
            "account_holder_name": self.account_holder_name,
            "bank_name": self.bank_name,
            "status": "Pending",
            "source_doctype": "Water Connection",
            "source_id": self.name,
            "user_id": frappe.session.user,
            "amount": self.total_charges,
            "mobile_no": m_no,
            "ulb": self.ulb
        })

        if self.cheque_number:
            ccl.save(ignore_permissions=True)
            
            
    def update_cheque_payment(self):
        dd = frappe.get_doc('Water Connection', self.name)
        if dd.details_of_applicant:
            m_no = dd.details_of_applicant[0].mobile_number
        else:
            frappe.throw(_("No applicant details found in Water Connection"))
            
        
        water_cheque = frappe.db.get_value('Water Cheque Payment', {'cheque_number': self.cheque_number, 'mobile_no': m_no, 'ulb':self.ulb}, ['name'])
        wc = frappe.get_doc("Water Cheque Payment",water_cheque)
        
        water = frappe.db.get_value('Water', {'water_connection_reference': self.name}, ['name'])
    
        wc.water_connection = water 
        wc.save(ignore_permissions=True)

@frappe.whitelist()
def save_approval_attachments(docname, attachment, remarks, verification_type, action):
    doc = frappe.get_doc("Water Connection", docname)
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
   
@frappe.whitelist() 
def create_jv_from_cheque(doc):
    doc.create_jv_for_water_new_connection()

@frappe.whitelist()
def online_pending_payment(doc):
    if isinstance(doc, str):
        doc = json.loads(doc)

    doc = frappe._dict(doc)
    
    return frappe.get_value(
        "ENP Payment Request",
        {
            "ref_name": doc.name,
            "ref_document": doc.doctype,
            "status": "Pending",
            "amount": doc.total_charges
        }
    )
