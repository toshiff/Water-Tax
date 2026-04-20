# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
import json
from frappe import _
from frappe.utils import today
from frappe.model.document import Document
from water_tax.api.tax_calculation import settle_water_demand
from water_tax.utils.common_utils import get_demand_table_name

class WaterDemandModification(Document):

    def after_insert(self):
        water_demand_table_name = get_demand_table_name(self.ulb_code)

        if self.add_demand and self.table_qdxg:
            create_demands(self, water_demand_table_name)
        if self.delete_demand and self.table_gqil:
            self.cancel_demand(water_demand_table_name)


    @frappe.whitelist()
    def fetch_demand(self):
        print(self.get("water_connection_id", False), self.get("ulb_code", False))
        if self.get("ulb_code", False) and self.get("water_connection_id", False):
            water_demand_table_name = get_demand_table_name(self.get("ulb_code"))

            query = f"""
                select SUM(amount) as amount,
                posting_date as date, remark,
                GROUP_CONCAT(name) as demand_ids,
                reference_document as document_number,
                month, assessment_year as year,
                type as document_type
                FROM `tab{water_demand_table_name}` 
                WHERE water_id = "{self.get("water_connection_id")}" 
                AND ulb = "{self.get("ulb_code")}"
                AND cancelled = 0
                AND reference_document_type = "Water Demand Modification"
                GROUP BY reference_document, assessment_year, posting_date, type
                Order BY assessment_year, posting_date DESC;
            """

            data = frappe.db.sql(query, as_dict=True)

            if not len(data):
                frappe.msgprint(_("No Demand Found"))
                return []
            else:

                self.set("table_gqil", data)

    @frappe.whitelist()
    def cancel_demand(self, water_demand_table_name):
        status = True
        delete_demand = []
        for demand in self.table_gqil:
            if demand.demand_ids and isinstance(demand.demand_ids, str):
                delete_demand += demand.demand_ids.split(",")
            else:
                frappe.throw(_("Demand Not found for deletion"))
                
        if len(delete_demand):
            try:
                query = f"""
                    UPDATE `tab{water_demand_table_name}`
                    SET cancelled = 1, deletion_remark = %s
                    WHERE name in %s
                """

                frappe.db.sql(
                    query,
                    (self.remark, tuple(delete_demand)),
                    debug=True
                )
            except Exception as e:
                frappe.log_error(
                    f"Error in cancelling water demand: {e}",
                    message=frappe.get_traceback(),
                )
                status = False
        return status


def create_demands(doc, water_demand_table_name):

    billing_cycle_days = frappe.db.get_value(
        "Water ULB Mapping", doc.ulb_code, "billing_due_date"
    )
    if billing_cycle_days:
        due_date = frappe.utils.add_days(today(), int(billing_cycle_days))
    else:
        frappe.throw(_("Set Billing Due Date (In Days) in Water ULB Mapping"))

    for demand in doc.table_qdxg:
        if not doc.remark:
            frappe.throw("Please enter Remark")
            return
        billing_cycle_days = (
            frappe.db.get_value("Water ULB Mapping", doc.ulb_code, "billing_due_date")
            or 0
        )
        postind_date = demand.get("posting_date") or today()
        due_date = frappe.utils.add_days(postind_date, int(billing_cycle_days))
        if demand.fees_amount:

            fee_demand = frappe.get_doc(
                {
                    "doctype": water_demand_table_name,
                    "ulb": doc.ulb_code,
                    "water_id": doc.water_connection_id,
                    "posting_date": postind_date,
                    "due_date": due_date,
                    "zone": doc.zone,
                    "ward": doc.ward,
                    "type": "Fees",
                    "tax_type": "MG",
                    "amount": demand.fees_amount,
                    "assessment_year": demand.year,
                    "month": demand.month,
                    "remark": doc.remark,
                    "reason": "Via Modification",
                    "reference_document": doc.name,
                    "reference_document_type": "Water Demand Modification",
                }
            )

            fee_demand.flags.ignore_links = True
            fee_demand.insert(ignore_permissions=True)

        if demand.penality:
            penality_demand = frappe.get_doc(
                {
                    "doctype": water_demand_table_name,
                    "ulb": doc.ulb_code,
                    "water_id": doc.water_connection_id,
                    "posting_date": postind_date,
                    "due_date": due_date,
                    "zone": doc.zone,
                    "ward": doc.ward,
                    "type": "Penalty",
                    "tax_type": "MG",
                    "amount": demand.penality,
                    "assessment_year": demand.year,
                    "month": demand.month,
                    "remark": doc.remark,
                    "reason": "Via Modification",
                    "reference_document": doc.name,
                    "reference_document_type": "Water Demand Modification",
                }
            )

            penality_demand.flags.ignore_links = True
            penality_demand.insert(ignore_permissions=True)

    settle_water_demand(doc.water_connection_id)
