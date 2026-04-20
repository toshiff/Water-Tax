
frappe.pages['wt_consumerlist_mis'].on_page_show = function (wrapper) {
    $(wrapper).empty();
    var page = frappe.ui.make_app_page({
        parent: wrapper,
        title: __('Consumer List'),
        single_column: true
    });

    page.current_page = 1;
    page.page_size = 50;
    page.total_results = 0;
    page.clear_actions();
    page.clear_menu();
    page.clear_custom_actions();
    $(page.body).addClass("page-layout-main-section");

    $(`<h4 class="form-section-heading"></h4>`).appendTo(page.body);

    const search_filters = [

        {
            fieldname: "ulb",
            label: "ULB",
            fieldtype: "Link",
            options: "ULB",
            placeholder: "ULB(auto fill per user authorization)",
        },
        {
            fieldname: "ward",
            label: "Ward",
            fieldtype: "Link",
            options: "Ward",
            placeholder: "Select",
            get_query: function () {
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
            placeholder: "Select",
            get_query: function () {
                return {
                    query: "property_tax.controllers.queries.get_zone_filter",
                    filters: {
                        ulb_city_code: page.ulb.get_value()
                    }
                };
            }
        },
        {
            fieldname: "billing_type",
            label: "Billing Type",
            fieldtype: "Link",
            options: "Water Billing Type",
            hidden: false
        },
        {
            fieldname: "division",
            label: "Division",
            fieldtype: "Link",
            options: "Division",
            hidden: true
        },
    ];

    const filter_group = $('<div class="row"></div>').appendTo(page.body);
    search_filters.forEach(filter => {
        const field_wrapper = $('<div class="col-md-3"></div>').appendTo(filter_group);
        const field = frappe.ui.form.make_control({
            df: {
                ...filter
            },
            parent: field_wrapper,
            render_input: true
        });
        field.refresh();
        page[filter.fieldname] = field;

        field.df.onchange = function () {
			page.body.find('.result-container').remove();
		};

        if (frappe.session.user != "Administrator") {
            frappe.call({
                method: 'frappe.client.get_value',
                args: {
                    'doctype': 'User Permission',
                    'filters': { 'user': frappe.session.user, 'allow': "ULB" },
                    'fieldname': [
                        'for_value'
                    ]
                },
                callback: function (r) {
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
                <button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">${__('Clear')}</button>
                <button class="btn btn-primary search-btn btn-md px-5" id="consumer_list_search_btn">${__('Search')}</button>
            </div>
        </div>
    `).appendTo(page.body);

    $('#consumer_list_search_btn').on('click', function () {
        page.current_page = 1;
        search_consumser(gather_filters(page), page);
    });

    $('#clear_btn').on('click', function () {
		page.body.find('.result-container').hide();
		search_filters.forEach(filter => {
			page[filter.fieldname].set_value('');
		});
	});



    function gather_filters(page) {
        const filters = {};
        search_filters.forEach(filter => {
            filters[filter.fieldname] = page[filter.fieldname].get_value();
        });
        return filters;
    }

    function search_consumser(filters, page) {
        page.body.find('.result-container').remove();
        page.body.find('.pagination-container').remove();
        page.body.find('#downloadPdfBtnGroup').remove();

        frappe.call({
            method: 'water_tax.water_tax.page.wt_consumerlist_mis.wt_consumerlist_mis.get_consumerlist_data',
            args: { ...filters, page: page.current_page, page_size: page.page_size },
            freeze: true,
            freeze_message: __("Searching..."),
            callback: function (r) {
                if (r.message && r.message.results.length > 0) {
                    filter_group.hide();
                    $(page.body).find('.form-section-heading').hide();
                    button_group.hide();
                    $(`<h4 class="form-section-heading">${__('MIS')}</h4>`).appendTo(page.body);
                    const excelPdfButtonGroup = $(`
							<div class="form-group row" id="downloadPdfBtnGroup" style="margin-bottom: 10px;">
								<div class="col-sm-12 text-right">
									<button class="btn btn-sm btn-primary" style="margin-right: 10px;" id="downloadPDFBtn">
										<i class="fa fa-file-pdf-o" aria-hidden="true"></i>
										${__('PDF')}
									</button>
									<button class="btn btn-sm btn-success" style="margin-right: 10px;" id="downloadExcelBtn">
										<i class="fa fa-file-excel-o" aria-hidden="true"></i>
										${__('Excel')}
									</button>
                                    <button class="btn btn-sm btn-info" style="margin-right: 10px;" id="downloadviewtn">
										<i class="fa fa-file-pdf-o" aria-hidden="true"></i>
										${__('View Downloaded Report')}
									</button>
                                    <button id="back-to-filter-button-mis" class="btn btn-sm btn-secondary btn-md" style="margin-right: 10px;">
                                        ${__('Back To Filters')}
                                    </button>
								</div>
							</div>
						`).appendTo(page.body);

                    $('#downloadPDFBtn').on('click', function () {
                        downloadFile(filters, 'pdf');
                    });

                    $('#downloadExcelBtn').on('click', function () {
                        downloadFile(filters, 'excel');

                    });

                    $('#downloadviewtn').on('click', function () {
                        water_consumer_list(filters, page);
                    });

                    $('#back-to-filter-button-mis').on('click', function () {
                        back_to_filters(page)
                        filter_group.show();
                        button_group.show();
                    });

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

        const result_container = $('<div class="transaction-table result-container" style="margin-top: 20px;"></div>').appendTo(page.body);

        const columns = [
            { id: 'ulb', name: `<b>${__('ULB Code')}</b>`, width: 80, editable: false },
            { id: 'ulb_name', name: `<b>${__('ULB Name')}</b>`, width: 150, editable: false },
            { id: 'name', name: `<b>${__('Water ID')}</b>`, width: 150, editable: false },
            { id: 'old_water_id', name: `<b>${__('Old Water ID')}</b>`, width: 150, editable: false },
            { id: 'applicant_name_english', name: `<b>${__('Consumer Name')}</b>`, width: 200, editable: false },
            { id: 'zone', name: `<b>${__('Zone')}</b>`, width: 60, editable: false },
            { id: 'ward', name: `<b>${__('Ward')}</b>`, width: 70, editable: false },
            { id: 'colony', name: `<b>${__('Colony')}</b>`, width: 200, editable: false },
            { id: 'locality_english', name: `<b>${__("Address")}</b>`, width: 200, editable: false },
            { id: 'mobile_number', name: `<b>${__('Mobile No.')}</b>`, width: 120, editable: false },
            { id: 'property', name: `<b>${__('Property ID')}</b>`, width: 150, editable: false },
            { id: 'connection_type', name: `<b>${__('Connection Type')}</b>`, width: 150, editable: false },
            { id: 'water_usage_type', name: `<b>${__('Connection Usage Type')}</b>`, width: 150, editable: false },
            { id: 'water_usage_sub_type', name: `<b>${__('Connection Usage Sub Type')}</b>`, width: 150, editable: false },
            { id: 'billing_type', name: `<b>${__('Billing Type')}</b>`, width: 150, editable: false },
            { id: 'connection_size', name: `<b>${__('Connection Size')}</b>`, width: 80, editable: false }
        ];


        const datatable = new frappe.DataTable(result_container[0], {
            columns: columns,
            data: results,
            serialNoColumn: true,
            layout: 'fixed',
            checkboxColumn: false,
            noDataMessage: __('No Data Found')
        });

        $(result_container).find('.dt-cell__content').css({ 'text-align': 'center' });
    }

    function create_pagination_controls(filters, page) {

        const pagination_container = $('<div class="pagination-container text-center" style="margin-top: 20px;"></div>').appendTo(page.body);

        $('<button id="prev_btn" class="btn btn-secondary">Previous</button>')
            .appendTo(pagination_container)
            .prop('disabled', page.current_page === 1)
            .on('click', function () {
                if (page.current_page > 1) {
                    page.current_page--;
                    search_consumser(filters, page);
                }
            });

        $('<span class="mx-2">')
            .text(__('Page {0}', [page.current_page]))
            .appendTo(pagination_container);

        $('<button id="next_btn" class="btn btn-secondary">Next</button>')
            .appendTo(pagination_container)
            .on('click', function () {
                if (page.current_page < total_pages) {
                    page.current_page++;
                    search_consumser(filters, page);
                }
            });
    }

    function display_no_results_message(page) {
        const result_container = $('<div class="result-container"></div>').appendTo(page.body);
        result_container.append(`<p class="text-center">${__('No results found for the given filters.')}</p>`);
    }

    function downloadFile(filters, for_download) {
        
        frappe.call({
            method: 'water_tax.water_tax.page.wt_consumerlist_mis.wt_consumerlist_mis.get_consumer_count',
            args: { ...filters,
                for_pdf: (for_download === 'pdf') ? 1 : 0,
                for_excel: (for_download === 'excel') ? 1 : 0
             },
            freeze: true,
            freeze_message: __('Searching...'),
            
            callback: function (r) {
                const count = r.message;
                if (count > 20000) {
                    let dialog = frappe.msgprint({
                        title: __('Background Download Started'),
                        message: __('Records are more than 20,000. The report is being generated in the background. Click below to view downloads.'),
                        indicator: 'orange',
                        primary_action: {
                            label: __('View Downloaded Report'),
                            action() {
                                water_consumer_list(filters, page);
                                dialog.hide();
                            }
                        }
                    });
                    
                    
                } 
                else {
                    const api_url = '/api/method/water_tax.water_tax.page.wt_consumerlist_mis.wt_consumerlist_mis.get_consumerlist_data';
                    const data = { ...filters };
                    if (for_download === 'excel') {
                        data.for_excel = true;
                    } 
                    if (for_download === 'pdf') {
                        data.for_pdf = true;
                    }
                    open_url_post(api_url, data);
                }
            }
        });
    }
    
}

function back_to_filters(page) {
    page.body.find('.result-container').remove();
    page.body.find('.pagination-container').remove();
    page.body.find('#downloadPdfBtnGroup').remove();
    $(page.body).find('.form-section-heading').hide();
}

function water_consumer_list(filters, page) {
    page.body.find('.result-container').remove();
    page.body.find('.pagination-container').remove();
    frappe.call({
        method: 'water_tax.water_tax.page.wt_consumerlist_mis.wt_consumerlist_mis.get_downloaded_report_file',
        args: { ...filters, page: page.current_page, page_size: page.page_size },
        freeze: true,
        freeze_message: __("Searching..."),
        callback: function (r) {
            if (r.message && r.message.results) {
                page.total_results = r.message.total_results;
                display_consumer_results(r.message.results, page);
                create_pagination_controls(filters, page);
            } else {
                display_no_dlfresults_message(page);
            }
        }
    });
}

function display_consumer_results(results, page) {
    $('#downloadPDFBtn, #downloadExcelBtn').hide();
    page.body.find('.result-container').remove();
    if (results.length === 0) {
        display_no_dlfresults_message(page);
        return;
    }
   
    const result_container = $('<div class="transaction-table result-container" style="margin-top: 20px;"></div>').appendTo(page.body);

    const columns = [
        { id: 'generated_date', name: __('Date'), format: val => frappe.format(val, { fieldtype: 'Date' }) || '', width: 150 },
        { id: 'generated_time', name: __('Time'), format: val => frappe.format(val, { fieldtype: 'Time' }) || '', width: 150 },
        { id: 'owner', name: __('Downloaded By'), width: 200, editable: false },
        { id: 'file_type', name: __('Excel/PDF'), width: 150, editable: false },
        { id: 'status', name: __('Status'), width: 150, editable: false },
        { id: 'attach_file', name: __('File'), width: 300, editable: false, format: value => value ? `<a class="btn btn-primary" href="${value}" target="_blank">${__('Download File')}</a>` : '-' }
    ];

    page.data_for_table = results;

    const datatable = new frappe.DataTable(result_container[0], {
        columns: columns,
        data: results,
        serialNoColumn: true,
        layout: 'fixed',
        checkboxColumn: false,
        noDataMessage: __('No Data Found')
    });

    $(result_container).find('.dt-cell__content').css({ 'text-align': 'center' });
}
function display_no_dlfresults_message(page) {
    const result_container = $('<div class="result-container"></div>').appendTo(page.body);
    result_container.append(`<p class="text-center">${__('No results found for the given filters.')}</p>`);
}