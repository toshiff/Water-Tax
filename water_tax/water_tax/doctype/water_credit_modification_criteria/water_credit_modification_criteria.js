// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Credit Modification Criteria", {
    refresh: (frm) => {
        //Diffrent field filter
        set_water_filter(frm);
        set_ward_filter(frm);
        set_zone_filter(frm);
        set_colony_filter(frm);
        set_property_tax_id_filter(frm);
        frm.disable_save();
        cur_frm.$wrapper
            .find('button[data-fieldname="search_btn"]')
            .addClass("btn-primary");
        cur_frm.$wrapper
            .find('button[data-fieldname="clear_btn"]')
            .addClass("btn-danger");

        [
            "section_break_xufi",
        ].forEach((section) => {
            frm.set_df_property(section, "hidden", 1);
        });
    },
    search_btn: (frm) => {
        if (frm.doc.ulb_code_search) {
            get_details_from_water(frm);
            frm.set_df_property("section_break_xufi", "hidden", 0);
        }
    },
    clear_btn: (frm) => {
        [
            "ulb_code_search",
            "water_connection_id_search",
            "old_water_id_search",
            "zone_search",
            "ward_search",
            "colony_search",
            "address_search",
            "mobile_no_search",
            "consumer_name_search",
            "property_id_search",
        ].forEach((field) => {
            frm.set_value(field, "");
            refresh_field(field);
        });
    },
    mobile_no_search: (frm) => {
        if (!frm.doc.ulb_code_search) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
        }
    },
    consumer_name_search: (frm) => {
        if (!frm.doc.ulb_code_search) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
        }
    },
    old_water_id_search: (frm) => {
        if (!frm.doc.ulb_code_search) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
        }
    },
    address_search: (frm) => {
        if (!frm.doc.ulb_code_search) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
        }
    },
    async ward_search(frm) {
        let zone = (
            await frappe.db.get_value(
                "ULB Ward Zone Mapping",
                { ulb: frm.doc.ulb_code_search, ward: frm.doc.ward_search },
                "zone"
            )
        ).message.zone;
        frm.set_value("zone_search", zone);
    },
});

function set_water_filter(frm) {
    frm.set_query("water_connection_id_search", function (doc) {
        if (!frm.doc.ulb_code_search) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
            return {
                filters: [],
            };
        }
        return {
            query: "water_tax.query.filter_query.set_water_id_filter",
            filters: {
                ulb: frm.doc.ulb_code_search,
            },
        };
    });
}

//address details ward filter
function set_ward_filter(frm) {
    frm.set_query("ward_search", function (doc) {
        if (!frm.doc.ulb_code_search) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
            return {
                filters: [],
            };
        }
        return {
            query: "water_tax.query.get_ward_filter",
            filters: {
                ulb: frm.doc.ulb_code_search,
            },
        };
    });
}

//address details zone filter
function set_zone_filter(frm) {
    frm.set_query("zone_search", function (doc) {
        if (!frm.doc.ulb_code_search) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
            return {
                filters: [],
            };
        }
        return {
            query: "water_tax.query.get_zone_filter_ulb_only",
            filters: {
                ulb: frm.doc.ulb_code_search,
            },
        };
    });
}

//address details colony filter
function set_colony_filter(frm) {
    frm.set_query("colony_search", function (doc) {
        if (!frm.doc.ulb_code_search) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
            return {
                filters: [],
            };
        }
        return {
            query: "water_tax.query.get_colony_filter_ulb_only",
            filters: {
                ulb: frm.doc.ulb_code_search,
            },
        };
    });
}

function set_property_tax_id_filter(frm) {
    frm.set_query("property_id_search", function (doc) {
        if (!frm.doc.ulb_code_search) {
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
            return {
                filters: [],
            };
        }
        return {
            query: "water_tax.query.set_property_tax_id_filter",
            filters: {
                ulb: frm.doc.ulb_code_search,
            },
        };
    });
}

function get_details_from_water(frm) {
    frappe
        .call({
            method: "water_tax.api.water_connection.get_connections",
            args: {
                water_connection: frm.doc.water_connection_id_search,
                old_id: frm.doc.old_id_search,
                property_id: frm.doc.property_id_search,
                zone: frm.doc.zone_search,
                ward: frm.doc.ward_search,
                colony: frm.doc.colony_search,
                mobile_number: frm.doc.mobile_no_search,
                ulb: frm.doc.ulb_code_search,
                consumer_name: frm.doc.consumer_name_search,
            },
        })
        .then((resp) => {
            if (resp.message !== false) {
                console.log(resp.message);
                frm.doc.table_bntq = [];
                resp?.message?.map((row) => {
                    frm.add_child("table_bntq", {
                        consumer_id: row.name,
                        name1: row.details_of_applicant[0].applicant_name_english,
              			address: row.house_no_english,
                        ward: row.ward,
                        zone: row.zone,
                        colony: row.colony,
                        mobile_no: row.details_of_applicant[0].mobile_number,
                        connection_type: row.connection_type,
                        connection_usage_type: row.water_usage_type,
                        connection_size: row.connection_size,
                    });
                });
                refresh_field("table_bntq");
            }
        });
}

frappe.ui.form.on("Water Credit Modification Criteria Table", {
    form_render: function (frm, cdt, cdn) {
        let item = frappe.model.get_doc(cdt, cdn);
        frappe.route_options = {
            water_id: item.consumer_id,
        };
        frappe.new_doc("Water Credit Modification");
    },
});
