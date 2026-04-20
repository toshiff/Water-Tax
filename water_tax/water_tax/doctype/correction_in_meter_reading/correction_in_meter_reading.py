# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt
import frappe
from frappe.model.document import Document


class CorrectioninMeterReading(Document):
    def validate(self):
        msg = f"Meter {self.meter_number_cust} Reading has been Successfully updated"
        frappe.msgprint(msg)

    @frappe.whitelist()
    def get_connections(self, **kwargs):
        result = []
        if kwargs:
            filters = frappe.parse_json(kwargs)
            connections = frappe.get_all(
                "Water Connection", filters=filters, fields=["name"]
            )
            if not connections:
                frappe.throw("No connections found for the given search criteria.")

            for document in connections:
                water_connection = frappe.get_doc("Water Connection", document.name)
                result.append(water_connection)
        return result

    @frappe.whitelist()
    def get_meter_reading(self, meter_number):
        connection = frappe.get_doc("Water Connection", meter_number)
        current_reading = frappe.db.get_value(
            "Water Meter Reading Update",
            {"meter_number_cust": connection.name},
            "current_reading",
        )
        return {"meter_reading": current_reading}
