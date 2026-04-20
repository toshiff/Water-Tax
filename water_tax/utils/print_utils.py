import frappe
from frappe.utils.file_manager import save_file_on_filesystem
from frappe.utils.pdf import get_pdf
import zipfile, io, json
from frappe import _
from frappe import cint
from frappe.utils import now_datetime, random_string
from water_tax.utils.common_utils import get_ward_names_map, get_zone_names_map
from water_tax.constants.signature import SIGNATURE_MAP
from io import BytesIO 
from frappe.utils.xlsxutils import make_xlsx
import base64
import fitz
from math import ceil


@frappe.whitelist()
def get_all_print_zip_as_pdf(filters, print_format, lang,for_download):
    frappe.enqueue(
        method=enqueue_get_all_print_zip_as_pdf,
        queue="long",
        timeout=30000,
        filters=filters,
        print_format=print_format,
        lang=lang,
        for_download=for_download
    )
    # enqueue_get_all_print_zip_as_pdf(filters, print_format, lang, for_download)


def enqueue_get_all_print_zip_as_pdf(filters, print_format, lang,for_download):
    set_timeout_parameter()
    from water_tax.utils import get_data_bill_print_v2

    if isinstance(filters, str):
        filters = json.loads(filters)

    ulb = filters.get("ulb")
    year = filters.get("assessment_year")
    month = filters.get("month")
    ward = filters.get("ward")
    zone = filters.get("zone")
    colony = filters.get("colony")
    mobile_number = filters.get("mobile_number")
    water_connection = filters.get("water_connection")
    billing_type = filters.get("billing_type")
    from_amount = cint(filters.get("from_amount"))
    to_amount = cint(filters.get("to_amount"))

    if lang:
        frappe.local.lang = lang
    print_path = get_print_path(print_format)

    bill_data_details = get_data_bill_print_v2(
        page=None,
        page_size=None,
        ulb=ulb,
        assessment_year=year,
        month=month,
        ward=ward,
        zone=zone,
        colony=colony,
        mobile_number=mobile_number,
        water_connection=water_connection,
        billing_type=billing_type,
        from_amount=from_amount,
        to_amount=to_amount,
    )
    bill_print_log_name = get_bill_print_log_doc(
        ulb, total_records=len(bill_data_details), 
        ward=ward, zone=zone, billing_type=billing_type, year=year, month=month
    )
    _get_all_print_zip_as_pdf(bill_data_details, print_path, bill_print_log_name, lang, ulb,for_download)

def _get_all_print_zip_as_pdf(all_bill_data, print_path, bill_print_log_name, lang, ulb,for_download):
    from water_tax.utils.common_utils import water_error_log
    batch_size = 500  # Number of bills per PDF
    batch_count = 1  # Naming counter

    try:
        ulb_name = frappe.db.get_value("ULB", ulb, "ulb_name")
        if frappe.db.exists("Water ULB Representative Signature", {"ulb": ulb}):
            digi_signature = frappe.get_doc(
                "Water ULB Representative Signature", {"ulb": ulb}
            )
            SIGNATURE_MAP["signature_173"] = digi_signature.get("signature_173")
            SIGNATURE_MAP["signature_174"] = digi_signature.get("signature_174")
        if for_download =="excel":
            timestamp = now_datetime().strftime("%Y%m%d%H%M%S")
            unique_id = random_string(6)
            file_data=generate_excel(all_bill_data,ulb_name)
            excel_filename = f"Bill-Print-{timestamp}-{unique_id}.xlsx"
            create_bill_print_logs(bill_print_log_name, file_data, excel_filename,for_download)
        else:
            logo_base64 = get_logo_base64(frappe.get_site_path("public", "files", "logo.png"))
            for i in range(0, len(all_bill_data), batch_size):
                batch_data = all_bill_data[i : i + batch_size]
                frappe.enqueue(
                    method=process_bill_print_batch_wise,
                    queue="long",
                    timeout=30000,
                    batch_data=batch_data,
                    print_path=print_path,
                    ulb_name=ulb_name,
                    logo_base64=logo_base64,
                    ulb=ulb,
                    lang=lang,
                    bill_print_log_name=bill_print_log_name,
                    batch_count=batch_count
                )
                batch_count += 1

            # create_bill_print_logs(bill_print_log_name, zip_file_data, zip_filename)
            frappe.db.set_value("Water Bill Print Log", bill_print_log_name, "status", "Completed")
    except Exception as e:
        water_error_log("_get_all_print_zip_as_pdf", frappe.get_traceback(), None, ulb, ulb)
        # frappe.db.set_value("Water Bill Print Log", bill_print_log_name, "status", "Failed")
        # frappe.db.set_value("Water Bill Print Log", bill_print_log_name, "error", frappe.get_traceback())

def process_bill_print_batch_wise(batch_data, print_path, ulb_name, logo_base64, lang, ulb, bill_print_log_name, batch_count):
    set_timeout_parameter()
    page_no = 1
    merged_pdf = fitz.open()  # Start an empty PDF

    for index, data in enumerate(batch_data):
        html = frappe.render_template(
            print_path,
            {
                "doc": data,
                "ulb_name": ulb_name,
                "digital_signature": SIGNATURE_MAP,
                "logo_base64": logo_base64,
                "page_no": page_no,
            },
            lang,
        )

        # Generate individual PDF from HTML
        pdf_bytes = get_pdf(html)
        single_pdf = fitz.open("pdf", pdf_bytes)
        merged_pdf.insert_pdf(single_pdf)

        page_no += 1

    output_buffer = io.BytesIO()
    merged_pdf.save(output_buffer)
    merged_pdf.close()
    output_buffer.seek(0)

    filename = get_unique_file_name(f"Bills-Batch-{batch_count}", "pdf")
    pdf_bytes = output_buffer.getvalue()

    get_bill_print_batch_log(ulb, bill_print_log_name, filename, pdf_bytes, len(batch_data))

def get_bill_print_log_doc(ulb, total_records=0, ward=None, zone=None, billing_type=None, year=None, month=None):
    bill_print_log = frappe.new_doc("Water Bill Print Log")
    bill_print_log.ulb = ulb
    bill_print_log.user = frappe.session.user
    bill_print_log.total_records_processed = total_records
    
    # filters data
    bill_print_log.ward = ward if ward else None
    bill_print_log.zone = zone if zone else None
    bill_print_log.billing_type = billing_type if billing_type else None
    bill_print_log.year = year if year else None
    bill_print_log.month = month if month else None 

    bill_print_log.flags.ignore_links = True
    bill_print_log.flags.ignore_mandatory = True
    bill_print_log.insert()
    frappe.db.commit()

    return bill_print_log.name

def get_bill_print_batch_log(ulb, reference_doc, filename, pdf_bytes, total_records = 0):
    try: 
        file = save_file_on_filesystem(filename, pdf_bytes)
        bill_print_batch_log = frappe.new_doc("Bill Print log Batch Wise")
        bill_print_batch_log.ulb = ulb
        bill_print_batch_log.user = frappe.session.user
        bill_print_batch_log.total_records_processed = total_records
        bill_print_batch_log.reference_doc = reference_doc
        bill_print_batch_log.set("bill_prints", file.get("file_url"))
        bill_print_batch_log.status = "Completed"

        bill_print_batch_log.flags.ignore_links = True
        bill_print_batch_log.flags.ignore_mandatory = True
        bill_print_batch_log.insert()
    except Exception as e:
        bill_print_batch_log.status = "Failed"
        bill_print_batch_log.error = frappe.get_traceback()
        bill_print_batch_log.save()


def get_print_path(print_format):
    if print_format == "Water Bill Print Hindi 173":
        print_path = "water_tax/templates/print_formats/billprint_173_feature.html"
    elif print_format == "Water Bill Print Hindi 174":
        print_path = "water_tax/templates/print_formats/billprint_174_feature.html"
    return print_path

def create_bill_print_logs(bill_print_log_name, file, filename,file_type=None): 
    try:
        file = save_file_on_filesystem(filename, file)
        bill_print_log = frappe.get_doc("Water Bill Print Log", bill_print_log_name)
        if file_type =="excel":
            bill_print_log.file_type = "Excel"
        bill_print_log.set("bill_prints", file.get("file_url"))
        bill_print_log.status = "Completed"
        bill_print_log.save()
    except Exception as e:
        bill_print_log.status = "Failed"
        bill_print_log.error = frappe.get_traceback()
        bill_print_log.save()

@frappe.whitelist()
def get_bill_print_logs(filters):
    if isinstance(filters, str):
        filters = json.loads(filters)
    for key in ['page', 'page_size']:
        filters.pop(key, None)

    if filters.get("assessment_year"):
        filters["year"] = filters.pop("assessment_year")

    filters = {k: v for k, v in filters.items() if v} 
    # Remove keys with falsy values

    logs = frappe.get_all("Water Bill Print Log", filters=filters, limit=200, fields=["*"])
    zone_ids = []
    ward_ids = []
    for log in logs: 
        if not log.bill_prints:
            batches_status = frappe.get_all("Bill Print log Batch Wise", filters={
                "reference_doc": log.name,
                "status": "Completed"
            }, fields=["count(*) as total_batches"])[0]
            total_no_of_batches = ceil(cint(log.total_records_processed) / 500)
            failed_batches = total_no_of_batches - batches_status.total_batches
            completed_batches = batches_status.total_batches

            #handle if batch size changes in future
            if (total_no_of_batches < completed_batches):
                failed_batches = 0
                completed_batches = total_no_of_batches

            log["completed"] = f"{completed_batches}/{total_no_of_batches}"
            log["failed"] = f"{failed_batches}/{total_no_of_batches}"
            log["no_of_completed_batches"] = completed_batches
            log["no_of_failed_batches"] = failed_batches
            log["total_no_of_batches"] = total_no_of_batches
        else: 
            log["completed"] = "-"
            log["failed"] = "-"
            log["no_of_completed_batches"] = 0
            log["no_of_failed_batches"] = 0
            log["total_no_of_batches"] = 0

        if log.get("zone"):
            zone_ids.append(log.get("zone"))
        if log.get("ward"):
            ward_ids.append(log.get("ward"))

    if len(ward_ids) > 0:
        ward_ids = list(set(ward_ids))  # Remove duplicates
        ward_map = get_ward_names_map(ward_ids)

    if len(zone_ids) > 0:
        zone_ids = list(set(zone_ids))
        zone_map = get_zone_names_map(zone_ids)

    for log in logs:
        if log.get("zone"):
            log["zone"] = zone_map.get(log.get("zone")) if log.get("zone", None) else None
        if log.get("ward"):
            log["ward"] = ward_map.get(log.get("ward")) if log.get("ward", None) else None
            
    return logs

def generate_excel(records, ulb_name):
    headers = ["ULB Code.", "ULB Name", "Water Connection ID", "Consumer Name", "Connection Type", "Connection Size", 
               "Current Month Amount", "Current Penalty", "Arrear Amount", "Arrear Penalty",
               "Total Amount", "Due Date", "Address"]
    
    data = [headers]
    for record in records:
        total_amount = (
            record.get("current_fees", 0) +
            record.get("current_penalty", 0) +
            record.get("arrear_fees", 0) +
            record.get("arrear_penalty", 0)
        )

        row = [
            record.get("ulb"),
            ulb_name,
            record.get("water_id"),
            record.get("consumer_name"),
            record.get("connection_type"),
            record.get("connection Size"),
            record.get("current_fees"),
            record.get("current_penalty"),
            record.get("arrear_fees"),
            record.get("arrear_penalty"),
            total_amount,
            record.get("due_date"),
            record.get("address"),
        ]
        data.append(row)

    xlsx_file = make_xlsx(data, sheet_name="Water Bill")
    byte_stream = BytesIO()
    byte_stream.write(xlsx_file.getvalue())
    byte_stream.seek(0)

    return byte_stream.getvalue()

@frappe.whitelist()
def combine_pdf(log_name):
    zip_buffer = io.BytesIO()
    zip_filename = get_unique_file_name("Bill-Print", "zip")

    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as final_zip:
        pdfs = frappe.get_all("Bill Print log Batch Wise", filters={"reference_doc": log_name}, fields=["name", "bill_prints"])
        size = len(pdfs)

        for i, pdf in enumerate(pdfs):
            file_doc = frappe.get_doc("File", {"attached_to_name": pdf.name})
            content = file_doc.get_content()
            final_zip.writestr(file_doc.file_name or f"{file_doc.name}.pdf", content)

            progress = int((i+1) / size * 100)
            frappe.publish_progress(percent=progress, title="Zipping PDFs", description=f"Processed {i + 1} of {size}, Download will start Automatically")

    progress = 100
    frappe.publish_progress(percent=progress, title="Zipping PDFs", description=f"finalizing zip file Download")

    zip_buffer.seek(0)
    zip_file_data = zip_buffer.getvalue()

    if zip_file_data:
        frappe.local.response.filename = zip_filename
        frappe.local.response.filecontent = zip_file_data
        frappe.local.response.type = "download"
    else:
        frappe.throw(_("ZIP not generated"))

def get_logo_base64(logo_path):
    with open(logo_path, "rb") as image_file:
        return base64.b64encode(image_file.read()).decode("utf-8")
    
def set_timeout_parameter():
    frappe.db.sql("SET SESSION wait_timeout = 3600")
    frappe.db.sql("SET SESSION interactive_timeout = 3600")

def get_unique_file_name(file_initials, extension):
    timestamp = now_datetime().strftime("%Y%m%d%H%M%S")
    unique_id = random_string(6)
    filename = f"{file_initials}-{timestamp}-{unique_id}.{extension}"
    return filename