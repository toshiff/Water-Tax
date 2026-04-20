import frappe
from frappe import _
from frappe.utils.pdf import get_pdf
from frappe.utils.jinja import render_template
from datetime import datetime
from collections import defaultdict

@frappe.whitelist()
def get_collection_transactions(from_date=None, to_date=None, ulb=None, ward=None, zone=None, demand=None, credit=None):
    if not (int(demand) or int(credit)):
        frappe.throw(_("Please select demand or credit modification"))
    if not (from_date and to_date):
        frappe.throw(_("From Date and To Date are required"))
  

    filter_conditions = {"creation": ["between", [from_date, to_date]]}
    if ulb:
        filter_conditions["ulb_code"] = ulb
    if ward:
        filter_conditions["ward"] = ward
    if zone:
        filter_conditions["zone"] = zone

    if int(demand) == 1:
        return demand_modification(filter_conditions)
    elif int(credit) == 1:
        return credit_modification(filter_conditions)
    


def credit_modification(filter_conditions):
    records = frappe.get_list(
        'Water Credit Modification',
        filters=filter_conditions,
        fields=['name', 'ulb_code', 'water_id as water_connection_id', 'consumer_name', 'zone', 'ward', 'colony', 
                'address', 'add_credit', 'delete_credit', 'remark']
    )

    if not records:
        return []

    parent_names = tuple(record['name'] for record in records) 
    add_credit_details = frappe.get_all(
        "Water Credit Modification Add Details",
        filters={"parent": ["in", parent_names]},
        fields=["parent", "month", "year", "modified", "modified_by","amount"]
    )

    delete_credit_details = frappe.get_all(
        "Delete Credit List",
        filters={"parent": ["in", parent_names]},
        fields=["parent", "month", "year", "amount", "document_type", "date_", "remark", "modified", "modified_by"]
    )

    add_credit_map = defaultdict(list)
    delete_credit_map = defaultdict(list)

    for detail in add_credit_details:
        add_credit_map[detail['parent']].append(detail)

    for detail in delete_credit_details:
        delete_credit_map[detail['parent']].append(detail)

    final_records = []
    ulb_map = {u["name"]: u["ulb_name"] for u in frappe.get_all("ULB", fields=["name", "ulb_name"])}
    for record in records:
        parent_data = {
            "name": record["name"],
            "ulb_code": record["ulb_code"],
            "water_connection_id": record["water_connection_id"],
            "consumer_name": record["consumer_name"],
            "zone": record["zone"],
            "ward": record["ward"],
            "colony": record["colony"],
            "address": record["address"],
            "add_credit": record["add_credit"],
            "delete_credit": record["delete_credit"],
            "remark": record["remark"],
            "ulb_name": ulb_map.get(record["ulb_code"], None)

        }
        if record.get('add_credit'):
            for detail in add_credit_map.get(record['name'], []):
                final_records.append({
                    **parent_data,
                    "month": detail["month"],
                    "year": detail["year"],
                    "fees_amount": detail["amount"],
                    "total_amount": detail["amount"],
                    "modified_by": detail["modified_by"],
                    "modified": detail["modified"]
                })
        if record.get('delete_credit'):
            for detail in delete_credit_map.get(record['name'], []):
                final_records.append({
                    **parent_data,
                    "month": detail["month"],
                    "year": detail["year"],
                    "fees_amount": detail["amount"],
                    "total_amount": detail["amount"],
                    "document_type": detail.get("document_type"),
                    "modified_by": detail["modified_by"],
                    "modified": detail["modified"]
                })

    return {"records": final_records, "credit_records": final_records}



def demand_modification(filter_conditions):
    records = frappe.get_list(
        'Water Demand Modification',
        filters=filter_conditions,
        fields=['name', 'ulb_code', 'water_connection_id', 'consumer_name', 'zone', 'ward', 'colony', 'address', 'add_demand', 'delete_demand', 'remark']
    )
    if not records:
        return []
    parent_names = [record['name'] for record in records]
    add_demand_details = frappe.get_all(
        "Demand List",
        filters={"parent": ["in", parent_names]},
        fields=["parent", "month", "year", "fees_amount", "penality", "total_amount","modified","modified_by"]
    )
    delete_demand_details = frappe.get_all(
        "Delete Demand List",
        filters={"parent": ["in", parent_names]},
        fields=["parent", "month", "year", "amount", "remark", "document_type","modified","modified_by"]
    )
    add_demand_map = defaultdict(list)
    delete_demand_map = defaultdict(list)
    for detail in add_demand_details:
        add_demand_map[detail['parent']].append(detail)
    for detail in delete_demand_details:
        delete_demand_map[detail['parent']].append(detail)
    final_records = []
    ulb_map = {u["name"]: u["ulb_name"] for u in frappe.get_all("ULB", fields=["name", "ulb_name"])}
    for record in records:
        parent_data = {
            "name": record["name"],
            "ulb_code": record["ulb_code"],
            "water_connection_id": record["water_connection_id"],
            "consumer_name": record["consumer_name"],
            "zone": record["zone"],
            "ward": record["ward"],
            "colony": record["colony"],
            "address": record["address"],
            "add_demand": record["add_demand"],
            "remark": record["remark"],
            "delete_demand": record["delete_demand"],
            "ulb_name": ulb_map.get(record["ulb_code"], None)

        }
        if record.get('add_demand') and record['name'] in add_demand_map:
            for detail in add_demand_map[record['name']]:
                final_records.append({
                    **parent_data,
                    "demand_type": "Add",
                    "month": detail["month"],
                    "year": detail["year"],
                    "fees_amount": detail["fees_amount"],
                    "penalty": detail["penality"],
                    "total_amount": detail["total_amount"],
                    "modified_by":detail['modified_by'],
                    "modified":detail['modified']

                })
        if record.get('delete_demand') and record['name'] in delete_demand_map:
            for detail in delete_demand_map[record['name']]:
                final_records.append({
                    **parent_data,
                    "month": detail["month"],
                    "year": detail["year"],
                    "fees_amount": detail["amount"],
                    "total_amount": detail["amount"],
                    "remark": detail.get("remark"),
                    "document_type": detail.get("document_type"),
                    "modified_by":detail['modified_by'],
                    "modified":detail['modified']                })

    return {"records": final_records, "credit_records": final_records}

@frappe.whitelist()
def download_pdf_files(user_id,from_date, to_date, transactions,type):
	report_pdf = generate_pdf(user_id,from_date, to_date, transactions,type)
    
	if report_pdf:
		filename = f"{type}_Correction_Report_{type}.pdf"
		frappe.local.response.filename = filename
		frappe.local.response.filecontent = report_pdf
		frappe.local.response.type = "download"
	else:
		frappe.throw(_("Could not generate PDF for the selected report type."))


def generate_pdf(user_id,from_date, to_date, transactions,type):
    from_date = datetime.strptime(from_date, "%Y-%m-%d").strftime("%d-%m-%Y")
    to_date = datetime.strptime(to_date, "%Y-%m-%d").strftime("%d-%m-%Y")
    cash_desk_html = render_template("water_tax/templates/print_formats/water_arrer_correction_mis.html", {
        "user_id": user_id,
		"from_date": from_date,
		"to_date": to_date,
		"transactions": transactions,
		"type": type
    })

    if not cash_desk_html:
        return False

    pdf = get_pdf(cash_desk_html, {"orientation": "Landscape"})
    return pdf


