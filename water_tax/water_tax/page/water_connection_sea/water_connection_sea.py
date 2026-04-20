import frappe
import json

@frappe.whitelist()
def get_property_details(page=1, page_size=20, **filters):
	page = int(page)
	page_size = int(page_size)

	property_fields = ['ulb_city_code','name', 'old_property_id', 'ward_no', 'house_no', 'zone', 'colony']
	owner_details_fields = ['samagarh_id', 'mobile_no']

	property_conditions = {}
	owner_conditions = {}

	for field, value in filters.items():
		if value:
			if field in property_fields:
				property_conditions[field] = value
			elif field in owner_details_fields:
				owner_conditions[field] = value

	start = (page - 1) * page_size

	properties = frappe.get_list(
		'Property',
		fields=[
            'ulb_city_code',
			'name',
			'old_property_id',
			'ward_no',
			'zone',
            'house_no',
            'colony'
		],
		filters=property_conditions,
		limit_start=start,
		limit_page_length=page_size
	)

	if not properties:
		return {
			"results": [],
			"total_results": 0
		}

	if owner_conditions:
		owner_properties = frappe.get_all(
			'Property Owner Details',
			filters=owner_conditions,
			fields=['parent']
		)

		if not owner_properties:
			return {
				"results": [],
				"total_results": 0
			}

		owner_property_names = [op['parent'] for op in owner_properties]
		properties = [p for p in properties if p['name'] in owner_property_names]

		if not properties:
			return {
				"results": [],
				"total_results": 0
			}

	property_owner_details = frappe.get_all(
		'Property Owner Details',
		filters={
			'parent': ['in', [p['name'] for p in properties]],
			'idx': ['in', [0, 1]]
		},
		fields=[	'parent', 'owner_name', 'owner_name_in_hindi', 'father_husband_name_in_english', 'father_husband_name_in_hindi']
	)

	owner_details_lookup = {d['parent']: d for d in property_owner_details}

	for property_data in properties:
		owner_details = owner_details_lookup.get(property_data['name'])
		if owner_details:
			property_data.update(owner_details)
	
	total_results = frappe.db.count('Property', filters=property_conditions)
	# Replace ward and zone codes with their respective names
	for result in properties:
		if result.get("ward_no"):
			result["ward"] = frappe.db.get_value("Ward", {"name": result["ward_no"]}, "ward_name")
		if result.get("zone"):
			result["zone"] = frappe.db.get_value("Zone", {"name": result["zone"]}, "zone_name")


	return {
		"results": properties,
		"total_results": min(total_results, 500)
	}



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
def get_rental_details_page(page=1, page_size=20, **filters):
	page = int(page)
	page_size = int(page_size)

	rental_fields = ['ulb','name', 'name1', 'shop_ward', 'shop_zone', 'shop_colony', 'mobile_number', 'samagra_id', 'father_name', 'shop_no']
	
	rental_conditions = {}

	for field, value in filters.items():
		if value:
			if field in rental_fields:
				rental_conditions[field] = value

	start = (page - 1) * page_size

	rentals = frappe.get_list(
		'Rental',
		fields=[
            'ulb',
			'name',
            'name1',
            'father_name',
			'shop_ward',
			'shop_zone',
            'shop_colony',
            'mobile_number',
            'samagra_id',
            'shop_no'
		],
		filters=rental_conditions,
		limit_start=start,
		limit_page_length=page_size
	)

	print("rentals",rentals)

	if not rentals:
		return {
			"results": [],
			"total_results": 0
		}

	total_results = frappe.db.count('Rental', filters=rental_conditions)

	# Replace ward and zone codes with their respective names
	for result in rentals:
		if result.get("shop_ward"):
			result["shop_ward"] = frappe.db.get_value("Ward", {"name": result["shop_ward"]}, "ward_name")
		if result.get("shop_zone"):
			result["shop_zone"] = frappe.db.get_value("Zone", {"name": result["shop_zone"]}, "zone_name")
		if result.get("shop_colony"):
			result["shop_colony"] = frappe.db.get_value("Colony", {"name": result["shop_colony"]}, "colony")




	return {
		"results": rentals,
		"total_results": min(total_results, 500)
	}