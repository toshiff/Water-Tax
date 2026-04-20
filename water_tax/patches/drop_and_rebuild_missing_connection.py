import frappe

def execute():
    table_name = "tabWater Missing Connection Creation"

    # Check if the table exists before attempting to drop it
    if frappe.db.table_exists(table_name):
        frappe.db.sql(f"DROP TABLE `{table_name}`")
        frappe.db.commit()
        frappe.log(f"Dropped table: {table_name}")

    # Reload the Doctype to recreate the table
    frappe.reload_doc("water_tax", "doctype", "water_missing_connection_creation",force=True)
    frappe.log("Reloaded Doctype: Water Missing Connection Creation")