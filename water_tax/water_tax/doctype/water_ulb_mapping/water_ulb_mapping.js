// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water ULB Mapping", {
    refresh(frm) {
        // get_ulb_wise_mapping_data()
    },
    ulb(frm) {
        set_water_usage_type_filter(cur_frm)
        set_connection_type_filter(cur_frm)
        set_connection_size_filter(cur_frm)
        set_billing_type_filter(cur_frm)
        set_water_sub_usage_type_filter(cur_frm)
    },
});

set_water_usage_type_filter = (frm) => {
    frm.set_query("usage_type", "water_rate_config_mapping", (doc) => {
        return {
          query: "water_tax.query.get_ulb_wise_usage_type",
          filters: {
            ulb: frm.doc.ulb,
          },
        };
    });
}

set_connection_type_filter = (frm) => {
    frm.set_query("connection_type", "water_rate_config_mapping", (doc) => {
        return {
          query: "water_tax.query.get_ulb_wise_connection_type",
          filters: {
            ulb: frm.doc.ulb,
          },
        };
    });
}

set_connection_size_filter = (frm) => {
    frm.set_query("connection_size", "water_rate_config_mapping", (doc) => {
        return {
          query: "water_tax.query.get_ulb_wise_connection_size",
          filters: {
            ulb: frm.doc.ulb,
          },
        };
    });
}

set_billing_type_filter = (frm) => {
    frm.set_query("billing_type", "water_rate_config_mapping", (doc) => {
        return {
          query: "water_tax.query.get_ulb_wise_billing_type",
          filters: {
            ulb: frm.doc.ulb,
          },
        };
    });
}

set_water_sub_usage_type_filter = (frm) => {
    frm.set_query("water_sub_usage_type", "water_rate_config_mapping", (doc) => {
        return {
          query: "water_tax.query.get_ulb_wise_sub_usage_type",
          filters: {
            ulb: frm.doc.ulb,
          },
        };
    });
}