// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Demand Penalty ULB Wise", {
});


frappe.ui.form.on("Demand Penalty ULB Wise", {
	refresh(frm) {
		frm.disable_save();
		frm.fields_dict.create_penalty.$input.addClass('btn-primary');
		water_tax.disable_form(frm);
	},
	create_penalty(frm) {
		ulb_wise_penalty(frm);
	},
});

function ulb_wise_penalty(frm) {
	water_tax.show_confirmation_dialog(
		'Confirm Penalty Creation',
		__('Are you sure you want to create penalty? This action cannot be undone.'),
		'Create',
		() => {
			water_tax.save_and_call(frm, "create_penalty").then(function (r) {
				if (r.message) {
					water_tax.show_completion_dialog(
						'Success',
						__('Penalty Generation has been queued'),
						'Ok',
						() => frappe.set_route('app/water-tax')
					);
				}
			}).catch(function () {
				frappe.msgprint(__('Error saving document. Please try again.'));
			});
		}
	);
}