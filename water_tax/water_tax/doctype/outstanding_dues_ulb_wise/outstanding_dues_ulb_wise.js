// Copyright (c) 2025, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Outstanding Dues ULB Wise", {
	refresh(frm) {
        if (!frm.fields_dict['Download Mis Summary'] && !frm.is_new()) {
            frm.add_custom_button(__('Download Mis Summary'), () => {
                frappe.call({
                    method: 'initiate_excel_downloads',
                    doc: frm.doc,
                    callback: (r) =>  {
                        frappe.msgprint(__("Your MIS report is queued. Please check back shortly."))
                    }
                });
            })
        }
	},
});
