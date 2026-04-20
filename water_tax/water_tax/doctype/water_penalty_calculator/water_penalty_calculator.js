// Copyright (c) 2025, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Penalty Calculator", {
    refresh: function (frm) {
        frm.disable_save();
    },
    calculate(frm) {
        frappe.call({
            method: "water_tax.schedule_events.water_penalty_v2.penalty_calculator",
            args: { "ulb": frm.doc.ulb, "water": frm.doc.water, "date": frm.doc.date, "month": frm.doc.month, "fiscal_year": frm.doc.assessment_year },
            freeze: true,
            freeze_message: "Calculating Penalty",
            callback: function (r) {
                console.log(r)
                if (r.message) {
                    cur_frm.set_value("applicable_penalty", r.message);
                } else {
                    cur_frm.set_value("applicable_penalty", 0);
                }

            }
        })
    },
});
