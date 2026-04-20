import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from frappe.utils.xlsxutils import make_xlsx
from frappe.utils import get_datetime, formatdate, format_time


@frappe.whitelist()
def get_reversereceipt_data(
    page=1, page_size=20, for_pdf=False, for_excel=False, **filters
):
    page = int(page)
    page_size = int(page_size)
    start = 0 if for_pdf else (page - 1) * page_size
    limit_page_length = None if for_pdf else page_size

    filter_conditions = {
        "ward": filters.get("ward"),
        "ulb": filters.get("ulb"),
        "billing_type": filters.get("billing_type"),
        "bill_canceled": 1,
    }
    # Remove None values from filters
    filter_conditions = {k: v for k, v in filter_conditions.items() if v}
    recept_records = frappe.get_list(
        "Water Tax Cash Desk",
        filters=filter_conditions,
        fields=[
            "name",
            "ulb",
            "water_connection",
            "consumer_name",
            "total_payable As amount",
            "payment_received",
            "partial_payment",
            "modified_by",
            "remarks",
            "modified",
            "billing_type"
        ],
        order_by="creation desc",
        limit_start=start,
        limit_page_length=limit_page_length,
    )
    if not recept_records:
        return {"results": [], "total_results": 0}

    ulb_name = {
        u["name"]: u["ulb_name"]
        for u in frappe.get_all("ULB", fields=["name", "ulb_name"])
    }
    for item in recept_records:
        if item.get("ulb"):
            item["ulb_name"] = ulb_name.get(item["ulb"])
        if item.get("modified"):
            modified_dt = get_datetime(item["modified"])
            item["modified"] = formatdate(modified_dt, "dd/mm/yyyy")
            item["modified_time"] = format_time(modified_dt)
        if item.partial_payment:
            item["amount"] = item["payment_received"]


    total_results = frappe.db.count("Water Tax Cash Desk", filters=filter_conditions)
    if for_pdf:
        return generate_pdf(recept_records)
    if for_excel:
        return generate_excel(recept_records)

    return {"results": recept_records, "total_results": min(total_results, 500)}


def generate_pdf(results):
    html_content = frappe.render_template(
        "water_tax/templates/print_formats/water_delete_mis.html",
        {"transactions": results},
    )
    pdf = get_pdf(html_content, {"orientation": "Landscape"})

    frappe.local.response.filename = f"Water_ReverseReceiptMIS_.pdf"
    frappe.local.response.filecontent = pdf
    frappe.local.response.type = "download"
    return frappe.local.response


def generate_excel(results):
    headers = [
        _("ULB Code"),
        _("ULB Name"),
        _("Receipt No."),
        _("Water Connection ID"),
        _("Consumer Name"),
        _("Amount"),
        _("Billing Type"),
        _("Reversed By(Name)"),
        _("Reversed Date"),
        _("Reversed Time"),
        _("Remarks"),
    ]

    data = [headers] + [
        [
            row.get("ulb"),
            row.get("ulb_name"),
            row.get("name"),
            row.get("water_connection"),
            row.get("consumer_name"),
            row.get("amount"),
            row.get("billing_type"),
            row.get("modified_by"),
            row.get("user_name"),
            row.get("modified"),
            row.get("modified_time"),
            row.get("remarks"),
        ]
        for row in results
    ]

    # Generate Excel file
    xlsx_file = make_xlsx(data, sheet_name=_("Water Reverse Payment MIS"))
    frappe.local.response.filename = "Water_ReverseReceiptMIS.xlsx"
    frappe.local.response.filecontent = xlsx_file.getvalue()
    frappe.local.response.type = "download"

    return frappe.local.response