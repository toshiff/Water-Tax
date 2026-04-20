import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from datetime import datetime
from collections import defaultdict
import openpyxl
from io import BytesIO
from frappe.utils import cstr, cint
from frappe.utils.file_manager import save_file
from water_tax.utils.common_utils import water_error_log 
from frappe.utils import now_datetime, random_string
import sys
import os
from frappe.utils.file_manager import get_files_path
import zipfile
import shutil

@frappe.whitelist()
def get_consumerlist_data(page=1, page_size=20, for_pdf=False, for_excel=False, **filters):
	page = int(page)
	page_size = int(page_size)
	if for_pdf or for_excel:
		start = 0
		limit_page_length = None
	else:
		start = (page - 1) * page_size
		limit_page_length = page_size
	filter_conditions = get_condition_filter(**filters)
	parent_records = get_parents_record(filter_conditions,start,limit_page_length)
	if for_pdf:
		return generate_pdf(parent_records) 
	if for_excel:
		return generate_excel(parent_records)
	
	return {"results": parent_records}


@frappe.whitelist()
def get_consumer_count(**filters):
	filter_conditions = get_condition_filter(**filters)
	total_count = frappe.db.count("Water", filters=filter_conditions)
	if total_count>10:
		pdf_excel='Excel'
		if cint(filters.get("for_pdf", 0)) == 1:
			pdf_excel = 'PDF'
		elif cint(filters.get("for_excel", 0)) == 1:
			pdf_excel = 'Excel'
		frappe.enqueue(
			method=generate_saved_file,
			queue='long',
			timeout=30000,
			filters=filter_conditions,
			pdf_excel=pdf_excel
		 
		)
	return total_count

def get_condition_filter(**filters):
	# Build filter conditions
	filter_conditions = {"disconnect":0,"reconnect":0}
	if filters.get("zone"):
		filter_conditions["zone"] = filters["zone"]
	if filters.get("ward"):
		filter_conditions["ward"] = filters["ward"]
	if filters.get("ulb"):
		filter_conditions["ulb"] = filters["ulb"]
	if filters.get("billing_type"):
		filter_conditions["billing_type"] = filters["billing_type"]
	return filter_conditions

def get_parents_record(filter_conditions,start,limit_page_length):
	# Fetch parent records
	parent_records = frappe.get_list(
		"Water",
		filters=filter_conditions,
		fields=[
			"name", "ulb", "cityulb_name", "ward", "zone", "colony", "colony_name", "property", "connection_type",
			"water_usage_type", "water_usage_sub_type", "connection_size",
			"locality_english", "colony_name", "old_water_id", "billing_type", "house_no_english"
		],
		order_by="creation desc",
		limit_start=start,
		limit_page_length=limit_page_length,
	)

	if not parent_records:
		return {"results": []}

	parent_names = [doc["name"] for doc in parent_records]

	# Fetch related data in bulk
	child_records = frappe.get_all(
		"Water Applicant Details",
		filters={"parent": ["in", parent_names]},
		fields=["parent", "mobile_number", "applicant_name_english"],
	)

	# Map child info by parent
	child_data = {
		rec["parent"]: {
			"mobile_number": rec["mobile_number"],
			"applicant_name_english": rec["applicant_name_english"],
		}
		for rec in child_records
	}

	# Enrich parent records
	ulb_map = {ulb["name"]: ulb["ulb_name"] for ulb in frappe.get_list("ULB", fields=["name", "ulb_name"])}
	colony_map = {colony["name"]: colony["colony"] for colony in frappe.get_list("Colony", fields=["name", "colony"])}

	for parent in parent_records:
		child_info = child_data.get(parent["name"], {})
		parent["mobile_number"] = child_info.get("mobile_number")
		parent["applicant_name_english"] = child_info.get("applicant_name_english")
		parent["ulb_name"] = parent.get("cityulb_name") or ulb_map.get(parent["ulb"])
		parent["colony"] = parent.get("colony_name") or colony_map.get(parent["colony"])
		house_no = parent.get("house_no_english") or ""
		loc = parent.get("locality_english") or ""
		parent["locality_english"] = f"H.No. {house_no}-{loc}" if house_no or loc else ""

	return parent_records

def generate_pdf(results,que_download=False):
	if not hasattr(frappe.local, "site") and frappe.flags.in_worker:
		frappe.init(site=frappe.get_site_name(frappe.local.site_path))
		frappe.connect()

	html_content = frappe.render_template(
		"water_tax/templates/print_formats/water_consumerlist_mis.html",
		{"transactions": results},
	)
	pdf = get_pdf(html_content, {"orientation": "Landscape"})
	if que_download:
		return pdf
	frappe.local.response.filename = f"Water_ConsumerMIS.pdf"
	frappe.local.response.filecontent = pdf
	frappe.local.response.type = "download"

	return frappe.local.response


def generate_excel(results,que_download=False):
	workbook = openpyxl.Workbook()
	worksheet = workbook.active
	worksheet.title = "Water Consumer List MIS"


	headers = ["ULB Code", "ULB Name", "Water ID","Old Water Id" ,"Consumer Name","Ward", "Zone", "Colony", "Address", 
	"Mobile Number", "Property ID", "Connection Type", "Connection Usage Type", 
	"Connection Usage Sub Type","Billing Type","Connection Size"]
	worksheet.append(headers)
	
	for result in results:
		worksheet.append([
			result.get("ulb"),
			result.get("ulb_name"),
			result.get("name"),
			result.get("old_water_id"),
			result.get("applicant_name_english"),
			result.get("ward"),
			result.get("zone"),
			result.get("colony"),
			result.get("locality_english"),
			result.get("mobile_number"),
			result.get("property"),
			result.get("connection_type"),
			result.get("water_usage_type"),
			result.get("water_usage_sub_type"),
			result.get("billing_type"),
			result.get("connection_size"),
		])
			   
	excel_file = BytesIO()
	workbook.save(excel_file)
	excel_file.seek(0)

	if que_download:
		return excel_file.getvalue()
	
	frappe.local.response.filename = "Water_ConsumerMIS.xlsx"
	frappe.local.response.filecontent = excel_file.getvalue()
	frappe.local.response.type = "download"

	return frappe.local.response


def split_chunks(data, chunk_size):
	for i in range(0, len(data), chunk_size):
		yield data[i:i + chunk_size]

def generate_saved_file(filters,pdf_excel):

	doc = get_consumer_list_download_doc(filters,pdf_excel)
	try:
		consumer_list=get_parents_record(filters, start=0, limit_page_length=None)

		if not consumer_list:
			doc.status = "Failed"
			doc.error = "No records found"
			doc.save(ignore_permissions=True)
			frappe.db.commit()
			return

		total_records = len(consumer_list)
		timestamp = now_datetime().strftime("%Y%m%d%H%M%S")
		unique_id = random_string(6)

		if pdf_excel == "PDF" and total_records > 50000:
			# Create temp folder for PDF parts
			temp_folder = get_files_path(f"temp_{doc.name}", is_private=True)
			os.makedirs(temp_folder, exist_ok=True)

			chunk_size = 25000
			chunks = list(split_chunks(consumer_list, chunk_size))
			pdf_files = []

			for i, chunk in enumerate(chunks, start=1):
				file_data, extension = get_excel_pdf_file(chunk, pdf_excel)
				file_name = f"Water_Consumer_List_Part{i}_{timestamp}--{unique_id}.{extension}"
				file_path = os.path.join(temp_folder, file_name)

				# Write each PDF to temp folder
				with open(file_path, "wb") as f:
					f.write(file_data)

				pdf_files.append(file_path)

			# Create zip file
			zip_file_name = f"Water_Consumer_List_{timestamp}--{unique_id}.zip"
			zip_file_path = os.path.join(temp_folder, zip_file_name)

			with zipfile.ZipFile(zip_file_path, 'w') as zipf:
				for file in pdf_files:
					zipf.write(file, os.path.basename(file))

			# Read zip content and attach
			with open(zip_file_path, "rb") as f:
				zip_content = f.read()

			save_file_to_doc(doc, zip_file_name, zip_content)

			# Clean up the temp folder
			shutil.rmtree(temp_folder)

		else:
			file_data, extension = get_excel_pdf_file(consumer_list, pdf_excel)
			file_name = f"Water_Consumer_List_{timestamp}--{unique_id}.{extension}"
			save_file_to_doc(doc, file_name, file_data)

		frappe.db.commit()

	except Exception as e:
		trace = frappe.get_traceback()
		try:
			file_size_bytes = sys.getsizeof(file_data)
			file_size_mb = file_size_bytes / (1024 * 1024)
			trace += f"\n\nGenerated file size: {file_size_mb:.2f} MB"
		except Exception:
			pass

		water_error_log("consumer_list_generate_pdf", trace, "", filters.get("ulb"))
		doc.reload()
		doc.status = "Failed"
		doc.error = trace
		doc.save(ignore_permissions=True)
		frappe.db.commit()

def get_excel_pdf_file(data,pdf_excel):
	if pdf_excel == "PDF":
		return generate_pdf(data,que_download=True),"pdf"
	else:
		return generate_excel(data,que_download=True),"xlsx"

def get_consumer_list_download_doc(filters,pdf_excel):
	ulb=filters.get("ulb")
	new_list = frappe.new_doc("Water Downlaod Report Log")
	new_list.ulb_code = ulb
	new_list.file_type = pdf_excel
	new_list.document_refrence_type='Water Consumer List MIS'
	new_list.status='Pending'
	new_list.owners = frappe.session.user 
	new_list.insert(ignore_permissions=True)
	frappe.db.commit()
	return new_list

def save_file_to_doc(doc, filename, file_content, is_private=1):
	file_doc = save_file(
		fname=filename,
		content=file_content,
		dt=doc.doctype,
		dn=doc.name,
		is_private=is_private
	)

	doc.reload()
	doc.status = "Completed"
	doc.attach_file = file_doc.file_url
	doc.save(ignore_permissions=True)

	frappe.db.commit()
	return file_doc.file_url  

@frappe.whitelist()
def get_downloaded_report_file(page=1, page_size=20, **filters):
		page = int(page)
		page_size = int(page_size)
		
		filter_conditions={}
		if filters.get("ulb"):	
			filter_conditions['ulb_code']=filters.get('ulb')
				
		start = (page - 1) * page_size
		limit_page_length = 500

		total_results = frappe.get_list("Water Downlaod Report Log",
			filters=filter_conditions,
			fields=["creation as generated_date","time(creation) as generated_time","ulb_code","ulb_name","status","file_type","attach_file","owner"],
			order_by="creation desc",
			limit_page_length=limit_page_length)

		results = total_results[start:start + page_size]
		
		return {
			"results": results,
			"total_results": len(total_results),
		}