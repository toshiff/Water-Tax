// Copyright (c) 2025, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Tax SMS Utility", {
	refresh(frm) {
		frm.disable_save();
		frm.fields_dict.start_sending.$input.addClass('btn-primary');
		property_tax.disable_form(frm);
	},
	start_sending(frm) {
		manauly_send_sms(frm);
	},
});

function manauly_send_sms(frm) {
	water_tax.show_confirmation_dialog(
		'Confirm SMS Job Queue',
		__('Are you sure you want to start sms sending for selected ulb? This action cannot be undone.'),
		'Start',
		() => {
			water_tax.save_and_call(frm, "manauly_send_sms").then(function (r) {
				water_tax.show_completion_dialog(
					'Success',
					__('SMS has been queued'),
					'Ok',
					() => frappe.set_route('/app/water-charges')
				)
			})
		}
	)
}
