import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from datetime import datetime
from collections import defaultdict
import openpyxl
from io import BytesIO
from water_tax.utils.common_utils import get_missing_data_for_report_map

def get_filter_condition(filters):
    base = {"bill_canceled": 0, "payment_status": "Completed"}
    filter_conditions = {**base, "katta_posting": 0}
    katta_filter = {**base, "katta_posting": 1}
    credit_filter = {
        "deletion_status": 0,
        "reverse": 0,
        "reference_document_type": ["not in", ["Water Tax Cash Desk", "Water Credit Modification"]]
    }
    for key in ["ulb", "ward", "zone"]:
        if filters.get(key):
            filter_conditions[key] = katta_filter[key] = credit_filter[key] = filters[key]
    if filters.get("from_date") and filters.get("to_date"):
        date_range = [filters["from_date"], filters["to_date"] + " 23:59:59.999999"]
        filter_conditions["creation"] = ["between", date_range]
        katta_filter["katta_receipt_date"] = ["between", date_range]
        credit_filter["posting_date"] = ["between", date_range]
    for key in ["user_id", "collection_usage_type", "billing_type"]:
        if filters.get(key):
            if key == "user_id":
                filter_conditions["owner"] = katta_filter["owner"] = credit_filter["created_by"] = filters[key]
            else:
                filter_conditions[key] = katta_filter[key] = credit_filter[key] = filters[key]

        if filters.get("billing_type", ""):
            filter_conditions["billing_type"] = katta_filter["billing_type"] = filters["billing_type"]
        if "collection_usage_type" in filters:
            filter_conditions["connection_usage_type"] = katta_filter["connection_usage_type"] = filters["collection_usage_type"]

    if "collection_usage_type" in filter_conditions:  
        filter_conditions.pop("collection_usage_type")
        katta_filter.pop("collection_usage_type")
        credit_filter.pop("collection_usage_type")

    return filter_conditions, katta_filter, credit_filter

@frappe.whitelist()
def get_collection_summary(for_pdf=False, for_excel=False, **filters):
    records = get_transactions(page=None, page_size=None, for_pdf=False, for_excel=False, **filters)["results"]
    manual_sum = 0
    if len(records):
        summary = defaultdict(lambda: {"zone": "", "ward_no": "", "no_of_receipts": 0, "payment_to_received": 0})
        for r in records:
            if r.get('partial_payment'):
                r['tax_amount'] = r['payment_received']
            ward = r["ward"]
            summary[ward]["zone"] = r["zone"]
            summary[ward]["ward_no"] = ward
            summary[ward]["no_of_receipts"] += 1
            summary[ward]["payment_to_received"] += r["tax_amount"]
            manual_sum += r["tax_amount"]

        results = list(summary.values())
        if results:
            results.append({
                "zone": "",
                "ward_no": "Total",
                "no_of_receipts": sum(item["no_of_receipts"] for item in results),
                "payment_to_received": sum(item["payment_to_received"] for item in results),
            })
        if for_excel:
            return generate_excel(results, "Ward Wise Collection Summary", "collection_summary")
        if for_pdf:
            return generate_pdf(results, filters.get("from_date"), filters.get("to_date"), 'summary', total_amt=0)
    else:
        frappe.throw(_("No records found for the given filters."))

@frappe.whitelist()
def get_transactions(page=1, page_size=20, for_pdf=False, for_excel=False, **filters):
    if not (filters.get('from_date') and filters.get('to_date')):
        frappe.throw(_("Please fill the required fields before proceeding"))

    def generate_address(record_dict):
        address_parts = [record_dict.get("locality", ""), record_dict.get("house_no", ""), record_dict.get("colony_name", "")]
        address = ', '.join([part for part in address_parts if part and str(part).strip()])
        return address if address else "N/A"

    if page and page_size:
        page, page_size = int(page), int(page_size)
        start = 0 if (for_pdf or for_excel) else (page - 1) * page_size
        limit_page_length = None if (for_pdf or for_excel) else page_size
    else:
        start = 0
        limit_page_length = None
    filter_conditions, katta_filter, credit_filter = get_filter_condition(filters)
    ulb_names_map = {ulb.name: ulb.ulb_name for ulb in frappe.get_all("ULB", fields=["name", "ulb_name"])}
    user_full_name_map = {user.email: user.full_name for user in frappe.get_all("User", fields=["email", "full_name"])}

    desk_fields = [
        'ulb', 'name', 'cash', 'cheque', 'pos', 'upi', 'other', 'total_payable', "advance",
        "payment_received", "partial_payment", "mode_of_collection", "owner", "other_payment_type",
        'payment_status', 'mobile_number', 'consumer_name', 'water_connection',
        'creation', 'address', 'remarks', 'ward', 'zone', 'connection_usage_type',
        "cheque_issue_date", "cheque_number", "account_holder_name", "bank_name",
        "cheque_status", "billing_type", "old_water_id", "connection_size", "penalty_arrear", 
        "fees_amount_arrear", "penalty", "fees_amount","rebate_amount","advance","discount_amount"
    ]
    record = frappe.get_list('Water Tax Cash Desk', filters=filter_conditions, fields=desk_fields,
            order_by="creation desc", limit_start=start, limit_page_length=limit_page_length)
    katta_records = frappe.get_list('Water Tax Cash Desk', filters=katta_filter,
        fields=desk_fields + ['katta_posting', 'katta_receipt_date'], order_by="creation desc",
        limit_start=start, limit_page_length=limit_page_length)
    records = record + katta_records

    collection_type_map = {"cash": "Cash", "cheque": "Cheque", "pos": "POS", "upi": "UPI", "other": "Other"}
    total_amt = 0
    for item in records:
        if item.get('katta_posting'):
            item['creation'] = item.get('katta_receipt_date')
        item['ulb_name'] = ulb_names_map.get(item['ulb'], item['ulb'])
        item['owner'] = user_full_name_map.get(item['owner'], item['owner'])
        item['collection_type'] = next((v for k, v in collection_type_map.items() if item.get(k) == 1), None)

        if item.get("other_payment_type", ""):
            item['collection_type'] += f": {item['other_payment_type']}"
        
        penalty_arrear = item.get('penalty_arrear') or 0.0
        fees_arrear = item.get('fees_amount_arrear') or 0.0
        penalty_current = item.get('penalty') or 0.0
        fees_current = item.get('fees_amount') or 0.0
        rebate_amount = item.get('rebate_amount') or 0.0
        advance = item.get('advance') or 0.0
        discount_amount = item.get('discount_amount') or 0.0

        arrear_collection = 0.0
        current_year_collection = 0.0

        if item.get('partial_payment'):
            paid_amount = item.get('payment_received') or 0.0
            item['tax_amount'] = paid_amount
            remaining = paid_amount

            # Deduct from penalty_arrear
            deduct = min(remaining, penalty_arrear)
            arrear_collection += deduct
            remaining -= deduct

            # Deduct from fees_amount_arrear
            deduct = min(remaining, fees_arrear)
            arrear_collection += deduct
            remaining -= deduct

            # Deduct from penalty (current)
            deduct = min(remaining, penalty_current)
            current_year_collection += deduct
            remaining -= deduct

            # Deduct from fees_amount (current)
            deduct = min(remaining, fees_current)
            current_year_collection += deduct
            remaining -= deduct

        else:
            arrear_collection = penalty_arrear + fees_arrear
            current_year_collection = penalty_current + fees_current
            item['rebate_amount'] = rebate_amount
            item['advance'] = advance
            item['discount_amount'] = discount_amount
            item['tax_amount'] = item.get('total_payable') or 0.0

        item['arrear_collection'] = arrear_collection
        item['current_year_collection'] = current_year_collection
        item['rebate_amount'] = rebate_amount
        item['advance'] = advance
        item['discount_amount'] = discount_amount

        total_amt += item['tax_amount']

    credit_fields = [
        'ulb', 'name', 'water_id as water_connection', 'old_id as old_water_id',
        'posting_date as creation', 'amount', 'ward', 'zone', 'credit_type', 'other_payment_method',
        'remark as remarks', 'created_by', 'reference_document_type', 'reference_document_name'
    ]
    credit_records = frappe.get_list('Water Credit', filters=credit_filter, fields=credit_fields,
        order_by="posting_date desc", limit_start=start if not (for_pdf or for_excel) else 0,
          limit_page_length=limit_page_length if not (for_pdf or for_excel) else None)

    water_connection_ids, water_disconnection_ids, water_reconnection_ids = [], [], []
    for credit_data in credit_records:
        total_amt += credit_data['amount']
        credit_data['tax_amount'] = credit_data.get('amount')
        credit_data['ulb_name'] = ulb_names_map.get(credit_data['ulb'], credit_data['ulb'])
        credit_data['owner'] = user_full_name_map.get(credit_data['created_by'], credit_data['created_by'])
        ref_type = credit_data.get("reference_document_type", '')
        if ref_type == "Water Connection":
            water_connection_ids.append(credit_data.get('water_connection', ""))
        elif ref_type == "Water Disconnection":
            water_disconnection_ids.append(credit_data.get('water_connection', ""))
        elif ref_type == "Water Reconnection":
            water_reconnection_ids.append(credit_data.get('water_connection', ""))
        type = credit_data.get("credit_type")
        other_method = credit_data.get("other_payment_method", "")
        credit_data['collection_type'] = f"{type}: {other_method}" if type == "Other" else "Cash"
        credit_data['payment_status'] = 'Completed'
        credit_data['mode_of_collection'] = "ULB"

    billing_filter = filters.get("billing_type", "")
    usage_type_filter = filters.get("collection_usage_type", "")
    wc_map = get_missing_data_for_report_map("Water Connection", water_connection_ids , billing_filter, usage_type_filter)
    wd_map = get_missing_data_for_report_map("Water Disconnection", water_disconnection_ids, billing_filter, usage_type_filter)
    wr_map = get_missing_data_for_report_map("Water Reconnection", water_reconnection_ids,  billing_filter, usage_type_filter)

    filtered_records = []
    for record in credit_records:
        record_to_update = {}
        conn = record.get("water_connection", {})
        if conn:
            wc = wc_map.get(conn)
            wd = wd_map.get(conn)
            wr = wr_map.get(conn)

            if wc:
                record_to_update = {
                    "old_water_id": "N/A",
                    "consumer_name": wc.get("consumer_name", ""),
                    "mobile_number": wc.get("mobile_number", ""),
                    "connection_usage_type": wc.get("usage_type", ""),
                    "billing_type": wc.get("billing_type", ""),
                    "water_connection": wc.get("water_id", "N/A"),
                    "address": generate_address(wc),
                }
            elif wd:
                record_to_update = {
                    "old_water_id": wd.get("old_water_id", "N/A"),
                    "consumer_name": wd.get("consumer_name", ""),
                    "mobile_number": wd.get("mobile_number", ""),
                    "connection_usage_type": wd.get("usage_type", ""),
                    "billing_type": wd.get("billing_type", ""),
                    "water_connection": wd.get("water_id", "N/A"),
                    "address": wd.get("address", ""),
                }
            elif wr:
                record_to_update = {
                    "old_water_id": wr.get("old_water_id", "N/A"),
                    "consumer_name": wr.get("consumer_name", ""),
                    "mobile_number": wr.get("mobile_number", ""),
                    "connection_usage_type": wr.get("usage_type", ""),
                    "billing_type": wr.get("billing_type", ""),
                    "water_connection": wr.get("water_id", "N/A"),
                    "address": generate_address(wr),
                }

            if record_to_update:
                filtered_records.append({**record, **record_to_update})

    records += filtered_records
    total_results = min(frappe.db.count("Water Tax Cash Desk", filters=filter_conditions) + len(credit_records), 500)

    if for_pdf:
        return generate_pdf(records, filters.get('from_date'), filters.get('to_date'), 'transaction', total_amt)
    if for_excel:
        return generate_excel(records, 'Water Collection Report', 'transaction')
    if len(records):
        return {"results": records, "total_results": total_results}
    else:
        frappe.throw(_("No records found for the given filters."))

def generate_pdf(results, from_date, to_date, temp_type, total_amt):
    template_map = {
        "transaction": "water_tax/templates/print_formats/water_ward_zone_wise_mis.html",
        "summary": "water_tax/templates/print_formats/water_ward_wise_collection.html"
    }
    template_path = template_map.get(temp_type, template_map["summary"])
    html_content = frappe.render_template(template_path, {
        "transactions": results,
        "from_date": from_date,
        "to_date": to_date,
        "total_amt": total_amt
    })
    pdf = get_pdf(html_content, {"orientation": "Landscape"})
    frappe.local.response.filename = f"water_collection_report_{temp_type}.pdf"
    frappe.local.response.filecontent = pdf
    frappe.local.response.type = "download"
    return frappe.local.response

def generate_excel(results, report_title, type_of_report):
    workbook = openpyxl.Workbook()
    worksheet = workbook.active
    worksheet.title = report_title
    if results and type_of_report == "collection_summary":
        headers = ["Zone", "Ward", "No. of Receipts", "Collection Amount (in Rs)"]
        worksheet.append(headers)
        for result in results:
            worksheet.append([
                result.get("zone"),
                result.get("ward_no"),
                result.get("no_of_receipts"),
                result.get("payment_to_received")
            ])
    elif results and type_of_report == "transaction":
        headers = [
            "ULB Code.", "ULB Name", "Receipt No.", "Connection ID", "Old Water ID", "Consumer Name", "Mobile Number",
            "Arrear Collection","Current Collection","Rebate Amount","Lok Adalat Discount","Advance",
            "Total Payable", "Mode of Collection", "Collection Type", "Collection Usage Type", "Billing Type", "connection_size",
            "Payment Status", "Collection Date", "Collected By", "Ward", "Zone", "Remarks",
            "Cheque Number", "Cheque Issue Date", "Account Holder Name", "Bank Name", "Cheque Status"
        ]
        worksheet.append(headers)
        for result in results:
            worksheet.append([
                result.get("ulb"),
                result.get("ulb_name"),
                result.get("name"),
                result.get("water_connection"),
                result.get("old_water_id"),
                result.get("consumer_name"),
                result.get("mobile_number"),
                result.get("arrear_collection", 0),
                result.get("current_year_collection", 0),
                result.get("rebate_amount", 0),
                result.get("discount_amount", 0),
                result.get("advance", 0),
                result.get("tax_amount"),
                result.get("mode_of_collection"),
                result.get("collection_type"),
                result.get("connection_usage_type"),
                result.get("billing_type"),
                result.get("connection_size"),
                result.get("payment_status"),
                result.get("creation"),
                result.get("owner"),
                result.get("ward"),
                result.get("zone"),
                result.get("remarks"),
                result.get("cheque_number"),
                result.get("cheque_issue_date"),
                result.get("account_holder_name"),
                result.get("bank_name"),
                result.get("cheque_status")
            ])
    excel_file = BytesIO()
    workbook.save(excel_file)
    excel_file.seek(0)
    frappe.local.response.filename = f"{report_title}.xlsx"
    frappe.local.response.filecontent = excel_file.getvalue()
    frappe.local.response.type = "download"
    return frappe.local.response