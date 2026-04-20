// Copyright (c) 2025, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Payment Correction Tool", {
	refresh(frm) {
        if (!frm.is_new() && frm.doc.repost_status == "Pending")
        frm.add_custom_button(__("Create Missing Records"), () => {
            frappe.call({
                method: "create_credit_or_cashdesk_for_missing_records",
                doc: frm.doc,
                freeze: true,
                freeze_message: __("Correcting Payments...")
            });
        });
	},
});
