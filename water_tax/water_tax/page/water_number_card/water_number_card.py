from __future__ import unicode_literals
import frappe
from frappe import _

@frappe.whitelist()
def get_records(page=1, page_size=20, workflow_state=None):
    user = frappe.session.user
    roles = frappe.get_roles(user)
    page, page_size = int(page), int(page_size)
    start = (page - 1) * page_size 

    if user == "Administrator" or "Water CMO" or "Water HOD" or "Water Clerk" in roles:
        return _get_admin_records(start, page_size, workflow_state)

def _get_admin_records(start, page_size, workflow_state):
    doctypes = {
        "Water Disconnection": ['name', 'consumer_name', 'address', 'ward', 'zone',
                                 'colony_name', 'mobile_number', 'connection_type',
                                 'connection_usage_type', 'connection_usage_sub_type', 'connection_size'],
        "Water Reconnection": ['name', 'consumer_name', 'house_no', 'ward', 'zone',
                                'colony_name', 'connetion_type', 'usage_type', 'usage_sub_type', 'connection_size'],
        "Water Connection": ['name', 'address', 'ward', 'zone', 'house_no_english',
                              'colony_name', 'colony', 'mobile_number', 'connection_type',
                              'water_usage_type', 'water_usage_sub_type', 'connection_size'],
        "Water Charges Apply for NOC": ['name', 'consumer_name', 'address', 'zone', 'ward',
                                         'connection_usage_type', 'colony_name', 'mobile_number',
                                         'connection_type', 'connection_usage_sub_type', 'connection_size']
    }

    records = {}
    for doctype, fields in doctypes.items():
        records[doctype] = frappe.get_list(
            doctype,
            filters={'workflow_state': workflow_state},
            fields=fields,
            limit_start=start,
            limit_page_length=page_size,
            order_by='modified desc'
        )

    for doctype in ["Water Connection", "Water Reconnection"]:
        _add_applicant_details(records[doctype])

    total_records = sum(
        frappe.db.count(doctype, {"workflow_state": workflow_state}) for doctype in doctypes
    )

    return {
        "water_connection": records["Water Connection"],
        "water_disconnection": records["Water Disconnection"],
        "water_reconnection": records["Water Reconnection"],
        "water_noc": records["Water Charges Apply for NOC"],
        "total_records": total_records,
    }

def _add_applicant_details(records):
    for record in records:
        applicant_details = frappe.get_all(
            "Water Applicant Details",
            filters={"parent": record['name']},
            fields=[
                'water_id', 'applicant_name_english', 'applicant_name_hindi',
                'father_husband_name_english', 'father_husband_name_hindi', 'mobile_number'
            ]
        )
        record['applicant_details'] = applicant_details
        if applicant_details:
            record['applicant_name_english'] = applicant_details[0]['applicant_name_english']
            record['mobile_number'] = applicant_details[0]['mobile_number']
