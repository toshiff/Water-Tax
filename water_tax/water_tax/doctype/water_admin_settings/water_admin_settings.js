// Copyright (c) 2025, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Admin Settings", {
    enable_katta_posting_for_all_ulb: frm => {
        if (frm.doc.enable_katta_posting_for_all_ulb) {
            frm.set_value("enable_katta_posting_for_specific_ulb", 0)
        }
    },
    enable_katta_posting_for_specific_ulb: frm => {
        if (frm.doc.enable_katta_posting_for_specific_ulb) {
            frm.set_value("enable_katta_posting_for_all_ulb", 0)
        }
    }
});
