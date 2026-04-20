import frappe
from frappe.utils import cint, nowdate, flt
from erpnext.accounts.utils import get_fiscal_year
from frappe import _
from water_tax.api.water_connection import get_connections2
import openpyxl, json
from io import BytesIO
import pandas as pd
from frappe.utils.file_manager import get_file
from water_tax.utils.common_utils import water_error_log

def get_last_meter_reading_or_initial_reading(ulb, water, month=None, fiscal_year=None, get_actual_reading=False):

	filters = {
			"ulb": ulb,
			"water_connection_id": water,
			"reversed": 0
	}
	if month:
		filters["month"] = str(month)

	if fiscal_year:
		filters["bill_year"] = fiscal_year

	last_meter_reading_details = frappe.get_all('Meter Reading Log',
		filters=filters,
		fields = ["current_reading", "month", "bill_year", "actual_reading"],
		limit=1, order_by="creation desc")
	
	if len(last_meter_reading_details):
		if get_actual_reading:
			actual_reading = last_meter_reading_details[0].actual_reading
			return actual_reading if actual_reading else 0.00

		last_meter_reading = last_meter_reading_details[0].current_reading
		return last_meter_reading
	else:
		if get_actual_reading:
			return 0.0

		meter_initial_reading = frappe.db.get_value("Water", {
		"name": water
		}, "meter_reading")

		return flt(meter_initial_reading)
	
def create_meter_log_for_water(doc, is_update=False, raise_exec=True):
	today = frappe.utils.get_datetime()

	meter_reading_log = frappe.db.get_value("Meter Reading Log",
		{
			"ulb":doc.ulb, "water_connection_id":doc.water_connection_id,
			"month":doc.month if doc.get("month", False) else str(today.month),
			"bill_year": doc.bill_year if doc.get("bill_year", False) else get_fiscal_year(nowdate(), as_dict=True).name,
			"reversed": 0
		},
	"name")

	if meter_reading_log:
		if not is_update:
			msg = _("Meter Reading already exists for this month")
			if raise_exec:
				frappe.throw(msg)
			else:
				return {
					"status": "Failed",
					"message": msg 
				}

	current_reading = doc.updated_meter_reading if doc.doctype == "Change in Meter Reading" else doc.current_reading
	last_reading = get_last_meter_reading_or_initial_reading(doc.ulb, doc.water_connection_id) if doc.doctype == "Change in Meter Reading" else doc.last_reading

	if flt(current_reading) - flt(last_reading) > 0:
		try: 
			mrl = frappe.new_doc("Meter Reading Log")

			# water Ddetails so we can fetch in single call
			mrl.ulb = doc.ulb
			mrl.water_connection_id = doc.water_connection_id
			mrl.meter_number = doc.meter_number
			mrl.ward = doc.ward
			mrl.consumer_name = doc.consumer_name
			mrl.zone = doc.zone
			mrl.colony = doc.colony
			mrl.mobile_number = doc.mobile_number
			mrl.connection_size = doc.connection_size
			mrl.connection_type = doc.connection_type
			mrl.usage_type = doc.usage_type
			mrl.usage_sub_type = doc.usage_sub_type
			mrl.old_water_id = doc.old_water_id

			#billing Details
			mrl.bill_year = doc.bill_year if doc.get("bill_year", False) else get_fiscal_year(nowdate(), as_dict=True).name
			mrl.month = doc.month if doc.get("month", False) else str(today.month)
			mrl.last_reading = last_reading
			mrl.current_reading = current_reading
			mrl.actual_reading = current_reading - last_reading
			mrl.remarks = doc.remarks
			mrl.reference_document_type = doc.doctype
			mrl.reference_document = doc.name

			mrl.save(ignore_permissions=True)
		except Exception as e:
			water_error_log("update_mass_meter_reading", frappe.get_traceback(),
					doc.name, doc.ulb)
		return {
			"status": "Completed",
			"message": _("Meter Log Completed Sucessfully")
		}
	else:
		water_error_log("create_meter_log_for_water", "Current Reading is less than last reading",
			doc.water_connection_id, doc.ulb, doc.name)

@frappe.whitelist()
def get_meter_reading_logs(page=1, page_size=20, old_id=None, **filters):
	if page and page_size:
		page = int(page)
		page_size = int(page_size)

	start=None
	if page and page_size:
		start = (page - 1) * page_size

	if isinstance(filters, str):
		filters = frappe.parse_json(filters)

	water_fields = ["ulb", "meter_number", "water_id", "old_id", "bill_year", "month"]
	
	billing_log_filters = {field: value for field, value in filters.items() if field in water_fields and value}

	# Define your custom SQL query with DISTINCT to fetch unique records
	sql_query = """
		SELECT DISTINCT
			water_connection_id, ulb, ward, mobile_number, connection_size, water_connection_id,
			zone, usage_type, old_water_id, colony, usage_sub_type,
			meter_number, consumer_name, connection_type
		FROM
			`tabMeter Reading Log`
		WHERE
			{filters}
		LIMIT {start}, {page_size}
	""".format(
		filters=" AND ".join([f"{key} = %s" for key in billing_log_filters.keys()]),
		start=start,
		page_size=page_size
	)

	count_query = """
        SELECT COUNT(DISTINCT water_connection_id)
        FROM `tabMeter Reading Log`
        WHERE {filters}
    """.format(
        filters=" AND ".join([f"{key} = %s" for key in billing_log_filters.keys()])
    )

	return {
		"results": frappe.db.sql(sql_query, tuple(billing_log_filters.values()), as_dict=True),
		"count": frappe.db.sql(count_query, tuple(billing_log_filters.values()))[0][0]
		}

def get_all_recent_reading_for_all_meter_connection(**filters):

	additional_filters = {"meter_number": ["not in", ["", "null"]], "billing_type": "Metered"}
	
	if isinstance(filters, str):
		filters = frappe.parse_json(filters)

	metered_connections = get_connections2(page=None, page_size=None, additional_filters=additional_filters, **filters)

	for connection in metered_connections["results"]:
		last_reading = get_last_meter_reading_or_initial_reading(connection.ulb, connection.name)
		connection["last_reading"] = last_reading
	
	return metered_connections["results"]

@frappe.whitelist()
def get_template_for_mass_update(**filters):
	connections = get_all_recent_reading_for_all_meter_connection(**filters)

	workbook = openpyxl.Workbook()
	worksheet = workbook.active
	worksheet.title = "Metered-update.xlsx"

	headers = ["Water connection Id", "Meter Number", "Last Reading", "Current Reading"]
	worksheet.append(headers)

	for conn in connections:
		worksheet.append([conn.name, conn.meter_number, conn.last_reading, 0])

	excel_file = BytesIO()
	workbook.save(excel_file)
	excel_file.seek(0)

	frappe.local.response.filename = "Metered-update.xlsx"
	frappe.local.response.filecontent = excel_file.getvalue()
	frappe.local.response.type = "download"

	frappe.local.response._headers = [
		('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
		('Content-Disposition', 'attachment; filename="Metered-update.xlsx"')
	]
	return frappe.local.response

@frappe.whitelist()
def update_mass_meter_reading(excel_file_link, ulb, month,	bill_year):

	file = get_file(excel_file_link)
	file_like = BytesIO(file[1])

	df = pd.read_excel(file_like)
	dict_data = df.to_dict(orient='records')
	water_ids = df['Water connection Id'].dropna().tolist()

	excel_mapped_data = {}

	for data in dict_data:
		water = str(data["Water connection Id"])
		excel_mapped_data[water] = data

	additional_filters = {"name": ["in", water_ids]}
	connections = get_connections2(page=None, page_size=None, additional_filters=additional_filters, **{})

	batch_size=500
	for i in range(0, len(connections["results"]), batch_size):
		batch = connections["results"][i:i + batch_size]
		frappe.enqueue(_update_mass_meter_reading,
			water_batch = batch, ulb=ulb, bill_year=bill_year, month=month,
			excel_mapped_data=excel_mapped_data, timeout=10000, queue='long')

def _update_mass_meter_reading(water_batch, ulb, bill_year, month, excel_mapped_data):
	failed_water_id = []
	processed_water_id =[]
	mass_update_log = get_mass_meter_update_log_doc(ulb, month, bill_year)
	for conn in water_batch:
		try:
			mrl = frappe._dict()
			mrl.ulb = ulb
			mrl.water_connection_id = conn.name
			mrl.meter_number = conn.meter_number
			mrl.ward = conn.ward
			mrl.consumer_name = conn.applicant_name_english
			mrl.zone = conn.zone
			mrl.colony = conn.colony
			mrl.mobile_number = conn.mobile_number
			mrl.connection_size = conn.connection_size
			mrl.connection_type = conn.connection_type
			mrl.usage_type = conn.water_usage_type
			mrl.usage_sub_type = conn.water_usage_sub_type
			mrl.old_water_id = conn.old_water_id

			#billing Details
			mrl.bill_year = bill_year
			mrl.month = month

			last_reading = float(excel_mapped_data[conn.name]["Last Reading"])
			current_reading = float(excel_mapped_data[conn.name]["Current Reading"])
			actual_reading = current_reading - last_reading

			mrl.last_reading = last_reading
			mrl.current_reading = current_reading
			mrl.actual_reading = actual_reading
			mrl.reference_document_type = mass_update_log.doctype
			mrl.reference_document = mass_update_log.name
			mrl.remarks = "From Mass Meter Reading Update"

			create_meter_log_for_water(mrl, raise_exec=False)
			processed_water_id.append(conn.name)
		except Exception as e:
			water_error_log("update_mass_meter_reading", frappe.get_traceback(),
					conn.name, ulb, mass_update_log.name)
			failed_water_id.append(conn.name)
	
	mass_update_log.reload()	
	mass_update_log.processed_water_id = json.dumps(processed_water_id)	
	mass_update_log.failed_water_id = json.dumps(failed_water_id)
	mass_update_log.status = "Completed"
	mass_update_log.save(ignore_permissions = True)

def get_mass_meter_update_log_doc(ulb, month, bill_year):
	mass_update_log = frappe.new_doc("Mass Meter Update Log")
	mass_update_log.ulb = ulb
	mass_update_log.month = month
	mass_update_log.bill_year = bill_year
	mass_update_log.status = "Pending"

	mass_update_log.insert(ignore_permissions=True)

	return mass_update_log