import frappe
from water_tax.utils.common_utils import water_error_log, get_demand_table_name

def process_water_connections():
    new_connections = frappe.get_all("Water Connection", fields=["name", "workflow_state"])
    workflow_states_for_credit = ["Payment Collected", "Payment Approval", "Approved"]
    workflow_states_for_demand = ["Demand Approved", "Payment Collected", "Payment Approval", "Approved"]

    for connection in new_connections:
        credit_exists = frappe.db.exists("Water Credit", {
            "reference_document": connection.name, "reference_document_type": "Water Connection"
        })
        
        if (not credit_exists) and connection.workflow_state in workflow_states_for_credit:
            wc = frappe.get_doc("Water Connection", connection.name)
            try:
                if wc.total_charges > 0:
                    wc.create_credit_water_conn()
            except Exception as e:
                water_error_log("credit for water Connection", frappe.get_traceback(), wc.name, wc.ulb)


        ulb = frappe.db.get_value("Water Connection", connection.name, "ulb")
        water_demand_table_name = get_demand_table_name(ulb)
        demand_exists = frappe.db.exists(water_demand_table_name, {
            "reference_document": connection.name, "reference_document_type": "Water Connection"
        })
        
        if (not demand_exists) and connection.workflow_state in workflow_states_for_demand:
            wc = frappe.get_doc("Water Connection", connection.name)
            try:
                if wc.total_charges > 0:
                    wc.create_demand_water_conn()
            except Exception as e:
                water_error_log("demand for water Connection", frappe.get_traceback(), wc.name, wc.ulb)

@frappe.whitelist()
def execute():
    """Enqueue the patch as a background job."""
    frappe.enqueue("water_tax.patches.create_credit_and_demand_for_water_connection_update_v2.process_water_connections", queue="long", timeout=600)
