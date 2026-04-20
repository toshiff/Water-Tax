// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Meter Reading Update", {
	refresh(frm) {
		if (frm.is_new() && frm.doc.water_connection_id) {
			frappe.call({
			method: "get_water_details",
			doc: frm.doc,
			freeze: true,
			callback: function(r) {
				frm.refresh_fields()
			}
		})
		} else {

		}
	},
}); 
