import frappe
import json
from frappe.utils import cint, getdate, add_months
from water_tax.utils.water_tax_calculation import get_tax_amount_v2
from water_tax.utils.common_utils import get_ward_zone_and_colony_names_map
from frappe import _


@frappe.whitelist()
def get_pending_action():
    roles = frappe.get_roles(frappe.session.user)

    # Get user permissions for 'ULB' for the current user
    user_permission = frappe.db.get_list(
        "User Permission",
        filters={"user": frappe.session.user, "allow": "ULB"},
        fields=["for_value"],
    )

    # Initialize conditions for the different workflows
    water_conn_conditions = []
    water_reconn_conditions = []
    water_disconn_conditions = []
    water_noc_conditions = []

    if "Water Clerk" in roles:
        water_conn_conditions = [
            [
                "workflow_state",
                "in",
                [
                    "Pending",
                    "Returned",
                    "Returned L2",
                    "Demand Approved",
                    "Returned L4",
                    "Returned L5",
                    "Payment Collected",
                ],
            ]
        ]
        water_reconn_conditions = [
            [
                "workflow_state",
                "in",
                [
                    "Pending",
                    "Returned",
                    "Demand Generated",
                ],
            ]
        ]
        water_disconn_conditions = [
            [
                "workflow_state",
                "in",
                [
                    "Pending",
                    "Document Verified",
                ],
            ]
        ]
        water_noc_conditions = [
            ["workflow_state", "in", ["Payment Collected","Returned"]]
        ]

    elif "Water HOD" in roles:
        water_conn_conditions = [
            ["workflow_state", "in", ["Document Verified"]]
        ]
        water_reconn_conditions = [
            ["workflow_state", "in", ["Document Verified", "Returned L2"]]
        ]

    elif "Water CMO" in roles:
        water_conn_conditions = [
            [
                "workflow_state",
                "in",
                ["Site Inspected","Returned L3" , "Payment Approval","Approved", "Rejected"],
            ]
        ]
        water_reconn_conditions = [["workflow_state", "in", ["Payment Collected","Approved", "Rejected"]]]
        water_disconn_conditions = [["workflow_state", "in", ["Payment Collected", "Approved"]]]
        water_noc_conditions = [["workflow_state", "in", ["Payment Approval", "Approved"]]]

    def get_full_docs(doctype, conditions):
        doc_names = frappe.get_all(
            doctype, filters=conditions, pluck="name", limit=5, order_by="creation desc"
        )
        return [frappe.get_doc(doctype, name) for name in doc_names]

    water_connections = (
        get_full_docs("Water Connection", water_conn_conditions)
        if water_conn_conditions
        else []
    )
    water_reconnections = (
        get_full_docs("Water Reconnection", water_reconn_conditions)
        if water_reconn_conditions
        else []
    )
    water_disconnection = (
        get_full_docs("Water Disconnection", water_disconn_conditions)
        if water_disconn_conditions
        else []
    )
    water_noc = (
        get_full_docs("Water Charges Apply for NOC", water_noc_conditions)
        if water_noc_conditions
        else []
    )

    combined_list = (
        water_connections + water_reconnections + water_disconnection + water_noc
    )
    combined_list.sort(key=lambda x: x.creation, reverse=True)

    # Return both the user_permission and the top 5 documents
    return {"user_permission": user_permission, "pending_actions": combined_list[:5]}


@frappe.whitelist()
def get_connections(**kwargs):
    if kwargs:
        applied_filters = frappe.parse_json(kwargs)
        conditions = ""

        if applied_filters.get("ulb"):
            conditions += " and wc.ulb = {0}".format(
                frappe.db.escape(applied_filters.get("ulb"))
            )

        if applied_filters.get("water_connection"):
            conditions += " and wc.name = {0}".format(
                frappe.db.escape(applied_filters.get("water_connection"))
            )

        if applied_filters.get("disconnect"):
            conditions += " and wc.disconnect = {0}".format(
                frappe.db.escape(applied_filters.get("disconnect"))
            )

        if applied_filters.get("disconnect_in_progress"):
            conditions += " and wc.disconnect_in_progress = {0}".format(
                frappe.db.escape(applied_filters.get("disconnect_in_progress"))
            )

        if applied_filters.get("disconnection_type"):
            conditions += " and wc.disconnection_type = {0}".format(
                frappe.db.escape(applied_filters.get("disconnection_type"))
            )

        if applied_filters.get("reconnect"):
            conditions += " and wc.reconnect = {0}".format(
                frappe.db.escape(applied_filters.get("reconnect"))
            )

        if applied_filters.get("reconnect_in_progress"):
            conditions += " and wc.reconnect_in_progress = {0}".format(
                frappe.db.escape(applied_filters.get("reconnect_in_progress"))
            )

        if applied_filters.get("zone"):
            conditions += " and wc.zone = {0}".format(
                frappe.db.escape(applied_filters.get("zone"))
            )

        if applied_filters.get("ward"):
            conditions += " and wc.ward = {0}".format(
                frappe.db.escape(applied_filters.get("ward"))
            )

        if applied_filters.get("colony"):
            conditions += " and wc.colony = {0}".format(
                frappe.db.escape(applied_filters.get("colony"))
            )

        if applied_filters.get("mobile_number"):
            conditions += " and wad.mobile_number = {0}".format(
                frappe.db.escape(applied_filters.get("mobile_number"))
            )

        if applied_filters.get("samagra_id"):
            conditions += " and wad.samagra_id = {0}".format(
                frappe.db.escape(applied_filters.get("samagra_id"))
            )

        if applied_filters.get("consumer_name"):
            conditions += ' and wad.applicant_name_english like "%{0}%"'.format(
                applied_filters.get("consumer_name")
            )

        if applied_filters.get("property_id"):
            conditions += " and wc.property = {0}".format(
                frappe.db.escape(applied_filters.get("property_id"))
            )
        if applied_filters.get("rental_id"):
            conditions += " and wc.rental = {0}".format(
                frappe.db.escape(applied_filters.get("rental_id"))
            )

        if applied_filters.get("old_water_id"):
            conditions += " and wc.old_water_id = {0}".format(
                frappe.db.escape(applied_filters.get("old_water_id"))
            )

        result = frappe.db.sql(
            """ select wc.name from `tabWater` wc,
                `tabWater Applicant Details` wad
                where wad.parent = wc.name {conditions} group by wad.parent
            """.format(
                conditions=conditions if conditions else ""
            ),
            as_dict=1,
        )

        final_result = []
        for res in result:
            water_data = frappe.get_doc("Water", res.name).as_dict()

            # Fetch ward_name from the tabWard table using the ward field value
            ward_name = frappe.db.get_value(
                "Ward", {"name": water_data["ward"]}, "ward_name"
            )
            water_data["ward_name"] = (
                ward_name if ward_name else ""
            )  # Set the ward_name
            colony_name = frappe.db.get_value(
                "Colony", {"name": water_data["colony"]}, "colony"
            )
            water_data["colony_name"] = (
                colony_name if colony_name else ""
            )  # Add colony_name to water_data
            zone_names = frappe.db.get_value(
                "Zone", {"name": water_data["zone"]}, "zone_name"
            )
            water_data["zone_names"] = (
                zone_names if zone_names else ""
            )  # Add zone_names to water_data

            correction_required = frappe.get_all(
                "Master Values To Be Corrected",
                filters={
                    "reference_name": water_data["name"],
                    "new_value": ["in", ["", None]],
                },
                fields=["name", "reference_name", "new_value"],
            )

            # Add correction_required field to property data
            water_data["correction_required"] = (
                True if len(correction_required) > 0 else False
            )
            final_result.append(water_data)

        return final_result


@frappe.whitelist()
def get_connections2(
    page=1,
    page_size=20,
    additional_filters=False,
    include_disconnection=False,
    **filters,
):
    start = 0
    if page and page_size:
        page = int(page)
        page_size = int(page_size)
        start = (page - 1) * page_size
    else:
        start = None

    water_fields = [
        "ulb",
        "name",
        "ward",
        "zone",
        "colony",
        "connection_type",
        "connection_size",
        "meter_number",
        "water_usage_sub_type",
        "water_usage_type",
        "house_no_english",
        "locality_english",
        "billing_type",
        "meter_initial_reading",
        "disconnect",
        "disconnect_in_progress",
        "reconnect",
        "reconnect_in_progress",
        "rental",
        "property",
        "creation",
        "old_water_id",
    ]

    # filters management
    owner_details_fields = ["mobile_number", "samagra_id"]
    owner_conditions = {
        field: value
        for field, value in filters.items()
        if field in owner_details_fields and value
    }
    if "applicant_name_english" in filters and filters["applicant_name_english"]:
        owner_conditions["applicant_name_english"] = [
            "like",
            filters["applicant_name_english"] + "%",
        ]

    water_conditions = {
        field: value
        for field, value in filters.items()
        if field in water_fields and value
    }

    if not include_disconnection:
        water_conditions["disconnect"] = 0

    if additional_filters:
        if isinstance(additional_filters, str):
            additional_filters = json.loads(additional_filters)
        water_conditions.update(additional_filters)

    # fetching data based on filters priorty
    if owner_conditions:
        owner_conditions["parenttype"] = "Water"
        owner_details = get_owner_details_lookup(owner_conditions)
        water_ids = [detail.parent for detail in owner_details]
        water_conditions["name"] = ["in", water_ids]
        water_connections = get_water_connection(
            water_conditions, start=start, page_size=page_size
        )
    elif water_conditions:
        water_connections = get_water_connection(
            water_conditions, start=start, page_size=page_size
        )
        water_ids = [details.name for details in water_connections]
        owner_details = get_owner_details_lookup({"parent": ["in", water_ids]})
    else:
        frappe.throw(_("Please Fill mandatory details"))

    # Handling response
    if not len(water_connections) or not len(owner_details):
        return {"results": []}
    else:
        ids_for_lookup = combine_details(water_connections, owner_details)
        colony_names_lookup, ward_names_lookup, zone_names_lookup = (
            get_ward_zone_and_colony_names_map(
                ids_for_lookup.colony_ids,
                ids_for_lookup.ward_ids,
                ids_for_lookup.zone_ids,
            )
        )
        for water_data in water_connections:
            water_data["colony"] = colony_names_lookup.get(water_data["colony"], "")
            water_data["ward"] = ward_names_lookup.get(water_data["ward"], "")
            water_data["zone"] = zone_names_lookup.get(water_data["zone"], "")

            # construct address
            address = []
            if water_data.get("house_no_english", False):
                address = [water_data.house_no_english]
            if water_data.get("locality_english", False):
                address.append(water_data.locality_english)

            if water_data.get("colony", False):
                address.append(water_data.get("colony"))
            water_data["address"] = ", ".join(address) if len(address) else ""

        return {
            "results": water_connections,
        }


def combine_details(water_conns, owner_details):
    colony_ids = ward_ids = zone_ids = []
    owner_details_map = {d["parent"]: d for d in owner_details}
    for conn in water_conns:
        owner_details = owner_details_map.get(conn["name"])
        if owner_details:
            conn.update(owner_details)

        colony_ids.append(conn["colony"])
        ward_ids.append(conn["ward"])
        zone_ids.append(conn["zone"])

    # need to work this seprately
    #     correction_required = frappe.get_all('Master Values To Be Corrected', filters={
    #         'reference_name': water_data['name'],
    #         'reference_doctype': "Water",
    #         'new_value': ['in', ['', None]]
    #     })
    #     water_data['correction_required'] = True if len(correction_required) > 0 else False

    return frappe._dict(
        {"colony_ids": colony_ids, "ward_ids": ward_ids, "zone_ids": zone_ids}
    )


def get_owner_details_lookup(filters, start=None, page_size=None):
    return frappe.get_all(
        "Water Applicant Details",
        filters=filters,
        fields=[
            "parent",
            "applicant_name_english",
            "mobile_number",
            "applicant_name_hindi",
            "email_id",
            "aadhar_number",
        ],
        limit_start=start,
        limit_page_length=page_size,
    )


def get_water_connection(filters, start, page_size):
    return frappe.get_list(
        "Water",
        fields=[
            "ulb",
            "name",
            "ward",
            "zone",
            "colony",
            "connection_type",
            "connection_size",
            "water_usage_sub_type",
            "water_usage_type",
            "house_no_english",
            "locality_english",
            "disconnect",
            "city",
            "postal_code",
            "meter_number",
            "meter_initial_reading",
            "disconnect_in_progress",
            "reconnect",
            "reconnect_in_progress",
            "property",
            "creation",
            "rental",
            "old_water_id",
        ],
        filters=filters,
        limit_start=start,
        limit_page_length=page_size,
    )


@frappe.whitelist()
def get_security_deposite_data(page=1, page_size=20, **filters):

    # seprate filters for owner and connection
    if "cmd" in filters:
        del filters["cmd"]
    filters["deposit_amount"] = [">", 0]
    if "applicant_name_english" in filters:
        filters["consumer_name"] = ["like", filters["applicant_name_english"] + "%"]
        del filters["applicant_name_english"]

    filters["returned"] = 0
    # set pagination
    start = None
    if page and page_size:
        page = int(page)
        start = (page - 1) * page_size
        page_size = int(page_size)

    security_deposit = frappe.get_list(
        "Security Deposit Log",
        fields=[
            "ulb",
            "application_number",
            "ward",
            "zone",
            "colony",
            "connection_type",
            "consumer_name as applicant_name_english",
            "mobile_number",
            "connection_size",
            "usage_sub_type as water_usage_sub_type",
            "usage_type as water_usage_type",
            "property",
            "rental",
            "old_water_id",
            "water_id",
            "application_numner",
            "deposit_amount",
        ],
        filters=filters,
        limit_start=start,
        limit_page_length=page_size,
    )

    security_deposit = update_ward_zone_colony_from_record(security_deposit)

    return {
        "results": security_deposit,
    }


def update_ward_zone_colony_from_record(data):

    ward_ids = []
    colony_ids = []
    zone_ids = []

    for record in data:
        ward_ids.append(record.ward)
        zone_ids.append(record.zone)
        colony_ids.append(record.colony)

    colony_names_lookup, ward_names_lookup, zone_names_lookup = (
        get_ward_zone_and_colony_names_map(colony_ids, ward_ids, zone_ids)
    )

    for record in data:
        record["colony"] = colony_names_lookup.get(record["colony"], "")
        record["ward"] = ward_names_lookup.get(record["ward"], "")
        record["zone"] = zone_names_lookup.get(record["zone"], "")

    return data


def get_arrear_and_current_amount(tax_data):
    current_fees = 0
    current_penalty = 0
    arrear_fees = 0
    arrear_penalty = 0

    current_amt_data = tax_data.get("current_fees_data", [])
    arrear_amt_data = tax_data.get("arrears_fees_data", [])

    if len(current_amt_data):
        current_fees = [
            data.total_amount for data in current_amt_data if data["type"] == "Fees"
        ]
        current_fees = current_fees[0] if len(current_fees) else 0

        current_penalty = [
            data.total_amount for data in current_amt_data if data["type"] == "Penalty"
        ]
        current_penalty = current_penalty[0] if len(current_penalty) else 0

    if len(arrear_amt_data):
        arrear_fees = [
            data.total_amount for data in arrear_amt_data if data["type"] == "Fees"
        ]
        arrear_fees = arrear_fees[0] if len(arrear_fees) else 0

        arrear_penalty = [
            data.total_amount for data in arrear_amt_data if data["type"] == "Penalty"
        ]
        arrear_penalty = arrear_penalty[0] if len(arrear_penalty) else 0

    return {
        "fees": current_fees,
        "penalty": current_penalty,
        "a_fees": arrear_fees,
        "a_penalty": arrear_penalty,
    }


@frappe.whitelist()
def get_water_connection_by_additional_filters(filters):
    if isinstance(filters, str):
        filters = json.loads(filters)
    connections = frappe.get_all("Water Connection", filters=filters, fields=["name"])
    if not len(connections) >= 1:
        return False
    result = []
    for row in connections:
        connection_doc = frappe.get_doc("Water Connection", row.name)
        result.append(connection_doc)
    return result


def get_cash_desk_amount(water_id):
    cash_desk = frappe.new_doc("Water Tax Cash Desk")
    cash_desk.water_connection = water_id
    cash_desk.get_water_details()
    return {
        "total_payable": cash_desk.total_payable,
        "total_current_amount_arrear": cash_desk.total_current_amount_arrear,
        "fees_amount_arrear": cash_desk.fees_amount_arrear,
        "penalty_arrear": cash_desk.penalty_arrear,
        "total_current_amount": cash_desk.total_current_amount,
        "fees_amount": cash_desk.fees_amount,
        "penalty": cash_desk.penalty,
    }


@frappe.whitelist()
def get_combined_action_counts():
    result = {}
    roles = frappe.get_roles(frappe.session.user)
    logged_in_user = frappe.session.user
    register_states = get_states_based_on_role(roles)
    if register_states:
        if (
            logged_in_user == "Administrator"
            or "Water CMO"
            or "Water HOD"
            or "Water Clerk" in roles
        ):
            counts = fetch_admin_combined_counts(register_states)
            if "user_actions" in counts:
                user_actions = counts["user_actions"]
                filtered_counts = {
                    state: (
                        user_actions.get(state, 0)
                        if state not in ["Pending", "Document Verified"]
                        and user_actions.get(state, 0) >= 1
                        else user_actions.get(state, 0)
                    )
                    for state in register_states
                }
                for state in ["Pending", "Document Verified"]:
                    if state in register_states:
                        filtered_counts[state] = user_actions.get(state, 0)

                counts["user_actions"] = filtered_counts
        result = {state: counts.get(state, 0) for state in register_states}
        if "user_actions" in counts:
            result.update(counts["user_actions"])
    return result


def get_states_based_on_role(roles):
    """Determine workflow states to count based on the user's roles."""
    if "System Manager" in roles and frappe.session.user == "Administrator":
        return [
            "Pending",
            "Returned",
            "Document Verified",
            "Site Inspected",
            "Demand Approved",
            "Payment Collected",
            "Payment Approval",
            "Approved",
            "Demand Generated",
            "Returned L2",
            "Returned L3",
            "Returned L4",
            "Returned L5",
            "Rejected",
        ]
    if "Water Clerk" in roles:
        return [
            "Pending",
            "Returned",
            "Document Verified",
            "Demand Approved",
            "Demand Generated",
            "Payment Collected",
            "Returned L2",
            "Returned L4",
            "Returned L5",
        ]
    elif "Water HOD" in roles:
        return ["Document Verified","Returned L2"]
    elif "Water CMO" in roles:
        return [
            "Site Inspected",
            "Payment Approval",
            "Approved",
            "Returned L3",
            "Rejected",
            "Payment Collected"
        ]
    else:
        return []


def fetch_admin_combined_counts(states):
    """Fetch counts based on workflow state for the Administrator."""
    doc_types = [
        "Water Connection",
        "Water Disconnection",
        "Water Reconnection",
        "Water Charges Apply for NOC",
    ]

    admin_counts = {}
    for doctype in doc_types:
        counts = frappe.get_list(
            doctype,
            filters={"workflow_state": ["in", states]},
            fields=["workflow_state", "count(name) as state_count"],
            group_by="workflow_state",
        )
        for row in counts:
            state = row["workflow_state"]
            admin_counts[state] = admin_counts.get(state, 0) + cint(row["state_count"])

    return admin_counts
