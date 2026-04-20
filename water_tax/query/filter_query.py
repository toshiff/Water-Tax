import frappe
from frappe.query_builder.functions import Concat


@frappe.whitelist()
def get_ward_filter(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("ULB Ward Zone Mapping")
    ward = frappe.qb.DocType("Ward")

    query = (
        frappe.qb.from_(ulb_mapping)
        .join(ward)
        .on(ward.name == ulb_mapping.ward)
        .select(ulb_mapping.ward.as_('value'), ward.ward_name.as_('label'))
        .distinct()
        .where(ulb_mapping.ulb == filters.ulb)
        .where(ulb_mapping.ward.like("%%%s%%" % txt))
        .limit(page_len)
        .offset(start)
    )

    return query.run()


@frappe.whitelist()
def get_ward_filter_only(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ward = frappe.qb.DocType("Ward")

    query = (
        frappe.qb.from_(ward)
        .select(ward.ward.as_('value'), ward.ward_name.as_('label'))
        .distinct()
        .where(ward.ward.like("%%%s%%" % txt))
        .limit(page_len)
        .offset(start)
    )

    return query.run()

@frappe.whitelist()
def get_ward_filter_ulb_only(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("ULB Ward Zone Mapping")
    ward = frappe.qb.DocType("Ward")

    query = (
        frappe.qb.from_(ulb_mapping)
        .join(ward)
        .on(ward.name == ulb_mapping.ward)
        .select(ulb_mapping.ward.as_('value'), ward.ward_name.as_('label'))
        .distinct()
        .where(ulb_mapping.ulb == filters.ulb)
        .where(ulb_mapping.ward.like("%%%s%%" % txt))
        .limit(page_len)
        .offset(start)
    )

    return query.run()


@frappe.whitelist()
def set_property_tax_id_filter(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("Property")

    query = (
        frappe.qb.from_(ulb_mapping)
        .select(ulb_mapping.name.as_('name'))
        .distinct()
        .where(ulb_mapping.ulb_city_code == filters.ulb)
        .where(ulb_mapping.name.like("%%%s%%" % txt))
        .limit(page_len)
        .offset(start)
    )
    return query.run()


@frappe.whitelist()
def set_rental_id_filter(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("Rental")

    query = (
        frappe.qb.from_(ulb_mapping)
        .select(ulb_mapping.name.as_('name'))
        .distinct()
        .where(ulb_mapping.ulb == filters.ulb)
        .where(ulb_mapping.name.like("%%%s%%" % txt))
        .limit(page_len)
        .offset(start)
    )
    return query.run()


@frappe.whitelist()
def set_water_connection_id_filter(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("Water Connection")

    query = (
        frappe.qb.from_(ulb_mapping)
        .select(ulb_mapping.name)
        .where(ulb_mapping.ulb == filters.ulb)
        .where(ulb_mapping.workflow_state == "Approved")
    )
    return query.run()


@frappe.whitelist()
def set_water_id_filter(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("Water")

    query = (
        frappe.qb.from_(ulb_mapping)
        .select(ulb_mapping.name.as_('name'))
        .distinct()
        .where(ulb_mapping.ulb == filters.ulb)
        .where(ulb_mapping.name.like("%%%s%%" % txt))
        .limit(page_len)
        .offset(start)
    )
    return query.run()


@frappe.whitelist()
def get_zone_filter(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("ULB Ward Zone Mapping")
    zone = frappe.qb.DocType("Zone")

    query = (
        frappe.qb.from_(ulb_mapping)
         .join(zone)
        .on(zone.name == ulb_mapping.zone)
        .select(ulb_mapping.zone.as_('value'), zone.zone_name.as_('label'))
        .distinct()
        .where(ulb_mapping.ulb == filters.ulb)
        .where(ulb_mapping.ward == filters.ward)
        .where(ulb_mapping.zone.like("%%%s%%" % txt))
        .limit(page_len)
        .offset(start)
    )

    return query.run()

@frappe.whitelist()
def get_zone_filter_ulb_only(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("ULB Ward Zone Mapping")
    zone = frappe.qb.DocType("Zone")

    query = (
        frappe.qb.from_(ulb_mapping)
        .join(zone)
        .on(zone.name == ulb_mapping.zone)
        .select(ulb_mapping.zone.as_('value'), zone.zone_name.as_('label'))
        .distinct()
        .where(ulb_mapping.ulb == filters.ulb)
        .where(ulb_mapping.zone.like("%%%s%%" % txt))
        .limit(page_len)
        .offset(start)
    )

    return query.run()

@frappe.whitelist()
def get_zone_filter_only(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    zone = frappe.qb.DocType("Zone")

    query = (
        frappe.qb.from_(zone)
        .select(zone.zone.as_('value'), zone.zone_name.as_('label'))
        .distinct()
        .where(zone.zone.like("%%%s%%" % txt))
        .limit(page_len)
        .offset(start)
    )

    return query.run()


@frappe.whitelist()
def get_colony_filter(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("ULB Ward Zone Mapping")
    colony = frappe.qb.DocType("Colony")

    query = (
        frappe.qb.from_(ulb_mapping)
        .join(colony)
        .on(colony.name == ulb_mapping.colony)
        .select(ulb_mapping.colony.as_('value'), colony.colony.as_('label'))
        .distinct()
        .where(ulb_mapping.ulb == filters.ulb)
        .where(ulb_mapping.zone == filters.zone)
        .where(ulb_mapping.ward == filters.ward)
        .where(ulb_mapping.colony.like("%%%s%%" % txt))
        .limit(page_len)
        .offset(start)
    )

    result = query.run(as_dict=False) 

    result_list = list(result)

    result_list.append(('Others', 'Others'))

    return tuple(result_list)



@frappe.whitelist()
def get_colony_filter_ulb_only(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("ULB Ward Zone Mapping")
    colony = frappe.qb.DocType("Colony")

    query = (
        frappe.qb.from_(ulb_mapping)
        .join(colony)
        .on(colony.name == ulb_mapping.colony)
        .select(ulb_mapping.colony.as_('value'), colony.colony.as_('label'))
        .distinct()
        .where(ulb_mapping.ulb == filters.ulb)
        .where(ulb_mapping.colony.like("%%%s%%" % txt))
        .limit(page_len)
        .offset(start)
    )

    return query.run()


@frappe.whitelist()
def get_pincode_filter(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("ULB Ward Zone Mapping")

    query = (
        frappe.qb.from_(ulb_mapping)
        .select(ulb_mapping.pincode.as_('name'))
        .distinct()
        .where(ulb_mapping.ulb == filters.ulb)
        .where(ulb_mapping.ward == filters.ward)
        .where(ulb_mapping.zone == filters.zone)
        .where(ulb_mapping.colony == filters.colony)
        .where(ulb_mapping.pincode.like("%%%s%%" % txt))
        .limit(page_len)
        .offset(start)
    )

    return query.run()


@frappe.whitelist()
def get_property_type(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("Property Tax Usage Type Mapping")

    query = (
        frappe.qb.from_(ulb_mapping)
        .select(ulb_mapping.usage_type.as_('value'), ulb_mapping.usage_type_name.as_('label'))
        .distinct()
        .where(ulb_mapping.parent == filters.ulb)
        
    )

    return query.run()

@frappe.whitelist()
def get_connection_type(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("Water Tax Rate")

    query = (
        frappe.qb.from_(ulb_mapping)
        .select(ulb_mapping.connection_type.as_('name'))
        .distinct()
        .where(ulb_mapping.parent == filters.ulb)
        .where(ulb_mapping.usage_type == filters.usage_type)
        
    )

    return query.run()

@frappe.whitelist()
def get_usage_type(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    
    ulb_mapping = frappe.qb.DocType("Property and Water Usage Type Mapping")
    ulb_mapping2 = frappe.qb.DocType("Water Tax Rate")
    
    query = (
        frappe.qb.from_(ulb_mapping)
        .select(ulb_mapping.water_usage_type.as_('name'))
        .distinct()
        .where(ulb_mapping.parenttype == "Property Type and Water Usage Type Mapping")
        .where(ulb_mapping.property_type == filters.property_type)
    )
    
    ts_results = query.run()

    usage_type_values = [row[0] for row in ts_results]

    if len(usage_type_values):
        
        query2 = (
            frappe.qb.from_(ulb_mapping2)
            .select(ulb_mapping2.usage_type.as_('name'))
            .distinct()
            .where(ulb_mapping2.parent == filters.ulb)
            .where(ulb_mapping2.usage_type.isin(usage_type_values)) 
        )
        return query2.run()
    else: 
        return []
    
    
@frappe.whitelist()
def get_usage_type2(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping2 = frappe.qb.DocType("Water Tax Rate")
    query2 = (
        frappe.qb.from_(ulb_mapping2)
        .select(ulb_mapping2.usage_type.as_('name'))
        .distinct()
        .where(ulb_mapping2.parent == filters.ulb)
    )
    return query2.run()
   

    

@frappe.whitelist()
def get_usage_sub_type(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("Water Tax Rate")

    query = (
        frappe.qb.from_(ulb_mapping)
        .select(ulb_mapping.water_sub_usage_type.as_('name'))
        .distinct()
        .where(ulb_mapping.parent == filters.ulb)
        .where(ulb_mapping.connection_type == filters.connection_type)
        .where(ulb_mapping.usage_type == filters.water_usage_type)
    )

    return query.run()

@frappe.whitelist()
def get_billing_type(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("Water Tax Rate")

    query = (
        frappe.qb.from_(ulb_mapping)
        .select(ulb_mapping.billing_type.as_('name'))
        .distinct()
        .where(ulb_mapping.parent == filters.ulb)
        .where(ulb_mapping.connection_type == filters.connection_type)
        .where(ulb_mapping.water_sub_usage_type == filters.usage_sub_type)
        .where(ulb_mapping.usage_type == filters.water_usage_type)
        
    )

    return query.run()

@frappe.whitelist()
def get_connection_size(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    ulb_mapping = frappe.qb.DocType("Water Tax Rate")

    query = (
        frappe.qb.from_(ulb_mapping)
        .select(ulb_mapping.connection_size.as_('name'))
        .distinct()
        .where(ulb_mapping.parent == filters.ulb)
        .where(ulb_mapping.connection_type == filters.connection_type)
        .where(ulb_mapping.water_sub_usage_type == filters.usage_sub_type)
        .where(ulb_mapping.billing_type == filters.billing_type)
        .where(ulb_mapping.usage_type == filters.water_usage_type)
        
    )

    return query.run()

@frappe.whitelist()
def get_ulb_wise_usage_type(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    wustm = frappe.qb.DocType("Water Usage Type Mapping")

    query = (
        frappe.qb.from_(wustm)
        .select(wustm.water_usage_type.as_('name'))
        .where(wustm.ulb == filters.ulb))
    return query.run()

@frappe.whitelist()
def get_ulb_wise_connection_type(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    wctm = frappe.qb.DocType("Water Connection Type Mapping")

    query = (
        frappe.qb.from_(wctm)
        .select(wctm.connection_type.as_('name'))
        .where(wctm.ulb == filters.ulb))
    return query.run()

@frappe.whitelist()
def get_ulb_wise_connection_size(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    table = frappe.qb.DocType("Water Connection Sizes")

    query = (
        frappe.qb.from_(table)
        .select(table.water_connection_size.as_('name'))
        .where(table.parent == filters.ulb))
    return query.run()


@frappe.whitelist()
def get_ulb_wise_billing_type(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    uwbt = frappe.qb.DocType("Water Billing Type Mapping")

    query = (
        frappe.qb.from_(uwbt)
        .select(uwbt.billing_type.as_('name'))
        .where(uwbt.ulb == filters.ulb))
    return query.run()

@frappe.whitelist()
def get_ulb_wise_sub_usage_type(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe._dict(filters)
    table = frappe.qb.DocType("Water Usage Sub Types")

    query = (
        frappe.qb.from_(table)
        .select(table.water_usage_sub_type.as_('name'))
        .where(table.parent == filters.ulb))
    return query.run()
