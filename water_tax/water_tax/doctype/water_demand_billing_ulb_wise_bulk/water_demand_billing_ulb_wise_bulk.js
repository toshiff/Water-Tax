// Copyright (c) 2025, SRIT and contributors
// For license information, please see license.txt


frappe.ui.form.on("Water Demand Billing ULB Wise Bulk", {
	refresh(frm) {
		frm.disable_save();
		frm.fields_dict.create_billing.$input.addClass('btn-primary');
		water_tax.disable_form(frm);
	},
	create_billing(frm) {
		bulk_ulb_wise_billing(frm);
	},
});

function bulk_ulb_wise_billing(frm) {
	water_tax.show_confirmation_dialog(
		'Confirm Bulk Billing Creation',
		__('Are you sure you want to create bulk billing? This action cannot be undone.'),
		'Create',
		() => {
			water_tax.save_and_call(frm, "bulk_ulb_wise_billing").then(function (r) {
				if (r.message) {
					water_tax.show_completion_dialog(
						'Success',
						__('Bulk Billing Generation has been queued'),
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