frappe.ui.form.on("Water NOC Criteria", {
    validate: function(frm) {
        console.log(__('You cannot save this form.'));
        frappe.validated = false;
    },
    onload(frm){
        //set default exists ULB
        let default_company = frappe.defaults.get_default("company");
        frm.set_value("ulb_search", default_company);
    },
    refresh(frm) {
        frm.$wrapper.find('button[data-fieldname="search"]').addClass("btn-primary");
        frm.$wrapper.find('button[data-fieldname="clear"]').addClass("btn-danger");

        // hide status
        setTimeout(function() {
            $('span.indicator-pill.no-indicator-dot.whitespace-nowrap.orange:contains("Not Saved")').hide();
        }, 1);

        // Disable Save button
        frm.disable_save();

        // Apply filter on the basis of search criteria
        set_ward_filter(frm)
        set_zone_filter(frm)
        set_colony_filter(frm)
        set_water_connection_id_filter(frm)
        set_property_filter(frm)
    },
    clear: function (frm) {
        clear_search_fields(frm);
    },
    search: (frm) => {
        if (!frm.doc.ulb_search) {
            frm.clear_table("owner_details");
            frm.refresh_field("owner_details");
            frappe.msgprint(__("Please select ULB first."), __("Warning"));
            return {
            filters: [],
            };
        }
        get_details_from_water_connection(frm);
    },
    ulb_search: function(frm) {
        // Clear fields and table if ulb_search is empty
            frm.set_value('water_connection_id_search', '');
            frm.set_value('old_water_id_search', '');
            frm.set_value('zone_search', '');
            frm.set_value('ward_search', '');
            frm.set_value('colony_search', '');
            frm.set_value('mobile_number_search', '');
            frm.set_value('address_search', '');
            frm.set_value('consumer_name_search', '');
            frm.set_value('rental_id_search', '');
            frm.set_value('property_id_search', '');
            frm.set_value('samagra_id_search', '');
            frm.clear_table("owner_details");
            frm.refresh_field("owner_details");
    },
    async ward_search(frm) {
        let zone = (
        await frappe.db.get_value(
            "ULB Ward Zone Mapping",
            {ulb:frm.doc.ulb_search, ward:frm.doc.ward_search},
            "zone"
        )
        ).message.zone;

        frm.set_value("zone_search", zone);
        frm.set_df_property("zone_search", "read_only", !!zone);
        // if (!frm.doc.ward_search) {
        frm.set_value("colony_search", "");
        //     return;
        // }
    }
});


// Apply filter on the basis of search criteria
function set_ward_filter(frm) {
frm.set_query("ward_search", function (doc) {
    if (!frm.doc.ulb_search) {
    frappe.msgprint(__("Please select ULB first."), __("Warning"));
    return {
        filters: [],
    };
    }
    return {
    query: "water_tax.query.get_ward_filter",
    filters: {
        ulb: frm.doc.ulb_search,
        zone: frm.doc.zone_search,
    },
    };
});
}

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
        ulb: frm.doc.ulb_search,
      },
    };
  });
}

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
        ulb: frm.doc.ulb_search,
        zone: frm.doc.zone_search,
        ward: frm.doc.ward_search,
      },
    };
  });
}

function set_water_connection_id_filter(frm) {
  frm.set_query("water_connection_id_search", function (doc) {
    if (!frm.doc.ulb_search) {
      frappe.msgprint(__("Please select ULB first."), __("Warning"));
      return {
        filters: [],
      };
    }
    return {
      query: "water_tax.query.set_water_connection_id_filter",
      filters: {
        ulb: frm.doc.ulb_search,
      },
    };
  });
}

function set_property_filter(frm) {
  frm.set_query("property_id_search", function (doc) {
    if (!frm.doc.ulb_search) {
      frappe.msgprint(__("Please select ULB first."), __("Warning"));
      return {
        filters: [],
      };
    }
    return {
      query: "water_tax.query.set_property_tax_id_filter",
      filters: {
        ulb: frm.doc.ulb_search,
      },
    };
  });
}

//clear search criteria
function clear_search_fields(frm) {
    const fields = [
        "ulb_search",
        "water_connection_id_search",
        "old_water_id_search",
        "zone_search",
        "ward_search",
        "colony_search",
        "mobile_number_search",
        "address_search",
        "consumer_name_search",
        "rental_id_search",
        "samagra_id_search",
        "property_id_search",
    ];
    fields.forEach((field) => frm.set_value(field, ""));
    refresh_field(fields);
    frm.clear_table("owner_details");
    refresh_field("owner_details");
}

//get owner details
function get_details_from_water_connection(frm) {
    // Validate 10-digit mobile number
    const phoneNumber = frm.doc.mobile_number_search;
    const phoneRegex = /^\d{10}$/;
    if (phoneNumber && !phoneRegex.test(phoneNumber)) {
        frappe.msgprint(__('Please enter a valid 10-digit Mobile Number.'));
        frappe.validated = false;
        return;
    }
    // Prepare filters object based on the search fields
    let filters = {};
    if (frm.doc.water_connection_id_search) {
        filters["ulb"] = frm.doc.ulb_search;
        filters["name"] = frm.doc.water_connection_id_search;
    }
    if (frm.doc.mobile_number_search) {
        filters["ulb"] = frm.doc.ulb_search;
        filters["mobile_number"] = frm.doc.mobile_number_search;
    }
    if (frm.doc.zone_search) {
        filters["ulb"] = frm.doc.ulb_search;
        filters["zone"] = frm.doc.zone_search;
    }
    if (frm.doc.colony_search) {
        filters["ulb"] = frm.doc.ulb_search;
        filters["colony"] = frm.doc.colony_search;
    }
    if (frm.doc.ward_search) {
        filters["ulb"] = frm.doc.ulb_search;
        filters["ward"] = frm.doc.ward_search;
    }
    if (frm.doc.property_id_search) {
        filters["ulb"] = frm.doc.ulb_search;
        filters["property"] = frm.doc.property_id_search;
    }
    if (frm.doc.samagra_id_search) {
        filters["ulb"] = frm.doc.ulb_search;
        filters["samagra_id"] = frm.doc.samagra_id_search;
    }
    if (frm.doc.consumer_name_search) {
        filters["ulb"] = frm.doc.ulb_search;
        filters["applicant_name_english"] = frm.doc.consumer_name_search;
    }
    if (frm.doc.rental_id_search) {
        filters["ulb"] = frm.doc.ulb_search;
        filters["rental"] = frm.doc.rental_id_search;
    }
    // if (frm.doc.address_search) {
    //     filters["address_search"] = frm.doc.address_search;
    // }
    // if (frm.doc.old_water_id_search) {
    //     filters["old_water_id_search"] = frm.doc.old_water_id_search;
    // }

    // Check if filters object is not empty
    if (Object.keys(filters).length > 0) {
        frappe.call({
            method: "water_tax.api.water_connection.get_water_connection_by_addtional_filters",
            args: { filters: filters },
        })
        .then((resp) => {
            if (resp.message && resp.message.length > 0) {
                frm.clear_table("owner_details");

                resp.message.forEach((connection_doc) => {
                    let fullAddress = [
                        connection_doc.house_no_english,
                        connection_doc.locality_english,
                        connection_doc.zone,
                        connection_doc.ward,
                        connection_doc.colony,
                        connection_doc.city,
                        connection_doc.postal_code,
                    ].join(' ');

                    connection_doc.details_of_applicant.forEach((row) => {
                        let child = frm.add_child("owner_details");
                        child.water_connection_id = connection_doc.name;
                        child.old_water_id = connection_doc.name;
                        child.name1 = row.applicant_name_english;
                        child.address = fullAddress;
                        child.property_id = connection_doc.property
                        child.ward = connection_doc.ward;
                        child.zone = connection_doc.zone;
                        child.colony = connection_doc.colony;
                        child.connection_type = connection_doc.connection_type;
                        child.connection_size = connection_doc.connection_size;
                        child.mobile_no = row.mobile_number;
                        child.connection_usage_type = connection_doc.property_type;
                        child.connection_usage_sub_type = connection_doc.water_usage_sub_type;
                        child.rental_id = connection_doc.rental;
                        child.samagra_id = row.samagra_id;
                        child.aadhar_number = row.aadhar_number;
                        child.meter_number = connection_doc.name;
                        child.email_id = row.email_id;
                    });
                });

                frm.refresh_field("owner_details");
            } else {
                frappe.msgprint({
                    title: __("No Records Found"),
                    message: __("No matching water connection records found."),
                    indicator: "orange",
                });
                frm.clear_table("owner_details");
                frm.refresh_field("owner_details");
            }
        })
        .catch((err) => {
            console.error(err);
            frappe.msgprint({
                title: __("Error"),
                message: __("There was an issue retrieving water connection details. Please try again later."),
                indicator: "red",
            });
        });
    } else {
        frappe.msgprint({
            title: __("No Search Criteria"),
            message: __("Please enter at least one search criteria."),
            indicator: "orange",
        });
        frm.clear_table("owner_details");
        frm.refresh_field("owner_details");
    }
}

frappe.ui.form.on("Water NOC Owner Details", {
    form_render: function (frm, cdt, cdn) {
        let item = frappe.model.get_doc(cdt, cdn);
        frappe.route_options = {
            ulb: frm.doc.ulb_search,
            water_connection_id: item.water_connection_id,
            old_water_id: item.old_water_id,
            ward: item.ward,
            consumer_name: item.name1,
            address: item.address,
            zone: item.zone,
            colony: item.colony,
            connection_type: item.connection_type,
            connection_size: item.connection_size,
            mobile_number: item.mobile_no,
            property_id: item.property_id,
            connection_usage_type:item.connection_usage_type,
            connection_usage_sub_type:item.connection_usage_sub_type,
            rental_id:item.rental_id,
            samagra_id:item.samagra_id,
            adhaar_number:item.aadhar_number,
            email_id:item.email_id,
            meter_number:item.meter_number
        };
        frappe.new_doc("Water Charges Apply for NOC");
    },
});


