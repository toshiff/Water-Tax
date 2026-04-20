# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe import _
from water_tax.utils.common_utils import (
	water_error_log,
	get_demand_table_name
)
from water_tax.utils.security_deposit_utils import update_security_return_data, check_security_log

class WaterReturnSecurityDeposit(Document):
	def validate(self):
		if self.return_security_deposit < self.security_deposit:
			frappe.throw(_("You can not return amount more than Security Deposit."))

		if not (self.application_number and self.water_id):
			frappe.throw(_("Application Number or Water Connection ID is required to continue."))

	def before_insert(self):
		if self.return_security_deposit == 0:
			frappe.throw(_("Return Security Deposit can not be zero"))
		# if is_finance_enabled():
		# 	self.reverse_security_journal_entry()

	def after_insert(self):
		water_demand_table_name = get_demand_table_name(self.ulb)
		self.settle_return_security_deposit()
			
	def settle_return_security_deposit(self):
		try:
			update_security_return_data(self.name, self.paid_by_status,
				self.return_security_deposit, self.application_number, self.water_id)
		except Exception as e:
			water_error_log("settle_return_security_deposit", frappe.get_traceback(),
				self.application_number, self.ulb, self.name)


	@frappe.whitelist()
	def get_consumer_name_and_address(self):
		sdl = check_security_log(connection_id=self.application_number, water_id=self.water_id, return_doc=True)
		self.set("consumer_name", sdl.consumer_name)
		self.set_onload("samagra_id", sdl.samagra_id)
		self.set_onload("mobile_number", sdl.mobile_number)
		self.set("address", sdl.address, None)
		self.set("ulb", sdl.ulb, None)
		self.set("old_water_id", sdl.old_water_id, None)
		self.set("ward", sdl.ward, None)
		self.set("zone", sdl.zone, None)
		self.set("colony", sdl.colony, None)
		self.set("water_usage_type", sdl.usage_type)
		self.set("water_usage_sub_type", sdl.usage_sub_type)
		self.set("connection_size", sdl.connection_size)
		self.set("connection_type", sdl.connection_type)
		self.set("security_deposit", sdl.deposit_amount)
		self.set_onload("property", sdl.get("property", None))
		self.set_onload("rental", sdl.get("rental", None))

		colony_name = frappe.db.get_value("Colony", sdl.colony, "colony")
		ward_name = frappe.db.get_value("Ward", sdl.ward, "ward_name")
		zone_name = frappe.db.get_value("Zone", sdl.zone, "zone_name")

		colony_name = colony_name if colony_name else sdl.colony
		ward_name =  self.set("ward_name",ward_name) if ward_name else self.set("ward_name", sdl.ward)
		zone_name = self.set("zone_name", zone_name) if zone_name else self.set("zone_name", sdl.zone)
		colony_name = self.set("colony_name", colony_name) if colony_name else self.set("colony_name", sdl.zone)
				  
