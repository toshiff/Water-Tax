# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import nowdate
from water_tax.api.water_connection import get_connections
from water_tax.utils.meter_reading_utils import get_last_meter_reading_or_initial_reading
from erpnext.accounts.utils import get_fiscal_year


class MeterReadingReverse(Document):
	def after_insert(self):
		today = frappe.utils.get_datetime()
		monthly_logs = frappe.get_all("Meter Reading Log",
			{
				"ulb": self.ulb,
				"water_connection_id": self.water_connection_id,
				"month": str(today.month),
				"bill_year": get_fiscal_year(nowdate(), as_dict=True).name,
				"reversed": 0
			})
		
		if not len(monthly_logs):
			frappe.throw(_("No logs Found to reverse"))
		
		monthly_logs = [log.name for log in monthly_logs]

		formatted_values = "', '".join(monthly_logs)

		sql_condition = f"('{formatted_values}')"
		
		query =f"UPDATE `tabMeter Reading Log` SET reversed = 1 WHERE name IN {sql_condition}"
		
		frappe.db.sql(query)

		frappe.msgprint(_("Meter Reading Reversed Sucessfully"))
			
	@frappe.whitelist()
	def get_water_details(self):
		# Get water connection details
		water_detail = get_connections(water_connection=self.water_connection_id)
		if not water_detail:
			return

		water = water_detail[0]
		
		# Construct the address
		address = [water.house_no_english] if water.house_no_english else []
		colony_name = frappe.db.get_value("Colony", water.colony, "colony") if water.colony else None
		if colony_name:
			address.append(colony_name)
			self.set("colony_name", colony_name)
		self.set("address", ", ".join(address) if address else "")
		self.set("ulb", water.ulb)
		self.set("old_water_id", water.old_water_id)
		self.set("zone", water.zone)
		self.set("ward", water.ward)
		self.set("colony", water.colony_name)
		self.set("connection_type", water.connection_type)
		self.set("usage_type", water.water_usage_type)
		self.set("usage_sub_type", water.water_usage_sub_type)
		self.set("connection_size", water.connection_size)
		self.set("meter_number", water.meter_number)

		if water.get("details_of_applicant"):
			water_owner = water.details_of_applicant[0]
			self.set("consumer_name", water_owner.applicant_name_english)
			self.set("mobile_number", water_owner.mobile_number)

		last_reading = get_last_meter_reading_or_initial_reading(self.ulb, self.water_connection_id)

		self.set("meter_reading", last_reading)

