# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.utils.common_utils import water_error_log
from water_tax.utils.water_tax_calculation import get_tax_amount_v2
from water_tax.api.tax_calculation import settle_water_demand
from frappe.utils import flt, nowdate
import re
from enp_integration.sms import send_sms
from erpnext.accounts.utils import get_fiscal_year
from frappe.utils import getdate, today, add_days, formatdate
from datetime import timedelta

class WaterTaxSMSUtility(Document):
	@frappe.whitelist()
	def manauly_send_sms(self):
		try:
			self.send_sms_for_pending_taxes()
			return True

		except Exception as e:
			water_error_log("manauly_send_sms", frappe.get_traceback())
			return False


	def send_sms_for_pending_taxes(self):
		"""
		get water total amount and send sms to valid mobile no
		and sends SMS notifications in batches of 2000.
		"""
		try:
			if not self.sms_content or not self.ulb:
				return

			water_ids =frappe.db.sql("""
				SELECT w.name, a.mobile_number, w.ulb
				FROM tabWater as w
				JOIN `tabWater Applicant Details` as a
				ON w.name = a.parent
				WHERE w.ulb=%s
				AND w.disconnect != 1
				AND a.mobile_number IS NOT NULL 
				AND a.mobile_number != '';
			""", (self.ulb,), as_dict=True)

			batch_size = 2000
			for i in range(0, len(water_ids), batch_size):
				batch = water_ids[i:i + batch_size]
				frappe.enqueue(
					self.process_water_tax_sms_batch,
					water_batch=batch,
					queue="long",
					timeout=6000
				)

		except Exception:
			water_error_log("Error in send_sms_for_pending_taxes", frappe.get_traceback())


	def process_water_tax_sms_batch(self, water_batch):
		"""
		Processes a batch of properties and sends SMS notifications.
		"""
		try:
			billing_due_date = frappe.db.get_value("Water ULB Mapping", self.ulb, "billing_due_date")
			due_date = (
				formatdate(add_days(getdate().replace(day=1) - timedelta(days=1), int(billing_due_date)), "dd-MM-yyyy")
				if billing_due_date else "N/A"
			)
			CURRENT_YEAR = get_fiscal_year(nowdate())
			water_id_with_wrong_mobile = 0
			for record in water_batch:
				owner_mobile = get_first_valid_mobile_number(record.mobile_number)
				if not owner_mobile:
					water_id_with_wrong_mobile += 1
					continue # no need to do anything

				settle_water_demand(record.name)
				tax_amounts = get_tax_amount_v2(record.name, self.ulb)
				tot_current_amt = 0
				tot_arear_amt = 0
				for row in tax_amounts.get("current_fees_data"):
					tot_current_amt += flt(row.get("total_amount"), 2)
				for row in tax_amounts.get("arrears_fees_data"):
					tot_arear_amt += flt(row.get("total_amount"), 2)
				tot_dues = tot_current_amt + tot_arear_amt
				
				if tot_dues > 0:
					month = int(getdate(today()).month) - 1
					year = int(getdate(today()).year)
					month = get_month_name_in_hindi()[str(month)]
					fiscal_year = CURRENT_YEAR[0]
					message = self.sms_content.format(
						water_id=record.name,
						total_dues=tot_dues,
						total_current_amt=tot_current_amt,
						total_arrear_amt=tot_arear_amt,
						fiscal_year=fiscal_year,
						year = year,
						month=month,
						due_date=due_date,
						bill_no=f"WB-{month}/{fiscal_year}/{record.name}"
					)
			
					send_sms(owner_mobile, message, self.sms_template_id, "Water", record.name, "Payment Dues", self.ulb)		
			if water_id_with_wrong_mobile > 0:
				water_error_log(
					"process_water_tax_sms_batch", f"total water id with Wrong Mobile: {water_id_with_wrong_mobile}",
					reference_name=self.name
				)

		except Exception:
			water_error_log("process_water_tax_sms_batch", frappe.get_traceback())


def get_first_valid_mobile_number(input_string):
	if not input_string:
		return None
	match = re.search(r"^(?!(\d)\1{9})[6-9]\d{9}$", input_string)
	return match.group(0) if match else None

def get_month_name_in_hindi():
	return {
		"1": "जनवरी",
		"2": "फ़रवरी",
		"3": "मार्च",
		"4": "अप्रैल",
		"5": "मई",
		"6": "जून",
		"7": "जुलाई",
		"8": "अगस्त",
		"9": "सितंबर",
		"10": "अक्टूबर",
		"11": "नवंबर",
		"12": "दिसंबर"
	}

