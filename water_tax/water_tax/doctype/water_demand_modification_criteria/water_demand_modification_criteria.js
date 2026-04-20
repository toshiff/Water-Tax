// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Demand Modification Criteria", {
	refresh(frm) {
        frm.disable_save();
        set_filter_for_connection_id(frm)
        set_ward_filter(frm)
        set_zone_filter(frm)
        set_colony_filter(frm)
        set_property_tax_id_filter(frm)
        cur_frm.$wrapper
            .find('button[data-fieldname="search"]')
            .addClass("btn-primary");
        cur_frm.$wrapper
            .find('button[data-fieldname="clear"]')
            .addClass("btn-danger");
	},
    search(frm) {
        if (frm.doc.ulb) { 
            get_water_details(frm)
        }
    },
    mobile_number_search: (frm) => {
        if (!frm.doc.ulb) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
        }
    },
    consumer_name: (frm) => {
        if (!frm.doc.ulb) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
        }
    },
    old_id_search: (frm) => {
        if (!frm.doc.ulb) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
        }
    }
});

set_filter_for_connection_id = (frm)=> {
    frm.set_query("connection_id", function (doc) {
        if (!frm.doc.ulb) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
            return {
                filters: [],
            };
        }
        return {
            filters: {
                ulb: frm.doc.ulb,
                zone: frm.doc.zone_search,
            },
        };
    });
}

//address details ward filter
function set_ward_filter(frm) {
    frm.set_query("ward_search", function (doc) {
        if (!frm.doc.ulb) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
            return {
                filters: [],
            };
        }
        return {
            query: "water_tax.query.get_ward_filter",
            filters: {
                ulb: frm.doc.ulb,
                zone: frm.doc.zone_search,
            },
        };
    });
}

//address details zone filter
function set_zone_filter(frm) {
    frm.set_query("zone_search", function (doc) {
        if (!frm.doc.ward_search) {
            frappe.msgprint(__("Please select Ward first."), __("Warning"));
            return {
                filters: [],
            };
        }
        return {
            query: "water_tax.query.get_zone_filter",
            filters: {
                ulb: frm.doc.ulb,
                ward: frm.doc.ward_search,
            },
        };
    });
}

//address details colony filter
function set_colony_filter(frm) {
    frm.set_query("colony_search", function (doc) {
        if (!frm.doc.zone_search) {
            frappe.msgprint(__("Please select Zone first."), __("Warning"));
            return {
                filters: [],
            };
        }
        return {
            query: "water_tax.query.get_colony_filter",
            filters: {
                ulb: frm.doc.ulb,
                zone: frm.doc.zone_search,
                ward: frm.doc.ward_search,
            },
        };
    });
}

function set_property_tax_id_filter(frm) {
    frm.set_query("property_id", function (doc) {
        if (!frm.doc.ulb) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
            return {
                filters: [],
            };
        }
        return {
            query: "water_tax.query.set_property_tax_id_filter",
            filters: {
                ulb: frm.doc.ulb,
            },
        };
    });
}

function get_water_details(frm) {
    frappe
        .call({
            method: "water_tax.api.water_connection.get_connections",
            args: {
                water_connection: frm.doc.connection_id,
                consumer_name: frm.doc.consumer_name,
                property_id: frm.doc.enp_property_id,
                old_id: frm.doc.old_id_search,
                zone: frm.doc.zone_search,
                ward: frm.doc.ward_search,
                colony: frm.doc.colony_search,
                mobile_no: frm.doc.mobile_number_search,
                ulb: frm.doc.ulb,
            },
        })
        .then((resp) => {
            if (resp.message !== false) {
                frm.doc.connection_search_result = [];
                // frm.doc.applicant_details = [];

                resp?.message?.map((row) => {
                    frm.add_child("connection_search_result", {
                        consumer_id: row.name,
                        old_id: row.old_id,
                        name1: row.details_of_applicant[0].applicant_name_english,
                        colony: row.colony,
                        ward: row.ward,
                        mobile_no: row.details_of_applicant[0].mobile_number,
                        address: row.house_no_english,
                        connection_type: row.connection_type,
                        connection_usage_type: row.water_usage_type,
                        connection_size: row.connection_size,
                        zone: row.zone,
                    });
                });
                refresh_field("connection_search_result");
            }
        });
}

frappe.ui.form.on("Water Connection Details", {
    form_render: function (frm, cdt, cdn) {
        let item = frappe.model.get_doc(cdt, cdn);
        frappe.route_options = {
            water_connection_id: item.consumer_id,
            consumer_name: item.name1,
            address: item.address
        };
        frappe.new_doc("Water Demand Modification");
    },
});

