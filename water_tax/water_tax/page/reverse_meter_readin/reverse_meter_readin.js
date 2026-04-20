frappe.pages['reverse-meter-readin'].on_page_load = function(wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Reverse Meter Reading',
		single_column: true
	});


	page.clear_actions();
    page.clear_menu();
    page.clear_custom_actions();
    $(page.body).addClass("page-layout-main-section");

	create_reverse_meter_reading_filters(page)

}

let create_reverse_meter_reading_filters = (page) => {
	const reverse_reading_filters = $('<div id="filters" class="row"></div>').appendTo(page.body)
	let reverse_reading_fields = get_reverse_reading_feilds()
	reverse_reading_fields.forEach(filter => {
        const field_wrapper = $('<div class="col-md-3"></div>').appendTo(reverse_reading_filters);
        const field = frappe.ui.form.make_control({
            df: filter,
            parent: field_wrapper,
            render_input: true
        });
        field.refresh();
        page[filter.fieldname] = field;
    });

	let today = frappe.datetime.get_today()
	let fiscal_year = erpnext.utils.get_fiscal_year(today)
	page.bill_year.set_value(fiscal_year)
	page.month.set_value(cint(today.split("-")[1]))

	$(`<div class="col-sm-12 text-right">
        <button class="btn btn-primary search-btn btn-md px-5" id="search_btn">${__('Search')}</button>
    </div>`).appendTo(reverse_reading_filters)

	$('#search_btn').on('click', function () {
        if (!validate_filters(page)) return;
        page.current_page = 1;
		page.page_size = 10;
		search_btn_handler(page)
    });

}

let search_btn_handler = (page) => {
	filters = gather_filters(page)
	if (!validate_filters(page)) return;
	remove_pagination_and_table_container()

	frappe.call({
		method: 'water_tax.utils.meter_reading_utils.get_meter_reading_logs',
		args: { ...filters, page: page.current_page, page_size: page.page_size },
		freeze: true,
		freeze_message: __("Searching..."),
		callback: function (r) {
			if (r.message && r.message.results) {
				page.total_results = r.message.count;

				display_results(r.message.results, page);
				create_pagination_controls(page);
			}
		}
	});
}

let create_pagination_controls = (page) =>  {
	const total_pages = Math.ceil(page.total_results / page.page_size);
	if (total_pages === 0) return;

	const pagination_container = $('<div class="pagination-container text-center" style="margin-top: 20px;"></div>').appendTo(page.body);

	$('<button id="prev_btn" class="btn btn-secondary">Previous</button>')
		.appendTo(pagination_container)
		.prop('disabled', page.current_page === 1)
		.on('click', function () {
			if (page.current_page > 1) {
				page.current_page--;
				search_btn_handler(page)
			}
		});

	$('<span class="mx-2">')
		.text(__('Page {0} of {1}', [page.current_page, total_pages]))
		.appendTo(pagination_container);

	$('<button id="next_btn" class="btn btn-secondary">Next</button>')
		.appendTo(pagination_container)
		.prop('disabled', page.current_page === total_pages)
		.on('click', function () {
			if (page.current_page < total_pages) {
				page.current_page++;
				search_btn_handler(page)
			}
		});
}

function display_results(results, page) {
	
	const result_container = $('<div id="connection_table"></div>').appendTo(page.body);
	page.data_for_table = results; 

	const columns = [
		{ id: 'water_connection_id', name: __('Consumer ID'), width: 150, editable: false },
		{ id: 'old_water_id', name: __('Old Id'), width: 150, editable: false },
		{ id: 'consumer_name', name: __('Consumer Name'), width: 150, editable: false },
		{ id: 'ward', name: __('Ward'), width: 100, editable: false },
		{ id: 'zone', name: __('Zone'), width: 100, editable: false },
		{ id: 'colony', name: __('Colony'), width: 150, editable: false },
		{ id: 'mobile_number', name: __('Mobile No.'), width: 150, editable: false },
		{ id: 'meter_number', name: __('Meter Number'), width: 150, editable: false },
		{ id: 'connection_type', name: __('connection Type'), width: 150, editable: false },
		{ id: 'usage_type', name: __('Usage Type'), width: 150, editable: false },
		{ id: 'usage_sub_type', name: __('Usage Sub Type'), width: 150, editable: false },
		{ id: 'connection_size', name: __('Size'), width: 100, editable: false },
	];

	const datatable = new frappe.DataTable(result_container[0], {
		columns: columns,
		data: results,
		serialNoColumn: true,
		layout: 'fixed',
		checkboxColumn: false,
		noDataMessage: __('No Data Found')
	});

	$(result_container).on('click', '.dt-row', function () {
		const rowIndex = $(this).data('row-index'); 
		const rowData = page.data_for_table[rowIndex];
		if (rowData) {
			frappe.route_options = {
				water_connection_id: rowData.water_connection_id,
			};
			frappe.new_doc("Meter Reading Reverse");
		}
	}); 

	$(result_container).find('.dt-cell__content').css({ 'text-align': 'center' });
}

function gather_filters(page) {
	let search_filters = get_reverse_reading_feilds()
	const filters = {};
	search_filters.forEach(filter => {
		filters[filter.fieldname] = page[filter.fieldname].get_value();
	});
	return filters;
}


let get_reverse_reading_feilds = () => {
	return [
		{
            fieldname: "ulb",
            label: "ULB",
            fieldtype: "Link",
            options: "ULB",
            placeholder: "ULB(auto fill per user authorization)",
            reqd: true,
		},
		{
			fieldname: "meter_number",
			label: "Meter Number",
			fieldtype: "Data",
			placeholder: "Enter",
		},
		{
			fieldname: "water_id",
			label: "Water Connection ID",
			fieldtype: "Data",
			placeholder: "Enter",
		},
		{
			fieldname: "old_water_id",
			label: "Old Water ID",
			fieldtype: "Data",
			placeholder: "Enter",
		},
		{
			fieldname: "bill_year",
			label: "Year",
			fieldtype: "Data",
			placeholder: "Enter",
			read_only: 1,
		},
		{
			fieldname: "month",
			label: "Month",
			fieldtype: "Int",
			placeholder: "Enter",
			read_only: 1,
		},

	]
}


let remove_pagination_and_table_container = () =>{
	$('.pagination-container').remove();
	$('#connection_table').remove();
}

let validate_filters = (page) => {
	mandatory_feilds = []
	if (!page.ulb.get_value()) {
		frappe.msgprint(__("Please Enter ULB"))
		return false
	}


	return true
}