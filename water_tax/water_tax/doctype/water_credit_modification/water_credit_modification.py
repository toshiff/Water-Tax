# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe import _
import json
from frappe.utils import today
from frappe.model.document import Document
from datetime import datetime
from water_tax.api.tax_calculation import settle_water_demand

class WaterCreditModification(Document):
    def on_update(self):
        if(self.add_credit and self.table_eovo):
            create_credits(self)
        if(self.delete_credit and self.table_gqil):
            cancel_credit(self)


def get_clean_remark(remark):
    cleaned_value = remark.strip() if remark else ""

    if not cleaned_value:
        frappe.throw(_("Remark cannot be empty"))

    return cleaned_value

def create_credits(doc):
    if not doc.remark:
        frappe.throw(_("Please enter Remark"))

    cleaned_value = get_clean_remark(doc.remark)
    usage_type = frappe.db.get_value("Water", doc.water_id, "water_usage_type")
    
    if doc.add_credit:
        for credit in doc.table_eovo:
            if credit.amount:
                posting_date = credit.get("receipt_date") or today()
                if credit.credit_modification:
                    credit_mod = frappe.get_doc({
                        "doctype": "Water Credit",
                        "ulb": doc.ulb_code,
                        "water_id": doc.water_id,
                        "posting_date": posting_date,
                        "remark": cleaned_value,
                        "reference_document_type": "Water Credit Modification",
                        "reference_document": doc.name,
                        "assessment_year": credit.year,
                        "month": credit.month,
                        "credit_type": "Credit Modification",
                        "amount": credit.credit_modification,
                        "receipt_date": credit.receipt_date,
                        "book_number": credit.book_number,
                        "receipt_number": credit.receipt_no,
                        "usage_type": usage_type if usage_type else "",
                        "ward": doc.ward,
                        "zone": doc.zone
                    })
                    credit_mod.save(ignore_permissions=True)

                if credit.lok_adalat_discount:
                    lok_adalat = frappe.get_doc({
                        "doctype": "Water Credit",
                        "ulb": doc.ulb_code,
                        "water_id": doc.water_id,
                        "posting_date": posting_date,
                        "remark": "Lok Adalat Discount",
                        "reference_document_type": "Water Credit Modification",
                        "reference_document": doc.name,
                        "assessment_year": credit.year,
                        "month": credit.month,
                        "credit_type": "Lok Adalat Discount",
                        "amount": credit.lok_adalat_discount,
                        "receipt_date": credit.receipt_date,
                        "book_number": credit.book_number,
                        "receipt_number": credit.receipt_no,
                        "usage_type": usage_type if usage_type else "",
                        "ward": doc.ward,
                        "zone": doc.zone
                    })
                    lok_adalat.save(ignore_permissions=True)

                if credit.rebate:
                    credit_rebate = frappe.get_doc({
                        "doctype": "Water Credit",
                        "ulb": doc.ulb_code,
                        "water_id": doc.water_id,
                        "posting_date": posting_date,
                        "remark": "Rebate Amount",
                        "reference_document_type": "Water Credit Modification",
                        "reference_document": doc.name,
                        "assessment_year": credit.year,
                        "month": credit.month,
                        "credit_type": "Rebate",
                        "amount": credit.rebate,
                        "receipt_date": credit.receipt_date,
                        "book_number": credit.book_number,
                        "receipt_number": credit.receipt_no,
                        "usage_type": usage_type if usage_type else "",
                        "ward": doc.ward,
                        "zone": doc.zone
                    })
                    credit_rebate.save(ignore_permissions=True)
                settle_water_demand(doc.water_id)

            else:
                frappe.throw(_("Fill Credit List Properly"))

@frappe.whitelist()
def fetch_credits(filters):
    filters = json.loads(filters)
    if not filters:
        return []
        
    wc_filters = {}

    for key, value in filters.items():
        if value:
            wc_filters[key] = value

    wc_filters.update({
        "deletion_status": 0,
        "cleared":0,
        "reference_document_type": "Water Credit Modification"
    })

    data = frappe.db.get_all("Water Credit", wc_filters, ["*"])
    if not data:
        return []

    credit_data = []

    for record in data:
        credit_data.append({
            "document_number": record["name"],
            "year": record["assessment_year"],
            "month": record["month"],
            "date_": record["posting_date"],
            "amount": record["amount"],
            "remark": record["remark"],
            "document_type": record["credit_type"]
        })

    return credit_data

def cancel_credit(doc):
    status = True
    cleaned_remark = get_clean_remark(doc.remark)
    
    dt = datetime.strptime(doc.modified, "%Y-%m-%d %H:%M:%S.%f")
    formatted_time = dt.strftime("%d-%m-%Y %H:%M:%S")

    for credit in doc.table_gqil:
        try:
            frappe.db.set_value("Water Credit", credit.document_number, "deletion_status", 1)
            frappe.db.set_value("Water Credit", credit.document_number, "deletion_remark", cleaned_remark)
            frappe.db.set_value("Water Credit", credit.document_number, "modified_by1", doc.modified_by)
            frappe.db.set_value("Water Credit", credit.document_number, "modified_on", formatted_time)
        except Exception as e:
            frappe.log_error(f"Error canceling credit: {e}")
            status = False

    return status