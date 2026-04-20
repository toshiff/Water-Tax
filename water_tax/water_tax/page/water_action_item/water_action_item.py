import frappe
from frappe import _
from water_tax.utils.common_utils import water_error_log
from enp_integration.emudra import emudra_verification


@frappe.whitelist()
def search_applications(**kwargs):
    if isinstance(kwargs, dict):
        kwargs = frappe._dict(kwargs)

    if not kwargs.get("ulb"):
        frappe.throw(_("ULB is required for search application"))
    func = role_conditions = None
    roles = frappe.get_roles(frappe.session.user)

    doctype_mapping = {
        "New Connection": {
            "method": get_new_connection_applications,
            "role_conditions": get_new_connection_role_conditions(roles)
        },
        "Reconnection": {
            "method": get_reconnection_applications,
            "role_conditions": get_reconnection_role_conditions(roles)
        },
        "Disconnection": {
            "method": get_disconnection_applications,
            "role_conditions": get_disconnection_role_conditions(roles)
        },
        "NOC": {
            "method": get_noc_applications,
            "role_conditions": get_noc_role_conditions(roles)},
    }

    mapping_data = doctype_mapping.get(kwargs.get("application_type"))

    if mapping_data:
        func = mapping_data.get("method")
        role_conditions = mapping_data.get("role_conditions", role_conditions)

    if func and role_conditions:
        return func(role_conditions=role_conditions, **kwargs)
    else:
        frappe.throw(_("Invalid application type"))

def get_new_connection_role_conditions(roles):
    conditions = {
        "Water Clerk": [
            "Pending",
            "Returned",
            "Returned L2",
            "Demand Approved",
            "Returned L4",
            "Returned L5",
            "Payment Collected",
            
        ],
        "Water HOD": ["Document Verified"],
        "Water CMO": ["Site Inspected","Returned L3" , "Payment Approval","Approved", "Rejected"],
    }

    matched_conditions = set()
    for role in roles:
        matched_conditions.update(conditions.get(role, []))
    return list(matched_conditions)

def get_reconnection_role_conditions(roles):
    conditions = {
        "Water Clerk": [
            "Pending",
            "Returned",
            "Demand Generated",
        ],
        "Water HOD": ["Document Verified", "Returned L2"],
        "Water CMO": ["Payment Collected","Approved", "Rejected"],
    }

    matched_conditions = set()
    for role in roles:
        matched_conditions.update(conditions.get(role, []))
    return list(matched_conditions)

def get_disconnection_role_conditions(roles):
    conditions = {
        "Water Clerk": [
            "Pending",
            "Document Verified",
        ],
        "Water CMO": ["Payment Collected", "Approved"]
    }

    matched_conditions = set()
    for role in roles:
        matched_conditions.update(conditions.get(role, []))
    return list(matched_conditions)

def get_noc_role_conditions(roles):
    conditions = {
        "Water Clerk": [
            "Payment Collected",
            "Returned"
        ],
        "Water CMO": ["Payment Approval", "Approved"]
    }

    matched_conditions = set()
    for role in roles:
        matched_conditions.update(conditions.get(role, []))
    return list(matched_conditions)


def get_new_connection_applications(role_conditions, **filters):
    conditions = []
    query_params = []
    water_connection_fields = ["zone", "ward", "colony", "workflow_state", "ulb"]
    water_applicant_details = ["mobile_number",'applicant_name_english']

    if filters.get("from_date") and filters.get("to_date"):
        if filters.get("to_date") < filters.get("from_date"):
            frappe.throw(_("To Date cannot be earlier than From Date."))
        conditions.append("date(WC.creation) BETWEEN %s AND %s")
        query_params.extend([filters.get("from_date"), filters.get("to_date")])

    if role_conditions:
        conditions.append("WC.workflow_state IN %s")
        query_params.append(tuple(role_conditions))

    for field, value in filters.items():
        if value:
            if field in water_connection_fields:
                conditions.append(f"WC.{field} = %s")
                query_params.append(value)
            elif field == "application_number":
                conditions.append("WC.name = %s")
                query_params.append(value)
            elif field in water_applicant_details:
                conditions.append(f"wad.{field} = %s")
                query_params.append(value)

    condition_str = " AND ".join(conditions) if conditions else "WC.docstatus = 0"

    results = frappe.db.sql(
        f"""
        SELECT 
            'New Connection' AS application_type,
            WC.workflow_state AS status,
            WC.name AS application_number,
            WC.zone,
            WC.colony_name,
            WC.ward,
            wad.mobile_number,
            wad.applicant_name_english as consumer_name,
            date(WC.creation) AS submitted_on,
            WC.owner AS applied_by,
            WC.certificate_url,
            WC.esigned_cerificate_url,
            "Water Connection" as doctype,
            CASE WHEN WC.workflow_state = 'Approved' THEN date(WC.modified) ELSE NULL END AS approved_on, 
            CASE WHEN WC.workflow_state = 'Approved' THEN WC.modified_by ELSE NULL END AS approved_by,
            CASE WHEN WC.workflow_state = 'Approved' THEN WC.is_digitally_signed ELSE NULL END AS is_digitally_signed
        FROM `tabWater Connection` WC
        LEFT JOIN `tabWater Applicant Details` wad ON WC.name = wad.parent
        WHERE {condition_str}
        ORDER BY WC.creation DESC  -- Sort by creation date, latest first
        """,
        tuple(query_params),
        as_dict=True,
    )
    #fetch ward_zone name
    for result in results:
        result["ward"] = frappe.db.get_value("Ward", {"name": result["ward"]}, "ward_name") 
        result["zone"] = frappe.db.get_value("Zone", {"name": result["zone"]}, "zone_name") 

    return results




def get_reconnection_applications(role_conditions, **filters):
    conditions = []
    query_params = []
    water_reconnection_fields = ["zone", "ward", "colony", "workflow_state", "ulb"]
    water_applicant_details = ["mobile_number"]

    if filters.get("from_date") and filters.get("to_date"):
        if filters.get("to_date") < filters.get("from_date"):
            frappe.throw(_("To Date cannot be earlier than From Date."))
        conditions.append("date(WR.creation) BETWEEN %s AND %s")
        query_params.extend([filters.get("from_date"), filters.get("to_date")])

    if role_conditions:
        conditions.append("WR.workflow_state IN %s")
        query_params.append(tuple(role_conditions))

    for field, value in filters.items():
        if value:
            if field in water_reconnection_fields:
                conditions.append(f"WR.{field} = %s")
                query_params.append(value)
            elif field == "application_number":
                conditions.append("WR.name = %s")
                query_params.append(value)
            elif field in water_applicant_details:
                conditions.append(f"wad.{field} = %s")
                query_params.append(value)

    condition_str = " AND ".join(conditions) if conditions else "WR.docstatus = 0"

    results = frappe.db.sql(
        f"""
        SELECT 
            'Reconnection' AS application_type,
            WR.workflow_state AS status,
            WR.name AS application_number,
            WR.zone,
            WR.colony_name,
            WR.ward,
            wad.mobile_number,
            wad.applicant_name_english as consumer_name,
            date(WR.creation) AS submitted_on,
            WR.owner AS applied_by,
            "Water Reconnection" as doctype,
            CASE WHEN WR.workflow_state = 'Approved' THEN date(WR.modified) ELSE NULL END AS approved_on, 
            CASE WHEN WR.workflow_state = 'Approved' THEN WR.modified_by ELSE NULL END AS approved_by
        FROM `tabWater Reconnection` WR
        LEFT JOIN `tabWater Applicant Details` wad ON WR.name = wad.parent
        WHERE {condition_str}
        ORDER BY WR.creation DESC  -- Sort by creation date, latest first
        """,
        tuple(query_params),
        as_dict=True,
    )
    
     #fetch ward_zone name
    for result in results:
        result["ward"] = frappe.db.get_value("Ward", {"name": result["ward"]}, "ward_name") 
        result["zone"] = frappe.db.get_value("Zone", {"name": result["zone"]}, "zone_name") 

    return results

def get_noc_applications(role_conditions, **filters):
    conditions = []
    query_params = []
    water_noc_fields = [
        "zone",
        "ward",
        "colony",
        "workflow_state",
        "ulb",
        "mobile_number",
    ]

    if filters.get("from_date") and filters.get("to_date"):
        if filters.get("to_date") < filters.get("from_date"):
            frappe.throw(_("To Date cannot be earlier than From Date."))
        conditions.append("date(WNOC.creation) BETWEEN %s AND %s")
        query_params.extend([filters.get("from_date"), filters.get("to_date")])

    if role_conditions:
        conditions.append("WNOC.workflow_state IN %s")
        query_params.append(tuple(role_conditions))

    for field, value in filters.items():
        if value:
            if field in water_noc_fields:
                conditions.append(f"WNOC.{field} = %s")
                query_params.append(value)
            elif field == "application_number":
                conditions.append("WNOC.name = %s")
                query_params.append(value)

    condition_str = " AND ".join(conditions) if conditions else "WNOC.docstatus = 0"


    query = f"""
        SELECT 
            'NOC' AS application_type,
            "Water Charges Apply for NOC" as doctype,
            WNOC.workflow_state AS status,
            WNOC.name AS application_number,
            WNOC.zone,
            WNOC.colony_name,
            WNOC.ward,
            WNOC.consumer_name,
            WNOC.mobile_number,
            date(WNOC.creation) AS submitted_on,
            WNOC.owner AS applied_by,
            WNOC.certificate_url,
            WNOC.esigned_cerificate_url,
            CASE WHEN WNOC.workflow_state = 'Approved' THEN date(WNOC.modified) ELSE NULL END as approved_on,
            CASE WHEN WNOC.workflow_state = 'Approved' THEN WNOC.modified_by ELSE NULL END as approved_by,
            CASE WHEN WNOC.workflow_state = 'Approved' THEN WNOC.is_digitally_signed ELSE NULL END AS is_digitally_signed
        FROM `tabWater Charges Apply for NOC` WNOC
        WHERE {condition_str}
        ORDER BY WNOC.creation DESC
    """

    results = frappe.db.sql(query, tuple(query_params), as_dict=True)
    return results


def get_disconnection_applications(role_conditions, **filters):
    conditions = []
    query_params = []
    water_disconnection_fields = [
        "zone",
        "ward",
        "colony",
        "workflow_state",
        "ulb",
        "mobile_number",
    ]

    if filters.get("from_date") and filters.get("to_date"):
        if filters.get("to_date") < filters.get("from_date"):
            frappe.throw(_("To Date cannot be earlier than From Date."))
        conditions.append("date(WD.creation) BETWEEN %s AND %s")
        query_params.extend([filters.get("from_date"), filters.get("to_date")])

    if role_conditions:
        conditions.append("WD.workflow_state IN %s")
        query_params.append(tuple(role_conditions))

    for field, value in filters.items():
        if value:
            if field in water_disconnection_fields:
                conditions.append(f"WD.{field} = %s")
                query_params.append(value)
            elif field == "application_number":
                conditions.append("WD.name = %s")
                query_params.append(value)

    condition_str = " AND ".join(conditions) if conditions else "WD.docstatus = 0"

    results = frappe.db.sql(
        f"""
        SELECT 
            'Disconnection' AS application_type,
            "Water Disconnection" as doctype,
            WD.workflow_state AS status,
            WD.name AS application_number,
            WD.zone,
            WD.colony_name,
            WD.ward,
            WD.consumer_name,
            WD.mobile_number,
            date(WD.creation) AS submitted_on,
            WD.owner AS applied_by,
            WD.certificate_url,
            WD.esigned_cerificate_url,
            CASE WHEN WD.workflow_state = 'Approved' THEN date(WD.modified) ELSE NULL END AS approved_on, 
            CASE WHEN WD.workflow_state = 'Approved' THEN WD.modified_by ELSE NULL END AS approved_by,
            CASE WHEN WD.workflow_state = 'Approved' THEN WD.is_digitally_signed ELSE NULL END AS is_digitally_signed
        FROM `tabWater Disconnection` WD
        WHERE {condition_str}
        ORDER BY WD.creation DESC  -- Sort by creation date, latest first
        """,
        tuple(query_params),
        as_dict=True,
    )
    for result in results:
        # Fetch ward_name
        result["ward"] = frappe.db.get_value("Ward", {"name": result["ward"]}, "ward_name") 
        # Fetch zone_name
        result["zone"] = frappe.db.get_value("Zone", {"name": result["zone"]}, "zone_name") 

    return results

@frappe.whitelist()
def sign_document_digitally(docname, doctype, ulb):
    try:
        water_doc = frappe.get_doc(doctype, {"name":docname, "workflow_state": "Approved"})
        if water_doc:
            e_sign_url=emudra_verification(water_doc.ulb, water_doc.doctype, water_doc.name, "certificate_url")
            return e_sign_url, water_doc.name
    except Exception as e:
        water_error_log("sign_document_digitally", frappe.get_traceback(), docname, ulb, docname)
        frappe.msgprint(_("Digital Signature Failed"))

@frappe.whitelist()
def update_digital_sign(docname, doctype, ulb, e_sign_url):
    try:
        water_doc = frappe.get_doc(doctype, {"name":docname})
        water_doc.is_digitally_signed = 1
        water_doc.esigned_cerificate_url = e_sign_url
        water_doc.flags.ignore_permissions = True
        water_doc.save()
        frappe.db.commit()
        return water_doc.esigned_cerificate_url

    except Exception as e:
        water_error_log("update_digital_sign", frappe.get_traceback(), docname, ulb, docname)
        frappe.msgprint(_("Digital Signature Failed"))

