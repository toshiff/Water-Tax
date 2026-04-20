# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.api.water_connection import get_connections
from frappe import _
from water_tax.utils.meter_reading_utils import get_last_meter_reading_or_initial_reading, create_meter_log_for_water
from frappe.utils import cint, nowdate

class ChangeinMeterReading(Document):
	def validate(self):
		last_meter_reading = get_last_meter_reading_or_initial_reading(self.ulb, self.water_connection_id)

		if self.updated_meter_reading <= 0:
			frappe.throw(_("Updated Meter Reading can not be zero"))

		if last_meter_reading:
			if self.updated_meter_reading < last_meter_reading:
				frappe.throw(_("Updated Meter Reading cannot be less than Last Meter Reading: " + str(last_meter_reading)))

	def after_insert(self):
		create_meter_log_for_water(self, is_update=True)

		frappe.msgprint(_("Meter Reading Updated Sucessfully"))
			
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
	
