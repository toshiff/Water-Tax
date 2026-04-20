frappe.pages['credit-modification-water'].on_page_show = function(wrapper) {
    $(wrapper).empty();
    var page = frappe.ui.make_app_page({
        parent: wrapper,
        title: 'Credit Modification',
        single_column: true
    });

    page.start = 0;
	page.clear_actions();
	page.clear_menu();
	page.clear_custom_actions();
    $(page.body).addClass("page-layout-main-section");


    $('<h4 class="form-section-heading">Search Criteria</h4>').appendTo(page.body);

    // Filter Section
    const filters = [
        { fieldname: 'ulb', label: 'ULB Code', fieldtype: 'Link', options: 'ULB', reqd: true, placeholder: "Auto Come" },
        { fieldname: 'connection_id', label: 'Water Connection ID', fieldtype: 'Data', options: '', placeholder: "Enter Water ID"},
        { fieldname: 'old_water_id', label: 'Old Water ID', fieldtype: 'Data', placeholder: "Old Enter Id" },
        { fieldname: 'ward_search', label: 'Ward', fieldtype: 'Link', options: 'Ward', placeholder: "Enter Ward", get_query: function() {
			return {
				query: "property_tax.controllers.queries.get_ward_filter",
				filters: {
					ulb_city_code: page.ulb.get_value()
				}
			};
	  	}},
        { fieldname: 'zone_search', label: 'Zone', fieldtype: 'Link', options: 'Zone', placeholder: "Enter Zone", get_query: function() {
			return {
				query: "property_tax.controllers.queries.get_zone_filter",
				filters: {
					ulb_city_code: page.ulb.get_value()
				}
			};
	  	}},
        { fieldname: 'colony_search', label: 'Colony', fieldtype: 'Link', options: 'Colony', placeholder: "Select", 
            get_query: function() {
                return {
                    query: "property_tax.controllers.queries.get_colony_filter",
                    filters: {
                        ulb_city_code: page.ulb.get_value(),
                        ward: page.ward_search.get_value()
                    }
                };
		}
        },
        { fieldname: 'address_search', label: 'Address', fieldtype: 'Data', placeholder: "Enter Address" },
        { fieldname: 'mobile_search', label: 'Mobile Number', fieldtype: 'Data', placeholder: "Enter Mobile No." },
        { fieldname: 'consumer_name', label: 'Consumer Name', fieldtype: 'Data', placeholder: "Enter Consumer Name" },
        { fieldname: 'property_id', label: 'Property ID', fieldtype: 'Data', placeholder: "Enter Property Id" },
    ];

    const filter_group = $('<div class="row"></div>').appendTo(page.body);
    filters.forEach(filter => {
        const field_wrapper = $('<div class="col-md-3"></div>').appendTo(filter_group);
        const field = frappe.ui.form.make_control({
            df: filter,
            parent: field_wrapper,
            render_input: true
        });
        field.refresh();
        page[filter.fieldname] = field;
    });

    // Clear all filters when the ULB data is changed
    page.ulb.df.onchange = function() {
        filters.forEach(filter => {
            if (filter.fieldname !== 'ulb') {
                page[filter.fieldname].set_value('');
            }
        });
        
        if (table_wrapper.datatable) {
            // Clear table
            table_wrapper.datatable.destroy(); 
            table_wrapper.datatable = null;
        }
    };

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

    // Create buttons
    const button_group = $(`
        <div class="form-group row">
            <div class="col-sm-12 text-right">
                <button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">Clear</button>
                <button class="btn btn-primary search-btn btn-md px-5" id="search_btn">Search</button>
            </div>
        </div>
    `).appendTo(page.body);

    const table_wrapper = $('<div id="connection_table"></div>').appendTo(page.body);

    // Add color in table head
    const tableStyles = `
        <style>
            .datatable .dt-header .dt-cell--header .dt-cell__content {
                font-weight: normal;
                background-color: #EEF2FF !important;
            }
        </style>
    `;
    $('head').append(tableStyles);

    // On Search Button Click
    $('#search_btn').on('click', function() {
        // Validate that ULB is filled and at least one other filter is filled
        const ulb_value = page.ulb.get_value();
        const mobile_value = page.mobile_search.get_value();
        const isAnyOtherFilterFilled = filters.some(filter => 
            filter.fieldname !== 'ulb' && page[filter.fieldname].get_value()
        );

        if (!ulb_value) {
            frappe.msgprint({
                title: __('Validation Error'),
                message: __('ULB is required.'),
                indicator: 'red'
            });
            return;
        }

        if (!isAnyOtherFilterFilled) {
            frappe.msgprint({
                title: __('Validation Error'),
                message: __('At least one other search filter must be filled.'),
                indicator: 'red'
            });
            return;
        }

        // Validate 10-digit mobile number
        if (mobile_value && !/^\d{10}$/.test(mobile_value)) {
            frappe.msgprint({
                title: __('Validation Error'),
                message: __('Please enter a valid 10-digit mobile number.'),
                indicator: 'red'
            });
            return;
        }

        get_water_details({
            doc: {
                ulb: ulb_value,
                connection_id: page.connection_id.get_value(),
                old_water_id: page.old_water_id.get_value(),
                zone_search: page.zone_search.get_value(),
                ward_search: page.ward_search.get_value(),
                colony_search: page.colony_search.get_value(),
                address_search: page.address_search.get_value(),
                mobile_search: mobile_value,
                consumer_name: page.consumer_name.get_value(),
                property_id: page.property_id.get_value(),
            },
            table_wrapper: table_wrapper,
            page: page
        });
    });

    $('#clear_btn').on('click', function() {
        if (table_wrapper.datatable) {
            // Clear table
            table_wrapper.datatable.destroy(); 
            table_wrapper.datatable = null;
        }
    
        // Clear all search filters
        filters.forEach(filter => {
            page[filter.fieldname].set_value('');
        });
    });    
}

// Fetch data
function get_water_details({ doc, table_wrapper, page }) {
    let progressDisplayed = false; 
	setTimeout(() => {
	if (!progressDisplayed) {
        progressDisplayed = true; // Set the flag to true
        let totalDuration = 100000; // Total duration in milliseconds
        let intervalTime = 200; // Update interval in milliseconds
        let progress = 0; 
        let intervalCount = totalDuration / intervalTime;

        let interval = setInterval(() => {
            progress += (100 / intervalCount);           
            frappe.show_progress(__('Loading...'), Math.min(progress, 100)); // Ensure progress does not exceed 100%     
        }, intervalTime);

    if (table_wrapper.datatable) {
        table_wrapper.datatable.destroy(); 
        table_wrapper.datatable = null;
    }
    
    frappe
        .call({
            method: "water_tax.api.water_connection.get_connections",
            args: {
                water_connection: doc.connection_id,
                consumer_name: doc.consumer_name,
                property_id: doc.property_id,
                old_water_id: doc.old_water_id,
                zone: doc.zone_search,
                ward: doc.ward_search,
                colony: doc.colony_search,
                mobile_number: doc.mobile_search,
                ulb: doc.ulb,
                disconnect: 0
            },
        })
        .then((resp) => {
            if (resp.message && resp.message.length > 0) {
                clearInterval(interval); // Clear the progress interval
                frappe.hide_progress(); // Hide the progress pop-up
                const data = resp.message.map(row => ({
                    consumer_id: row.name,
                    old_water_id: row.old_water_id,
                    name1: row.details_of_applicant[0].applicant_name_english,
                    zone: row.zone_names,
                    colony: row.colony_name,
                    ward: row.ward_name,
                    mobile_no: row.details_of_applicant[0].mobile_number,
                    address: row.house_no_english,
                    connection_type: row.connection_type,
                    connection_usage_type: row.water_usage_type,
                    connection_size: row.connection_size,
                }));

                page.data_for_table = data; 

                const columns = [
                    { id: 'consumer_id', name: 'Consumer ID', width: 160 },
                    { id: 'old_water_id', name: 'Old ID', width: 150 },
                    { id: 'name1', name: 'Name', width: 150 },
                    { id: 'zone', name: 'Zone', width: 100 },
                    { id: 'colony', name: 'Colony', width: 150 },
                    { id: 'ward', name: 'Ward', width: 100 },
                    { id: 'mobile_no', name: 'Mobile No.', width: 150 },
                    { id: 'address', name: 'Address', width: 160 },
                    { id: 'connection_type', name: 'Connection Type', width: 150 },
                    { id: 'connection_usage_type', name: 'Connection Usage Type', width: 200 },
                    { id: 'connection_size', name: 'Connection Size', width: 150 },
                ];

                table_wrapper.datatable = new frappe.DataTable(table_wrapper[0], {
                    columns: columns,
                    data: data,
                    layout: 'fixed',
                    inlineFilters: false,
                    cellHeight: 40,
                    headerHeight: 40,
                    classNames: ['custom-table'],
                });

                $(table_wrapper).on('click', '.dt-row', function () {
                    const rowIndex = $(this).data('row-index'); 
                    const rowData = page.data_for_table[rowIndex];

                    if (rowData) {
                        frappe.route_options = {
                            water_id: rowData.consumer_id,
                        };
                        frappe.new_doc("Water Credit Modification");
                    }
                });

            } else {
                clearInterval(interval); // Clear the progress interval
                frappe.hide_progress(); // Hide the progress pop-up
                frappe.msgprint({
                    title: __('No Data Found'),
                    message: __('No records match the search criteria.'),
                    indicator: 'orange'
                });
                // Clear the table area
                table_wrapper.empty();  
            }
        });
    }
}, 100); 
}
