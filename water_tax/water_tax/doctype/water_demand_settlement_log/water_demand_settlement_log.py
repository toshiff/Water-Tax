# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.utils import today, nowtime, flt, nowdate, cint
from frappe.model.document import Document
import json
from water_tax.utils import update_mis_log
from water_tax.utils.common_utils import get_demand_table_name


class WaterDemandSettlementLog(Document):
    def after_insert(self):
        try:
            self.demand_table_name = get_demand_table_name(self.ulb_city_code)
            self.process_demand_clearing()
        except Exception as e:
            frappe.log_error(
                "Error in Water Demand settlement after_insert",
                message=frappe.get_traceback(),
            )

    def process_demand_clearing(self):
        try:
            demand_data_json = self.water_demands
            demand_data = json.loads(demand_data_json)

            if len(demand_data):
                frappe.db.sql(
                    f"""
                    UPDATE `tab{self.demand_table_name}`
                    SET cleared = 0, clearing_date = NULL
                    WHERE cancelled = 0 AND water_id=%s
                    """,
                    self.water_id,
                )
                self.initiate_demand_clearing_process(demand_data)
                frappe.db.commit()
                if not self.ignore_mis_summary_update:
                    _update_mis_log = frappe.db.get_value(
                        "Water Admin Settings", "Water Admin Settings", "update_mis_log"
                    )
                    if cint(_update_mis_log) == 1:
                        update_mis_log(
                            water_id=self.water_id,
                            ulb=self.ulb_city_code,
                            advance_amount=self.remaining_payable,
                        )
            elif self.total_collection:
                # if no demand found for water_id
                # If the total collection is not zero, we need to set for Advance
                self.remaining_payable = flt(self.total_collection)
                self.save()

        except Exception as e:
            frappe.db.rollback()
            frappe.log_error(
                "Error in process_demand_clearing", message=frappe.get_traceback()
            )

    def initiate_demand_clearing_process(self, demand_data):
        remaining_collection = self.total_collection
        clear_demands = []
        split_demands = []

        try:
            for demand in demand_data:
                if remaining_collection <= 0:
                    break

                demand_amount = flt(demand.get("amount"))
                demand_name = demand.get("name")

                if demand_amount <= remaining_collection:
                    remaining_collection -= demand_amount
                    clear_demands.append(demand_name)
                else:
                    split_demands.append(
                        {"name": demand_name, "remaining_payable": remaining_collection}
                    )
                    remaining_collection = 0
                    clear_demands.append(demand_name)

            self.batch_update_demands(clear_demands, remaining_collection)
            self.batch_split_and_clear_demands(split_demands)
        except Exception as e:
            frappe.log_error(
                "Error in initiate_demand_clearing_process",
                message=frappe.get_traceback(),
            )

    def batch_update_demands(self, clear_demands, remaining_collection=0):
        if clear_demands:
            try:
                frappe.db.sql(
                    f"""
                    UPDATE `tab{self.demand_table_name}`
                    SET cleared = 1, clearing_date = %s
                    WHERE name IN %s
                    """,
                    (nowdate(), tuple(clear_demands)),
                )

                self.cleared_water_demands = json.dumps(clear_demands)
                self.remaining_payable = remaining_collection
                self.flags.ignore_permissions = True
                self.flags.ignore_links = True
                self.save()
                frappe.db.commit()
            except Exception as e:
                frappe.db.rollback()
                frappe.log_error(
                    "Error in batch_update_demands", message=frappe.get_traceback()
                )

    def batch_split_and_clear_demands(self, split_demands):
        if split_demands:
            try:
                for demand in split_demands:
                    demand_doc = frappe.get_doc(self.demand_table_name, demand["name"])

                    # Create a new demand for the remaining amount
                    new_outstanding_amount = (
                        demand_doc.get("amount") - demand["remaining_payable"]
                    )
                    new_demand = frappe.copy_doc(demand_doc)
                    new_demand.update(
                        {
                            "amount": new_outstanding_amount,
                            "cleared": 0,
                            "reason": "Settlement split",
                        }
                    )
                    new_demand.flags.ignore_links = True
                    new_demand.insert(ignore_permissions=True)

                    # Update the current demand with the cleared amount
                    demand_doc.update(
                        {
                            "cleared": 1,
                            "clearing_date": today(),
                            "clearing_time": nowtime(),
                            "transaction_id": self.name,
                            "amount": demand["remaining_payable"],
                            "reason": "Settlement split",
                        }
                    )
                    demand_doc.flags.ignore_links = True
                    demand_doc.save(ignore_permissions=True)
                    frappe.db.commit()
            except Exception as e:
                frappe.db.rollback()
                frappe.log_error(
                    "Error in batch_split_and_clear_demands",
                    message=frappe.get_traceback(),
                )
