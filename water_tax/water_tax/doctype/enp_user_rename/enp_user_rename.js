// Copyright (c) 2025, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("ENP User Rename", {
    refresh(frm) {
        if (!frm.doc.__islocal) {
            frm.disable_save();
        }
    },
});
