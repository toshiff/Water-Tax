frappe.pages['water-bill-print-'].on_page_load = function(wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Water Bill Print',
		single_column: true
	});
}