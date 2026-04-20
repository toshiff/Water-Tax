# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.utils.common_utils import water_error_log


class WaterTaxBulkSMSUtility(Document):
	@frappe.whitelist()
	def manauly_send_bulk_ulb_sms(self):
		try:
			for ulb in self.get("ulb_list"):
				print(f"Sending SMS for ULB: {ulb.get('ulb_city_code')}")
				sms_utility = frappe.new_doc("Water Tax SMS Utility")
				sms_utility.sms_template_name = self.get("sms_template_name")
				sms_utility.sms_template_id = self.get("sms_template_id")
				sms_utility.sms_content = self.get("sms_content")
				sms_utility.ulb = ulb.get("ulb_city_code")
				sms_utility.flags.ignore_permissions = True
				sms_utility.insert()
				sms_utility.manauly_send_sms()

			return True

		except Exception as e:
			water_error_log("manauly_send_bulk_ulb_sms", frappe.get_traceback())
			return False
