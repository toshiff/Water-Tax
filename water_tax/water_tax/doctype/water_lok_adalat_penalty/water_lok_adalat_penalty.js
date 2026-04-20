// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Lok Adalat Penalty", {
	arrear_penalty: frm => {
        if(frm.doc.arrear_penalty){
            frm.set_value('total_penalty', 0)
            refresh_field('total_penalty')
        }
    },
    total_penalty: frm => {
        if(frm.doc.total_penalty){
            frm.set_value('arrear_penalty', 0)
            refresh_field('arrear_penalty')
        }
    }
});
