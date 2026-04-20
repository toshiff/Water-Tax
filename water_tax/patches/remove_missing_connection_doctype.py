import frappe

def execute():
    frappe.db.sql("""drop table `tabWater Missing Connection Creation`""")