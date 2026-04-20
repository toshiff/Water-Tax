// Copyright (c) 2025, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Procedure", {
	refresh(frm) {

	},
    demand_report_procedure(frm){
        frappe.call({
            method: "run_demand_report_procedure",
            doc: frm.doc,
            freeze: true,
            freeze_message: __("Creating Demand Report..."),
            callback: function (r) {
                frm.refresh_fields()
            }
        })

    },
    water_demand_procedure(frm) {
        frappe.call({
            method: "run_water_demand_procedure",
            doc: frm.doc,
            freeze: true,
            freeze_message: __("Setting Partial Payment..."),
            callback: function (r) {
                frm.refresh_fields()
            }
        })
    }
});
