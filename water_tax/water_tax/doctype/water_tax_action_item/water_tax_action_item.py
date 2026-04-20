# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.model.workflow import apply_workflow
from frappe.utils import now
import json

class WaterTaxActionItem(Document):
	pass


@frappe.whitelist()
def get_status(doctype, txt, searchfield, start, page_len, filters):
	return frappe.db.sql(""" SELECT wds.state from `tabWorkflow Document State` wds, `tabWorkflow` w WHERE w.name= wds.parent and w.name ='{}' """.format(filters.get('application_type')))



@frappe.whitelist()
def get_details(**kwargs):
	if kwargs:
		applied_filters = frappe.parse_json(kwargs)
		query_filters = ""
		if applied_filters.get('from_date'):
			if applied_filters.get('from_date') > applied_filters.get('to_date'):
				frappe.throw('To Date must be greater than From Date')
			query_filters += 'and DATE(w.creation) between {0} and {1}'.format(frappe.db.escape(applied_filters.get('from_date')),frappe.db.escape(applied_filters.get('to_date')))
		
		if applied_filters.get('status'):
			query_filters += " and w.status={0}".format(frappe.db.escape(applied_filters.get('status')))

		if applied_filters.get('application_number'):
			query_filters += " and w.name={0}".format(frappe.db.escape(applied_filters.get('application_number')))
		
		if applied_filters.get('zone'):
			query_filters += " and w.zone={0}".format(frappe.db.escape(applied_filters.get('zone')))
		
		if applied_filters.get('ward'):
			query_filters += " and w.ward={0}".format(frappe.db.escape(applied_filters.get('ward')))
		
		if applied_filters.get('mobile_no'):
				query_filters += " and w.mobile_number={0}".format(frappe.db.escape(applied_filters.get('mobile_no')))
		
		if applied_filters.get('colony'):
				query_filters += " and w.colony={0}".format(frappe.db.escape(applied_filters.get('colony')))
		

		
		
		result = frappe.db.sql(''' select w.name from `tab{0}` w 
						where 1=1 {1}'''
					.format(applied_filters.get('application_type'),query_filters), as_dict=1)
		
		return [frappe.get_doc(applied_filters.get('application_type'), res.name) for res in result]



@frappe.whitelist()
def workflow_approval(data, action):
    data = json.loads(data)
    application_type = data.get('application_type')
    application_number1 = data.get('application_number1')
    remark = data.get('action_remark')
    attachment = data.get('attachment_action')
    
    missing_fields = []
    
    if not application_type:
        missing_fields.append("Application Type")
    
    if not application_number1:
        missing_fields.append("Application Number")
    
    if not remark:
        missing_fields.append("Remark")
    
    if not attachment:
        missing_fields.append("Attachment")
    
    if missing_fields:
        frappe.throw(f"The following fields are required: {', '.join(missing_fields)}.")

    doc_ = frappe.get_doc(application_type, application_number1)
    

    doc_.append(
        "approval_attachment",
        {
            "action_by": frappe.session.user,
            "remark": remark,
            "submittedcomment_datetime": now(),
            "verification_type": doc_.workflow_state,
            "status": action,
            "attachment": attachment,
        },
    )
    
    doc_.save()
    frappe.db.commit()
    meta = frappe.get_doc(application_type, application_number1).as_dict()
    return apply_workflow(meta, action)
