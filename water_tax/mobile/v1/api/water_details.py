import frappe
from water_tax.mobile.v1.api_utils import (
    gen_response,
    enp_validate,
    exception_handel,
    remove_default_fields,
)
from frappe.utils import now, getdate
from frappe.model.workflow import apply_workflow
from frappe.handler import upload_file
from datetime import datetime, timedelta


# API to fetch water action items for ULB(accoding to user roles)
@frappe.whitelist()
@enp_validate(methods=["GET"])
def get_water_connections():
    try:
        roles = frappe.get_roles(frappe.session.user)
        if "Water Clerk" in roles:
            # water_connection_conditions = [["workflow_state", "=", "Pending"]]
            water_connections = frappe.get_all(
                "Water Connection",
                # filters=water_connection_conditions,
                fields=[
                    "'' as 'applicant_name'",
                    "name",
                    "creation",
                    "'New Application' as doctype",
                    "workflow_state",
                    "application_number",
                    "house_no_english",
                    "locality_english",
                    "ward",
                    "zone",
                    "colony",
                    "city",
                    "postal_code",
                ],
                order_by="creation desc",
            )
            for wconn in water_connections:
                water_doc = frappe.get_doc("Water Connection", wconn.name)
                if len(water_doc.details_of_applicant) >= 1:
                    wconn["applicant_name"] = water_doc.details_of_applicant[
                        0
                    ].applicant_name_english
                else:
                    wconn["applicant_name"] = ""
            return gen_response(
                200, "Water Connection Details Get Successfully", water_connections
            )
        else:
            return gen_response(200, "Water Connection Details Get Successfully", [])
    except Exception as e:
        return exception_handel(e)

# API to fetch water connection doc details
@frappe.whitelist()
@enp_validate(methods=["GET"])
def get_water_connection_details(application_id=None):
    try:
        roles = frappe.get_roles(frappe.session.user)
        if "Water Clerk" in roles:
            if not application_id:
                return gen_response(400, "Application ID is required", {})

            water_connection_doc = frappe.get_doc("Water Connection", application_id)
            if not water_connection_doc:
                return gen_response(404, "Water Connection Details not found", {})

            applicants_details = []
            for applicant in water_connection_doc.details_of_applicant:
                applicants_details.append(
                    {
                        "applicant_name": applicant.applicant_name_english,
                        "father_name": applicant.father_husband_name_english,
                        "mobile_number": applicant.mobile_number,
                        "email_id": applicant.email_id,
                        "samagra_id": applicant.samagra_id,
                        "aadhar_number": applicant.aadhar_number,
                    }
                )

            response = {
                "Details Of Applicants": applicants_details,
                "Address Details": {
                    "house_no": water_connection_doc.house_no_english,
                    "locality": water_connection_doc.locality_english,
                    "ward": water_connection_doc.ward,
                    "zone": water_connection_doc.zone,
                    "colony": water_connection_doc.colony,
                    "city": water_connection_doc.city,
                    "postal_code": water_connection_doc.postal_code,
                },
                "Usage and Attachment": {
                    "property_type": water_connection_doc.property_type,
                    "connection_type": water_connection_doc.connection_type,
                    "usage_type": water_connection_doc.water_usage_type,
                    "usage_sub_type": water_connection_doc.water_usage_sub_type,
                    "billing_type": water_connection_doc.billing_type,
                    "connection_size": water_connection_doc.connection_size,
                    "rate": water_connection_doc.rate,
                    "property_tax_receipt": (
                        frappe.utils.get_url()
                        + water_connection_doc.property_tax_receipt
                        if water_connection_doc.property_tax_receipt
                        else ""
                    ),
                    "upload_site_plan_from_plumber": (
                        frappe.utils.get_url()
                        + water_connection_doc.upload_site_plan_from_plumber
                        if water_connection_doc.upload_site_plan_from_plumber
                        else ""
                    ),
                    "id_proof": (
                        frappe.utils.get_url() + water_connection_doc.id_proof
                        if water_connection_doc.id_proof
                        else ""
                    ),
                    "other": (
                        frappe.utils.get_url() + water_connection_doc.other
                        if water_connection_doc.other
                        else ""
                    ),
                },
            }

            return gen_response(
                200,
                "Water Connection Details Get Successfully",
                response,
            )
        else:
            return gen_response(200, "Water Connection Details Get Successfully", [])
    except Exception as e:
        return exception_handel(e)

# API to update connection application status
@frappe.whitelist()
@enp_validate(methods=["POST"])
def update_water_connection_status(**data):
    try:
        # Role and field mapping for various statuses
        role_status_map = {
            "Document Verified": {
                "role": "Water Connection Reviewer",
                "fields": [
                    "property_type",
                    "connection_type",
                    "water_usage_type",
                    "water_usage_sub_type",
                    "billing_type",
                    "connection_size",
                    "security_deposit",
                    "new_connection_charges",
                    "meter_charges",
                    "installation_charges",
                    "meterial_charges",
                    "road_cutting_charges",
                    "illegal_colony_development_charges",
                    "labor_charges",
                    "other_charges",
                ],
            },
            "Site Verified": {"role": "Water Connection Approver L1"},
            "Payment Collected": {"role": "Water Connection Approver L2"},
            "Approved": {"role": "Water Connection Approver"},
        }

        # Validate essential fields
        missing_params = [
            param
            for param in ["application_id", "status", "notes"]
            if not data.get(param)
        ]
        if missing_params:
            return gen_response(
                400, f"Missing required parameters: {', '.join(missing_params)}", {}
            )

        # Fetch current workflow state of the application
        current_status = frappe.db.get_value(
            "Water Connection", data.get("application_id"), "workflow_state"
        )
        role_info = role_status_map.get(current_status)

        # Check user role permissions and required fields for status
        if role_info:
            if role_info.get("role") not in frappe.get_roles(frappe.session.user):
                return gen_response(
                    403,
                    f"Only {role_info['role']} can update status to {data.get('status')}",
                    {},
                )

            if "fields" in role_info:
                missing_params.extend(
                    [field for field in role_info["fields"] if not data.get(field)]
                )

        if missing_params:
            return gen_response(
                400, f"Missing required parameters: {', '.join(missing_params)}", {}
            )

        # Fetch Water Connection document
        water_connection_doc = frappe.get_doc(
            "Water Connection", data.get("application_id")
        )

        # Update document fields for "Document Verified" status
        if current_status == "Document Verified":
            for field in role_info["fields"]:
                if data.get(field):
                    water_connection_doc.set(field, data.get(field))

        # Handle file upload
        file_url = ""
        if "file" in frappe.request.files:
            file = upload_file()
            file.attached_to_doctype = water_connection_doc.doctype
            file.attached_to_name = water_connection_doc.name
            file.save(ignore_permissions=True)
            frappe.db.commit()
            file_url = file.file_url

        # Add notes and attachment
        water_connection_doc.append(
            "approval_attachment",
            {
                "action_by": frappe.session.user,
                "remark": data.get("notes"),
                "submittedcomment_datetime": now(),
                "status": data.get("status"),
                "attachment": file_url,
            },
        )

        # Save and apply workflow
        water_connection_doc.save(ignore_permissions=True)
        apply_workflow(water_connection_doc, data.get("status"))

        return gen_response(200, "Water Connection Details Updated Successfully", [])
    except Exception as e:
        return exception_handel(e)


# API to fetch water connection demand details
@frappe.whitelist()
@enp_validate(methods=["GET"])
def get_water_connection_demand(application_id=None):
    try:
        roles = frappe.get_roles(frappe.session.user)
        if "Water Clerk" in roles: # Water Accountant
            if not application_id:
                return gen_response(400, "Application ID is required", {})

            water_connection_doc = frappe.get_doc("Water Connection", application_id)
            if not water_connection_doc:
                return gen_response(404, "Connection Demand not found", {})

            response = {
                "New Connection Demand": {
                    "security_deposit": water_connection_doc.security_deposit,
                    "new_connection_charges": water_connection_doc.new_connection_charges,
                    "meter_charges": water_connection_doc.meter_charges,
                    "installation_charges": water_connection_doc.installation_charges,
                    "meterial_charges": water_connection_doc.meterial_charges,
                    "road_cutting_charges": water_connection_doc.road_cutting_charges,
                    "illegal_colony_development_charges": water_connection_doc.illegal_colony_development_charges,
                    "labor_charges": water_connection_doc.labor_charges,
                    "other_charges": water_connection_doc.other_charges,
                    "total_charges": water_connection_doc.total_charges,
                }
            }
            return gen_response(
                200,
                "Connection Demand Get Successfully",
                response,
            )
        else:
            return gen_response(200, "Connection Demand Get Successfully", [])
    except Exception as e:
        return exception_handel(e)
