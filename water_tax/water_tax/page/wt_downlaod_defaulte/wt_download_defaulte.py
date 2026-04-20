import frappe
from frappe import _
import openpyxl
from io import BytesIO
from frappe.utils import today

@frappe.whitelist()
def get_defaulter_details(page=1, page_size=20, **filters):
		page = int(page)
		page_size = int(page_size)
		
		filter_conditions={}
		if filters.get("ulb_city_code"):	
			filter_conditions['ulb']=filters.get('ulb_city_code')
				
		start = (page - 1) * page_size
		limit_page_length = 500

		total_results = frappe.get_list("Defaulter List Download",
			filters=filter_conditions,
			fields=["creation as generated_date","time(creation) as generated_time","ulb as ulb_city_code ","ulb","name_ulb",
				"ward","zone","total_records","status","pdf_generate as excel_attachment"],
			order_by="creation desc",
			limit_page_length=limit_page_length)

		results = total_results[start:start + page_size]
		
		return {
			"results": results,
			"total_results": len(total_results),
		}