// Copyright (c) 2025, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Bill Creator", {
	create_bill_number(frm) {
        frappe.call({
            method: "water_tax.water_tax.doctype.water_bill.water_bill.water_rename_temporarily_named_docs",
            args: {
                doctype: "Water Bill",
                ulb: frm.doc.ulb,
            },
            callback: function(r) {
                if (r.message == "success") {
                    frappe.show_alert({
                        message: __("Bill number generation in queue"),
                        indicator: 'green'
                    });
                } 
            }
        });
	},
});
