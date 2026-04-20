frappe.pages['water-missing-connec'].on_page_show = function(wrapper) {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Missing Connection Creation',
		single_column: true
	});

	frappe.new_doc('Water Missing Connection Creation', {
	});

	window.addEventListener('popstate', function(event) {
		window.location.href = "/app/water-charges";
    });
}