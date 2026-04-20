frappe.provide('water_tax');

water_tax.set_ward_filter = function(frm, set_field="ward", ulb_field="ulb") {
	property_tax.set_ward_filter(frm,set_field,ulb_field)
};

water_tax.set_zone_filter = function(frm, set_field="zone", ulb_field="ulb") {
	property_tax.set_zone_filter(frm,set_field,ulb_field)
}

water_tax.set_colony_filter = function(frm, set_field="colony", ulb_field="ulb") {
    property_tax.set_colony_filter(frm,set_field,ulb_field)
}
