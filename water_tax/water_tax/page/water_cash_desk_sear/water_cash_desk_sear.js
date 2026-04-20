frappe.pages['water-cash-desk-sear'].on_page_show = function (wrapper) {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Water Cash Desk',
		single_column: true
	});
	page.current_page = 1; // Track the current page
    page.page_size = 20; // Default page size
    page.total_results = 0; // Total results count

	page.start = 0;
	page.clear_actions();
	page.clear_menu();
	page.clear_custom_actions();

	frappe.require('assets/water_tax/js/common_filter.js', function (){
		frappe.water_commonFilters.create_common_filters(page)
		method = "water_tax.api.water_connection.get_connections2"
		frappe.water_commonFilters.on_search(page, method, "Water Tax Cash Desk")
	});
}

