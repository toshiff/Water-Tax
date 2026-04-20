frappe.pages['change-in-meter-read'].on_page_show = function(wrapper) {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __('Change meter reading'),
		single_column: true
	});
    
	page.clear_actions();
    page.clear_menu();
    page.clear_custom_actions();
    $(page.body).addClass("page-layout-main-section");

	const search_filters = [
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
			label: "Meter Connection ID",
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
			fieldname: "ward", 
            label: "Ward", 
            fieldtype: "Link", 
            options: "Ward", 
            placeholder: "Select" , 
            get_query: function() {
                return {
                    query: "property_tax.controllers.queries.get_ward_filter",
                    filters: {
                        ulb_city_code: page.ulb.get_value()
                    }
                };
            }
		},
		{ 
			fieldname: "zone", 
			label: "Zone", 
			fieldtype: "Link", 
			options: "Zone", 
			placeholder: "Select" , 
			get_query: function() {
				return {
					query: "property_tax.controllers.queries.get_zone_filter",
					filters: {
						ulb_city_code: page.ulb.get_value()
					}
				};
			}
		},
		{ 
			fieldname: "colony", 
			label: "colony", 
			fieldtype: "Link", 
			options: "colony", 
			placeholder: "Select" , 
			get_query: function() {
				return {
					query: "property_tax.controllers.queries.get_colony_filter",
					filters: {
						ulb_city_code: page.ulb.get_value(),
						ward: page.ward.get_value()
					}
				};
			}
		},
		{
			fieldname: "mobile_number",
			label: "Mobile Number",
			fieldtype: "Data",
			placeholder: "Enter"
		},

    ];

	const filter_group = $('<div class="row"></div>').appendTo(page.body);

    search_filters.forEach(filter => {
        const field_wrapper = $('<div class="col-md-3"></div>').appendTo(filter_group);
        const field = frappe.ui.form.make_control({
            df: filter,
            parent: field_wrapper,
            render_input: true
        });
        field.refresh();
        page[filter.fieldname] = field;
        if(frappe.session.user!="Administrator") {
            frappe.call({
              method: 'frappe.client.get_value',
              args: {
              'doctype': 'User Permission',
              'filters': {'user': frappe.session.user, 'allow': "ULB"},
              'fieldname': [
                'for_value'
              ]
              },
              callback: function(r) {
              if (!r.exc) {
                page["ulb"].set_value(r.message.for_value);
              }
              }
              });
          }
    });

	const button_group = $(`
        <div class="form-group row">
            <div class="col-sm-12 text-right">
                <button class="btn btn-primary search-btn btn-md px-5" id="search_btn">${__('Search')}</button>
            </div>
        </div>
    `).appendTo(page.body);

    $('#search_btn').on('click', function () {
        if (!validate_filters(page)) return;
        page.current_page = 1;
        page.page_size = 10;
		get_metered_connections(gather_filters(page), page)
    });

	function validate_filters(page) {
		if (!page.ulb.get_value()) {
			frappe.msgprint({
				title: __('Warning'),
				indicator: 'orange',
				message: __('Please select a ULB before searching.')
			});
			return;  
		}
        return true;
    }

	function gather_filters(page) {
        const filters = {};
        search_filters.forEach(filter => {
            filters[filter.fieldname] = page[filter.fieldname].get_value();
        });
        return filters;
    }

	function get_metered_connections(filters, page) {
        remove_pagination_and_table_container()

        additional_filters = {meter_number: ["not in", ["", "null"]]}

        frappe.call({
            method: 'water_tax.api.water_connection.get_connections2',
            args: { ...filters, page: page.current_page, additional_filters, page_size: page.page_size },
            freeze: true,
            freeze_message: __("Searching..."),
            callback: function (r) {
                if (r.message && r.message.results) {
                    page.total_results = r.message.total_results;
                    display_results(r.message.results, page);
                    create_pagination_controls(filters, page);
                } else {
                    display_no_results_message(page);
                }
            }
        });
	}

    function display_results(results, page) {
        if (results.length === 0) {
            display_no_results_message(page);
            return;
        }
		
        const result_container = $('<div id="connection_table"></div>').appendTo(page.body);
        page.data_for_table = results; 

        const columns = [
            { id: 'name', name: __('Consumer ID'), width: 150, editable: false },
			{ id: 'old_id', name: __('Old Id'), width: 150, editable: false },
            { id: 'applicant_name_english', name: __('Consumer Name'), width: 150, editable: false },
			{ id: 'ward', name: __('Ward'), width: 100, editable: false },
            { id: 'zone', name: __('Zone'), width: 100, editable: false },
            { id: 'colony', name: __('Colony'), width: 150, editable: false },
            { id: 'mobile_number', name: __('Mobile No.'), width: 150, editable: false },
			{ id: 'meter_number', name: __('Meter Number'), width: 150, editable: false },
            { id: 'connection_type', name: __('connection Type'), width: 150, editable: false },
            { id: 'water_usage_type', name: __('Usage Type'), width: 150, editable: false },
            { id: 'water_usage_sub_type', name: __('Usage Sub Type'), width: 150, editable: false },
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
                    water_connection_id: rowData.name,
                };
                frappe.new_doc("Change in Meter Reading");
            }
        }); 
    
        $(result_container).find('.dt-cell__content').css({ 'text-align': 'center' });
    }

    function create_pagination_controls(filters, page) {
        const total_pages = Math.ceil(page.total_results / page.page_size);
        if (total_pages === 0) return;

        const pagination_container = $('<div class="pagination-container text-center" style="margin-top: 20px;"></div>').appendTo(page.body);

        $('<button id="prev_btn" class="btn btn-secondary">Previous</button>')
            .appendTo(pagination_container)
            .prop('disabled', page.current_page === 1)
            .on('click', function () {
                if (page.current_page > 1) {
                    page.current_page--;
					get_metered_connections(filters, page)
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
					get_metered_connections(filters, page)
                }
            });
    }

    function display_no_results_message(page) {
        const result_container = $('<div class="result-container"></div>').appendTo(page.body);
        result_container.append(`<p class="text-center">${__('No results found for the given filters.')}</p>`);
    }

}

let remove_pagination_and_table_container = () =>{
	$('.pagination-container').remove();
	$('#connection_table').remove();
}