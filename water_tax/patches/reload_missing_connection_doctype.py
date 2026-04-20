import frappe

def execute():
    frappe.reload_doc("water_tax", "doctype", "water_missing_connection_creation")