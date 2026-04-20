frappe.listview_settings["Demand Billing ULB Wise"] = {
	onload: function (list_view) {
		list_view.page.add_inner_button(__("Download Demand Report"), () => {
			let dialog = new frappe.ui.Dialog({
				title: __("Download Demand Report"),
				fields: [
					{
						fieldname: "ulb",
						label: __("Ulb"),
						fieldtype: "Link",
						options: "ULB",
						reqd: 1,
					},
					{
						fieldname: "fiscal_year",
						label: __("Fiscal Year"),
						fieldtype: "Link",
						options: "Fiscal Year",
						reqd: 1,
					},
					{
						fieldtype: "Column Break",
						hide_border: 1,
					},
					{
						fieldname: "month",
						label: __("Month"),
						fieldtype: "MultiSelect",
						options: "1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12",
						reqd: 1,
					},
					
				],
				primary_action: (data) => {
					data.month = data.month.split(',').map(item => item.trim()).filter(item => item !== '').map(Number);
					frappe.call({
						method: 'water_tax.utils.report_function.initiate_demand_report_generation',
						args: {
							filters: data,
						},
						callback: (response) => {
							dialog.hide()
						}
					});
				},
				primary_action_label: __("Export"),
			});
			dialog.show();
		});
	},
};