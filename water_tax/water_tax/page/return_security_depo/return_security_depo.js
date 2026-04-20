frappe.pages['return_security_depo'].on_page_show = function(wrapper) {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Return Security Deposit',
		single_column: true
	});
	page.current_page = 1; // Track the current page
    page.page_size = 50; // Default page size
    page.total_results = 0; // Total results count

	page.start = 0;
	page.clear_actions();
	page.clear_menu();
	page.clear_custom_actions();

	frappe.require('assets/water_tax/js/common_filter.js', function (){
		frappe.water_commonFilters.create_common_filters(page)
		// defining Columns label and key to fetch the value
		if (frappe.water_commonFilters.columnNames[0].key != "application_number") { 
			frappe.water_commonFilters.columnNames.splice(0, 0, {key: "application_number", label: "Application Number"});
		}
		if (frappe.water_commonFilters.columnNames[3].key != "deposit_amount") { 
			frappe.water_commonFilters.columnNames.splice(3, 0, {key: "deposit_amount", label: "Deposit"});
		}

		frappe.water_commonFilters.columnNames[1].key = "water_id"

		frappe.water_commonFilters.return_id_details = [
			{key:"application_number", value: "application_number"},
			{key:"water_id", value: "water_id"},
			{key:"security_deposit", value: "deposit_amount"}
		]

		method = "water_tax.utils.security_deposit_utils.get_security_deposite_data"
		frappe.water_commonFilters.on_search(page, method, "Water Return Security Deposit")
	});
}