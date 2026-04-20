// Copyright (c) 2025, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Tax Demand Generation Tool", {
	refresh(frm) {
		frm.disable_save();
		frm.fields_dict.create_summary_demand.$input.addClass('btn-primary');
        water_tax.disable_form(frm);
	},
	create_summary_demand(frm) {
		manauly_create_demand_summary(frm);
	},
});

function manauly_create_demand_summary(frm) {
	water_tax.show_confirmation_dialog(
		'Confirm Demand Log Creation',
		__('Are you sure you want to create demand summary log for selected filters? This action cannot be undone.'),
		'Create',
		() => {
			water_tax.save_and_call(frm, "manauly_create_demand_summary").then(function (r) {
				if (r.message) {
					water_tax.show_completion_dialog(
						'Success',
						__('Demand Summary Log Generation has been queued'),
						'Ok',
						() => frappe.set_route('app/water-charges')
					);
				}
			}).catch(function () {
				frappe.msgprint(__('Error saving document. Please try again.'));
			});
		}
	);
}