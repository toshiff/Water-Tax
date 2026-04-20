# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import add_days, get_first_day, today, getdate, cint, nowdate



class WaterPenaltyLog(Document):
	def set_fiscal_year(self):
		if self.posting_date:
			fs = get_fiscal_year_from_date(self.posting_date)
			mn = frappe.utils.getdate((self.posting_date)).month
		if fs:
			self.fiscal_year = fs
			self.month_from_date = mn
			self.save()
		
   
   
def get_fiscal_year_from_date(input_date):
	fiscal_years = frappe.get_all('Fiscal Year', filters={
		'year_start_date': ['<=', input_date],
		'year_end_date': ['>=', input_date]
	})
	if fiscal_years:
		return fiscal_years[0].name 
