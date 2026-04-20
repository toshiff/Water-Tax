import frappe
from frappe import _
import json


@frappe.whitelist()
def search_applications(**kwargs):
    if isinstance(kwargs, dict):
        kwargs = frappe._dict(kwargs)

    application_type_to_function = {
        "New Connection": get_details_for_new_connection,
        "Reconnection": get_details_for_reconnection,
        "Disconnection": get_details_for_disconnection,
        "NOC":get_details_for_noc,
    }
    func = application_type_to_function.get(kwargs.get("application_type"))
    if func:
        return func(**kwargs)
    else:
        frappe.throw(_("Invalid application type"))


@frappe.whitelist()
def get_application_details(application_no):
    if not application_no:
        frappe.throw(_("Application number is required"))
    doctypes = [
        "Water Connection",
        "Water Reconnection",
        "Water Disconnection",
        "Water Charges Apply for NOC",
    ]
    for doctype in doctypes:
        if frappe.db.exists(doctype, application_no):
            return frappe.get_doc(doctype, application_no)
    frappe.throw(
        _("No details found for application number {0}").format(application_no)
    )


@frappe.whitelist()
def get_details_for_new_connection(**filters):
    conditions = []
    details_fields = ["name", "ward", "zone", "colony"]
    owner_details_fields = ["mobile_number"]
    
    
    user_permission = frappe.db.get_list('User Permission', filters={
        'user': frappe.session.user,
        'allow': 'ULB'
    }, fields=['for_value'])
        
    if user_permission:
        ulb_condition = f"tpr.ulb = '{user_permission[0].for_value}'"
    else:
        ulb_condition = ""

    for field, value in filters.items():
        if value:
            if field == "application_no":
                conditions.append(f"tpr.name = '{value}'")
            if field == "status":
                conditions.append(f"tpr.workflow_state = '{value}'")
            if field in details_fields:
                conditions.append(f"tpr.{field} = '{value}'")
            elif field in owner_details_fields:
                conditions.append(f"pod.{field} = '{value}'")
            elif field == "from_date":
                conditions.append(f"date(tpr.creation) >= '{value}'")
            elif field == "to_date":
                conditions.append(f"date(tpr.creation) <= '{value}'")

    condition_str = " AND ".join(conditions) if conditions else "tpr.docstatus = 0"
    
    if ulb_condition:
            condition_str = f"{ulb_condition} AND {condition_str}"

    results = frappe.db.sql(
        f"""
        SELECT
            tpr.workflow_state as status,
            tpr.name AS application_no,
            tpr.zone,
            tpr.ward,
            tpr.colony_name as colony,
            tpr.property,
            pod.mobile_number,
            pod.applicant_name_english as consumer_name,
            date(tpr.creation) as created_on,
            tpr.owner as applied_by,
            CASE WHEN tpr.workflow_state = 'Approved' THEN date(tpr.modified) ELSE NULL END as approved_on,
            CASE WHEN tpr.workflow_state = 'Approved' THEN tpr.modified_by ELSE NULL END as approved_by
        FROM `tabWater Connection` tpr
        LEFT JOIN `tabWater Applicant Details` pod ON tpr.name = pod.parent
        WHERE 1=1 and {condition_str}
    """,
        as_dict=True,
    )
    for result in results:
        result["application_type"] = "New Connection"
        # Fetch ward_name
        result["ward"] = frappe.db.get_value("Ward", {"name": result["ward"]}, "ward_name") 
        # Fetch zone_name
        result["zone"] = frappe.db.get_value("Zone", {"name": result["zone"]}, "zone_name") 
    return results

@frappe.whitelist()
def get_details_for_reconnection(**filters):
    conditions = []
    details_fields = ["name", "ward", "zone", "colony"]
    owner_details_fields = ["mobile_number"]
    
    user_permission = frappe.db.get_list('User Permission', filters={
        'user': frappe.session.user,
        'allow': 'ULB'
    }, fields=['for_value'])
    
    if user_permission:
        ulb_condition = f"tpr.ulb = '{user_permission[0].for_value}'"
    else:
        ulb_condition = ""

    for field, value in filters.items():
        if value:
            if field == "application_no":
                conditions.append(f"tpr.name = '{value}'")
            if field == "status":
                conditions.append(f"tpr.workflow_state = '{value}'")
            if field in details_fields:
                conditions.append(f"tpr.{field} = '{value}'")
            elif field in owner_details_fields:
                conditions.append(f"pod.{field} = '{value}'")
            elif field == "from_date":
                conditions.append(f"date(tpr.creation) >= '{value}'")
            elif field == "to_date":
                conditions.append(f"date(tpr.creation) <= '{value}'")

    condition_str = " AND ".join(conditions) if conditions else "tpr.docstatus = 0"
    
    if ulb_condition:
            condition_str = f"{ulb_condition} AND {condition_str}"
            
    results = frappe.db.sql(
        f"""
		SELECT
			tpr.workflow_state as status,
			tpr.name AS application_no,
			tpr.zone,
            tpr.ward,
			tpr.colony_name as colony,
            tpr.property,
			pod.mobile_number,
            pod.applicant_name_english as consumer_name,
			date(tpr.creation) as created_on,
			tpr.owner as applied_by,
			CASE WHEN tpr.workflow_state = 'Approved' THEN date(tpr.modified) ELSE NULL END as approved_on,
			CASE WHEN tpr.workflow_state = 'Approved' THEN tpr.modified_by ELSE NULL END as approved_by
		FROM `tabWater Reconnection` tpr
		LEFT JOIN `tabWater Applicant Details` pod ON tpr.name = pod.parent
		WHERE 1=1 and {condition_str}
	""",
        as_dict=True,
    )
    for result in results:
        result["application_type"] = "Reconnection"
        result["ward"] = frappe.db.get_value("Ward", {"name": result["ward"]}, "ward_name") 
        result["zone"] = frappe.db.get_value("Zone", {"name": result["zone"]}, "zone_name") 
    return results


@frappe.whitelist()
def get_details_for_disconnection(**filters):
    conditions = []
    details_fields = ["name", "ward", "zone", "colony"]
    owner_details_fields = ["mobile_number"]
    
    user_permission = frappe.db.get_list('User Permission', filters={
        'user': frappe.session.user,
        'allow': 'ULB'
    }, fields=['for_value'])
    
    if user_permission:
        ulb_condition = f"tpr.ulb = '{user_permission[0].for_value}'"
    else:
        ulb_condition = ""

    for field, value in filters.items():
        if value:
            if field == "application_no":
                conditions.append(f"tpr.name = '{value}'")
            if field == "status":
                conditions.append(f"tpr.workflow_state = '{value}'")
            if field in details_fields:
                conditions.append(f"tpr.{field} = '{value}'")
            elif field in owner_details_fields:
                conditions.append(f"pod.{field} = '{value}'")
            elif field == "from_date":
                conditions.append(f"date(tpr.creation) >= '{value}'")
            elif field == "to_date":
                conditions.append(f"date(tpr.creation) <= '{value}'")

    condition_str = " AND ".join(conditions) if conditions else "tpr.docstatus = 0"
    
    if ulb_condition:
            condition_str = f"{ulb_condition} AND {condition_str}"

    results = frappe.db.sql(
        f"""
		SELECT 
			tpr.workflow_state as status,
			tpr.name AS application_no,
			tpr.zone,
            tpr.ward,
			tpr.colony_name as colony,
            tpr.consumer_name,
            tpr.property_id as property,
			tpr.mobile_number,
			date(tpr.creation) as created_on,
			tpr.owner as applied_by,
			CASE WHEN tpr.workflow_state = 'Approved' THEN date(tpr.modified) ELSE NULL END as approved_on,
			CASE WHEN tpr.workflow_state = 'Approved' THEN tpr.modified_by ELSE NULL END as approved_by
		FROM `tabWater Disconnection` tpr
		WHERE 1=1 and {condition_str}
	""",
        as_dict=True,
    )
    for result in results:
        result["application_type"] = "Disconnection"
        result["ward"] = frappe.db.get_value("Ward", {"name": result["ward"]}, "ward_name") 
        result["zone"] = frappe.db.get_value("Zone", {"name": result["zone"]}, "zone_name") 
    return results


@frappe.whitelist()
def get_details_for_noc(**filters):
    conditions = []
    details_fields = ["name", "ward", "zone", "colony", "mobile_number"]
    
    user_permission = frappe.db.get_list('User Permission', filters={
        'user': frappe.session.user,
        'allow': 'ULB'
    }, fields=['for_value'])
    
    if user_permission:
        ulb_condition = f"tpr.ulb = '{user_permission[0].for_value}'"
    else:
        ulb_condition = ""

    for field, value in filters.items():
        if value:
            if field == "application_no":
                conditions.append(f"tpr.name = '{value}'")
            if field == "status":
                conditions.append(f"tpr.workflow_state = '{value}'")
            if field in details_fields:
                conditions.append(f"tpr.{field} = '{value}'")
            elif field == "from_date":
                conditions.append(f"date(tpr.creation) >= '{value}'")
            elif field == "to_date":
                conditions.append(f"date(tpr.creation) <= '{value}'")

    condition_str = " AND ".join(conditions) if conditions else "tpr.docstatus = 0"
    
    if ulb_condition:
        condition_str = f"{ulb_condition} AND {condition_str}"

    results = frappe.db.sql(
        f"""
        SELECT 
            tpr.workflow_state as status,
            tpr.name AS application_no,
            tpr.zone,
            tpr.ward,
            tpr.colony_name as colony,
            tpr.property_id as property,
            tpr.consumer_name,
            tpr.mobile_number,
            date(tpr.creation) as created_on,
            tpr.owner as applied_by,
            CASE WHEN tpr.workflow_state = 'Approved' THEN date(tpr.modified) ELSE NULL END as approved_on,
            CASE WHEN tpr.workflow_state = 'Approved' THEN tpr.modified_by ELSE NULL END as approved_by
        FROM `tabWater Charges Apply for NOC` tpr
        WHERE 1=1 and {condition_str}
    """,
        as_dict=True,
    )
    for result in results:
        result["application_type"] = "NOC"
        result["ward"] = frappe.db.get_value("Ward", {"name": result["ward"]}, "ward_name") 
        result["zone"] = frappe.db.get_value("Zone", {"name": result["zone"]}, "zone_name") 
    return results
