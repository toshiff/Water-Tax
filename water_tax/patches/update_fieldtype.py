import frappe


def execute():
    frappe.db.sql(
        "UPDATE `tabWater Reconnection` SET `rate` = 0.0 WHERE `rate` IS NULL;"
    )
