// Copyright (c) 2025, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Missing Connection Correction Tool", {
	refresh(frm) {
        if (!frm.is_new() && frm.doc.repost_status == "Pending")
        frm.add_custom_button(__("Create Missing Records"), () => {
            frappe.call({
                method: "create_water_id",
                doc: frm.doc,
                freeze: true,
                freeze_message: __("Correcting Payments...")
            });
        });
	},
});
