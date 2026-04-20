// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Return Security Deposit", {
	refresh(frm) {
        if(frm.doc.application_number || frm.doc.water_id) {
			get_consumer_name_and_address(frm)
		}
	},
	after_save(frm) {
		cur_frm.trigger("get_confirmation")
	},
	get_confirmation(frm) {
		if (!cur_frm.doc.__islocal && !cur_frm.is_new()) {
			let d = new frappe.ui.Dialog({
				title: "Security Deposit Returned Sucessfully", 
				static: true,
				fields: [
					{
						fieldtype: 'HTML',
						options: `
							<div style="text-align: center;">
								<button class="btn btn-primary" id="close-confirmation" style="margin: 5px;">${__('Close')}</button>
							</div>
						`
					}
				]
			});
			d.$wrapper.find('#close-confirmation').on('click', function () {
				frappe.set_route('app/water-charges')
			});
		}
	}
});

let get_consumer_name_and_address = (frm) => {
	frappe.call({
        method: "get_consumer_name_and_address",
        doc: frm.doc,
        freeze: true,
        freeze_message: __("Updating Details...")
    }).then(() => {
		frm.refresh_fields()
	})
}
