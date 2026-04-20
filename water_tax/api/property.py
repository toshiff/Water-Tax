import frappe
import json

@frappe.whitelist()
def get_property_details(**kwargs):
    if not kwargs:
        return []

    applied_filters = frappe.parse_json(kwargs)
    query_filters = []

    field_mapping = {
        "zone": "p.zone",
        "ward": "p.ward_no",
        "property_id": "p.name",
        "old_id": "p.old_property_id",
        "colony": "p.colony",
        "mobile_no": "p_own.mobile_no",
        "samagra_id": "p_own.samagarh_id",
        "ulb": "p.ulb_city_code",
    }
    for field, db_field in field_mapping.items():
        if applied_filters.get(field):
            query_filters.append(
                "{0} = {1}".format(db_field, frappe.db.escape(applied_filters[field]))
            )

    query_filters_str = " AND ".join(query_filters)
    join_clause = (
        "LEFT JOIN `tabProperty Owner Details` p_own ON p_own.parent = p.name"
        if applied_filters.get("mobile_no") or applied_filters.get("samagra_id")
        else ""
    )
    sql_query = """
        SELECT p.name 
        FROM `tabProperty` p
        {join_clause}
        WHERE 1 = 1 {filters}
    """.format(
        join_clause=join_clause,
        filters=" AND " + query_filters_str if query_filters_str else "",
    )
    result = frappe.db.sql(sql_query, as_dict=1)
    return [frappe.get_doc("Property", res.name) for res in result]




@frappe.whitelist()
def get_rental_details(**kwargs):
    if not kwargs:
        return []

    applied_filters = frappe.parse_json(kwargs)
    query_filters = []
    filter_values = []

    for field in ["zone", "ward", "rental_id", "colony", "mobile_no", "samagra_id"]:
        db_field = "name" if field == "rental_id" else field
        if applied_filters.get(field):
            query_filters.append("r.{0} = %s".format(db_field))
            filter_values.append(applied_filters[field])

    query_filters_str = " AND ".join(query_filters)

    sql_query = """
        SELECT r.name 
        FROM `tabRental` r
        WHERE 1 = 1 {filters}
    """.format(
        filters=" AND " + query_filters_str if query_filters_str else ""
    )

    result = frappe.db.sql(sql_query, tuple(filter_values), as_dict=1)

    return [frappe.get_doc("Rental", res.name) for res in result]


@frappe.whitelist()
def get_rental_details_page(**kwargs):
    if not kwargs:
        return []

    applied_filters = frappe.parse_json(kwargs)
    query_filters = []
    filter_values = []

    # Map the input argument names to the database fields
    field_mapping = {
        "zone_r": "zone",
        "ward_r": "ward",
        "rental_id": "name",  # rental_id maps directly to the name field
        "colony_r": "colony",
        "mobile_no_r": "mobile_no",
        "samagra_id_r": "samagra_id",
        "ulb": "ulb",
    }

    for input_field, db_field in field_mapping.items():
        if applied_filters.get(input_field):
            query_filters.append(f"r.{db_field} = %s")
            filter_values.append(applied_filters[input_field])

    query_filters_str = " AND ".join(query_filters)

    sql_query = f"""
        SELECT r.name 
        FROM `tabRental` r
        WHERE 1 = 1 {(' AND ' + query_filters_str) if query_filters_str else ''}
    """

    result = frappe.db.sql(sql_query, tuple(filter_values), as_dict=1)

    return [frappe.get_doc("Rental", res.name) for res in result]
