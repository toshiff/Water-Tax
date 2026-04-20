// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Connection Criteria", {
    refresh: (frm) => {
        if(frm.doc.name) {
            [
                "property_tax_id",
                "rental_id",
                "without_property_rental",
            ].forEach((field) => {
                frm.set_value(field, 0);
                refresh_field(field);
            });
            frm.set_value('rental_details_list', []);
            frm.refresh_field('rental_details_list');
            frm.set_value('property_details_list', []);
            frm.refresh_field('property_details_list');
        }
        //Diffrent address details field filter
        set_ward_filter(frm);
        set_zone_filter_ulb_only(frm);
        set_colony_filter_ulb_only(frm);
        set_property_tax_id_filter(frm);

        frm.disable_save();
        cur_frm.$wrapper
            .find('button[data-fieldname="search"]')
            .addClass("btn-primary");
        cur_frm.$wrapper
            .find('button[data-fieldname="clear"]')
            .addClass("btn-danger");

        [
            "search_criteria_section",
            "section_break_rrhb",
            "section_break_piya",
        ].forEach((section) => {
            frm.set_df_property(section, "hidden", 1);
        });
    },
    property_tax_id: (frm) => {
        ["search_criteria_section", "section_break_rrhb"].forEach((section) => {
            frm.set_df_property(section, "hidden", 0);
        });

        if (frm.doc.property_tax_id) {
            frm.set_value('rental_details_list', []);
            frm.refresh_field('rental_details_list');
            const fields = ["rental_id", "without_property_rental"]
            fields.forEach((field) => {
                frm.set_value(field, 0);
                refresh_field(field);
            });
            
        }
        else {
            frm.trigger('hide_search_section');
            [
                "enp_property_tax_id_search",
                "enp_rental_id",
                "old_id_search",
                "zone_search",
                "ward_search",
                "colony_search",
                "mobile_number_search",
                "samagra_id_search",
            ].forEach((field) => {
                frm.set_value(field, "");
                refresh_field(field);
            });
        }
    },
    rental_id: (frm) => {
        if (frm.doc.rental_id) {
            frm.set_value('property_details_list', []);
            frm.refresh_field('property_details_list');
            frm.set_df_property("search_criteria_section", "hidden", 0)
            frm.set_df_property("section_break_rrhb", "hidden", 0)

            const fields = ["property_tax_id", "without_property_rental"]
            fields.forEach((field) => {
                frm.set_value(field, 0);
                refresh_field(field);
            });

        }
        else {
            frm.trigger('hide_search_section');
            [
                "enp_property_tax_id_search",
                "enp_rental_id",
                "old_id_search",
                "zone_search",
                "ward_search",
                "colony_search",
                "mobile_number_search",
                "samagra_id_search",
            ].forEach((field) => {
                frm.set_value(field, "");
                refresh_field(field);
            });
        }
    },
    without_property_rental: (frm) => {
        if (frm.doc.without_property_rental) {

            const fields = ["property_tax_id", "rental_id"]
            fields.forEach((field) => {
                frm.set_value(field, 0);
                refresh_field(field);
            });

            frappe.route_options = {
                "ulb": frm.doc.ulb
            }
            frappe.new_doc("Water Connection")
        }
        else {
            frm.trigger('hide_search_section')
        }
    },
    hide_search_section: frm => {
        if (!(frm.doc.property_tax_id || frm.doc.without_property_rental || frm.doc.rental_id)) {
            frm.set_df_property("search_criteria_section", "hidden", 1)
            frm.set_df_property("section_break_rrhb", "hidden", 1)
        }
    },

    search: (frm) => {
        if (frm.doc.property_tax_id){
            get_details_from_property(frm);
        }
        else if (frm.doc.rental_id) {
            get_details_from_rental(frm);
        }
        frm.set_df_property("section_break_piya", "hidden", 0);
        frm.set_df_property("section_break_fvxg", "hidden", 0);
    },
    clear: (frm) => {
        [
            "enp_property_tax_id_search",
            "enp_rental_id",
            "old_id_search",
            "zone_search",
            "ward_search",
            "colony_search",
            "mobile_number_search",
            "samagra_id_search",
        ].forEach((field) => {
            frm.set_value(field, "");
            refresh_field(field);
        });
    },
    async ward_search(frm) {
        let zone = (
            await frappe.db.get_value(
                "ULB Ward Zone Mapping",
                { ulb: frm.doc.ulb, ward: frm.doc.ward_search },
                "zone"
            )
        ).message.zone;
        //frm.set_value("zone_search", zone);
    },
});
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

function set_zone_filter_ulb_only(frm) {
    frm.set_query("zone_search", function (doc) {
        return {
            query: "water_tax.query.filter_query.get_zone_filter_ulb_only",
            filters: {
                ulb: frm.doc.ulb,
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

function set_colony_filter_ulb_only(frm) {
    frm.set_query("colony_search", function (doc) {
        return {
            query: "water_tax.query.filter_query.get_colony_filter_ulb_only",
            filters: {
                ulb: frm.doc.ulb,
            },
        };
    });
}

//address details colony filter
function set_property_tax_id_filter(frm) {
    frm.set_query("enp_property_tax_id_search", function (doc) {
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

function get_details_from_property(frm) {
    if (!frm.doc.property_tax_id) return
    let progressDisplayed = false; // Flag to track if progress has been displayed

    setTimeout(() => {
    if (!progressDisplayed) {
        progressDisplayed = true; // Set the flag to true
        let totalDuration = 100000; // Total duration in milliseconds
        let intervalTime = 200; // Update interval in milliseconds
        let progress = 0; 
        let intervalCount = totalDuration / intervalTime;

       
        // Show initial loading progress
        //frappe.show_progress(__('Loading...'), progress);

        let interval = setInterval(() => {
            progress += (100 / intervalCount);  
            
            frappe.show_progress(__('Loading...'), Math.min(progress, 100)); // Ensure progress does not exceed 100%
        
        }, intervalTime);

        // Call the API
        const propertyDetailsArgs = {
            property_id: frm.doc.enp_property_tax_id_search,
            old_id: frm.doc.old_id_search,
            zone: frm.doc.zone_search,
            ward: frm.doc.ward_search,
            colony: frm.doc.colony_search,
            mobile_no: frm.doc.mobile_number_search,
            samagra_id: frm.doc.samagra_id_search,
            ulb: frm.doc.ulb,
        };

        frappe.call({
            method: "water_tax.api.property.get_property_details",
            args: propertyDetailsArgs,
        }).then((resp) => {
            // Reset the flag to indicate response received
            cnt1 = 1; 

            // Hide progress immediately after receiving the response
            clearInterval(interval); // Clear the progress interval
            frappe.hide_progress(); // Hide the progress pop-up

            if (resp.message) {
                console.log(resp.message);
                frm.doc.property_details_list = [];
                frm.doc.applicant_details = [];

                resp.message.forEach((row) => {
                    frm.add_child("property_details_list", {
                        property_id: row.name,
                        name1: row.property_owner_details[0].owner_name,
                        fatherhusband_name: row.property_owner_details[0].father_husband_name_in_english,
                        address: row.house_no,
                        ward: row.ward_no,
                        zone: row.zone,
                        colony: row.colony,
                        property_old_id: row.old_property_id,
                    });
                });

                refresh_field("property_details_list");
            } else {
                frappe.msgprint("No Data Found");
            }
        }).catch((error) => {
            // Hide progress in case of an error
            clearInterval(interval); // Clear the progress interval
            frappe.hide_progress();
            console.error(error);
            frappe.msgprint(__('An error occurred while fetching data.'));
        });
    }

}, 100); 

}
frappe.ui.form.on("Water Property Details", {
    form_render: function (frm, cdt, cdn) {
        let item = frappe.model.get_doc(cdt, cdn);
        frappe.route_options = {
            property: item.property_id,
        };
        frappe.new_doc("Water Connection");
    },
});

function get_details_from_rental(frm) {
    if (!frm.doc.rental_id) return

    let progressDisplayed = false; // Flag to track if progress has been displayed

    setTimeout(() => {
    if (!progressDisplayed) {
        progressDisplayed = true; // Set the flag to true
        let totalDuration = 100000; // Total duration in milliseconds
        let intervalTime = 200; // Update interval in milliseconds
        let progress = 0; 
        let intervalCount = totalDuration / intervalTime;

       
        // Show initial loading progress
        //frappe.show_progress(__('Loading...'), progress);

        let interval = setInterval(() => {
            progress += (100 / intervalCount);  
            
            frappe.show_progress(__('Loading...'), Math.min(progress, 100)); // Ensure progress does not exceed 100%
        
        }, intervalTime);

        // Call the API
        const rentalDetailsArgs = {
            rental_id: frm.doc.enp_rental_id,
            // old_id: frm.doc.old_id_search,
            zone: frm.doc.zone_search,
            ward: frm.doc.ward_search,
            colony: frm.doc.colony_search,
            mobile_no: frm.doc.mobile_number_search,
            samagra_id: frm.doc.samagra_id_search,
            ulb: frm.doc.ulb,
        };

        frappe.call({
            method: "water_tax.api.property.get_rental_details",
            args: rentalDetailsArgs,
        }).then((resp) => {
            // Reset the flag to indicate response received
            cnt2 = 1; 

            // Hide progress immediately after receiving the response
            clearInterval(interval); // Clear the progress interval
            frappe.hide_progress(); // Hide the progress pop-up

            if (resp.message) {
                console.log(resp.message);
                frm.doc.rental_details_list = [];
                frm.doc.applicant_details = [];

                resp.message.forEach((row) => {
                    frm.add_child("rental_details_list", {
                        rental_id: row.name,
                        name1: row.name1,
                        fatherhusband_name:row.father_name,
                        address: row.house_no + "-" + row.locality + "-" + row.city + "-" + row.postal_code,
                        ward: row.ward,
                        zone: row.zone,
                        colony: row.colony,
                        // property_old_id: row.old_property_id,
                    });
                });

                refresh_field("rental_details_list");
            } else {
                frappe.msgprint("No Data Found");
            }
        }).catch((error) => {
            // Hide progress in case of an error
            clearInterval(interval); // Clear the progress interval
            frappe.hide_progress();
            console.error(error);
            frappe.msgprint(__('An error occurred while fetching data.'));
        });
    }

}, 100); 

}
frappe.ui.form.on("Water Rental Details", {
    form_render: function (frm, cdt, cdn) {
        let item = frappe.model.get_doc(cdt, cdn);
        frappe.route_options = {
            rental: item.rental_id,
        };
        frappe.new_doc("Water Connection");
    },
});;
