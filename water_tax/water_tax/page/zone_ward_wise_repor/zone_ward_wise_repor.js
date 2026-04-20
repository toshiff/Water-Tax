
    frappe.pages['zone_ward_wise_repor'].on_page_show = function(wrapper) {
        $(wrapper).empty();
        var page = frappe.ui.make_app_page({
            parent: wrapper,
            title: __('Water Collection Report '),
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
                fieldname: 'from_date',
                label: __('From Date'),
                fieldtype: 'Date',
                placeholder: "Select from date",
                reqd:true
            },
            {
                fieldname: 'to_date',
                label: __('To Date'),
                fieldtype: 'Date',
                placeholder: "Select to date",
                reqd:true
            },
            {
                fieldname: "user_id",
                label: "Collected By",
                fieldtype: "Link",
                options: "User",
                placeholder: "User ID",
                reqd: false,
            },
            { 
                fieldname: "ward", 
                label: "Ward", 
                fieldtype: "Link", 
                options: "Ward", 
                placeholder: "Select", 
                get_query: function() {
                    return {
                        query: "property_tax.controllers.queries.get_ward_filter",
                        filters: {
                            ulb_city_code: page.ulb_city_code.get_value()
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
                get_query: function() {
                    return {
                        query: "property_tax.controllers.queries.get_zone_filter",
                        filters: {
                            ulb_city_code: page.ulb_city_code.get_value()
                        }
                    };
                }
            },
            {
                fieldname: "collection_usage_type",
                label: "Collection Usage Type",
                fieldtype: "Link",
                options: "Water Usage Type",
                placeholder: "Select",
              },
              {
                fieldname: "billing_type",
                label: "Billing Type",
                fieldtype: "Select",
                options: ['','Flat', 'Metered'],
                placeholder: "Select",
            },
        ];
    
        const filter_group = $('<div class="row"></div>').appendTo(page.body);
        search_filters.forEach(filter => {
            const field_wrapper = $('<div class="col-md-3"></div>').appendTo(filter_group);
            const field = frappe.ui.form.make_control({
                df: {
                    ...filter,
                    get_query: (filter.fieldname === "user_id" && frappe.session.user !="Administrator") ? function() {
                        return {
                            query: "water_tax.utils.report_function.get_all_clerk_ulb_wise",
                        };
                    } : null,
                  
                },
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
                	<button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">${__('Clear')}</button>
                    <button class="btn btn-primary search-btn btn-md px-5" id="search_btn">${__('Search')}</button>
                </div>
            </div>
        `).appendTo(page.body);
    
        $('#search_btn').on('click', function () {
            if (!validate_filters(page)) return;
            page.current_page = 1;
            search_consumser(gather_filters(page), page);
        });
    
        function validate_filters(page) {
            const from_date = page.from_date.get_value();
            const to_date = page.to_date.get_value();
            if (from_date > to_date) {
                frappe.msgprint(__('From Date cannot be greater than To Date'));
                return false;
            }
            return true;
        }
    
        function gather_filters(page) {
            const filters = {};
            search_filters.forEach(filter => {
                if (page[filter.fieldname].get_value()){
                    filters[filter.fieldname] = page[filter.fieldname].get_value();
                }
            });
            return filters;
        }
    
        function search_consumser(filters, page) {
            page.body.find('.result-container').remove();
            page.body.find('.pagination-container').remove();
            page.body.find('#downloadPdfBtnGroup').remove();
    
            frappe.call({
                method: 'water_tax.water_tax.page.zone_ward_wise_repor.zone_ward_wise_report.get_transactions',
                args: { ...filters, page: page.current_page, page_size: page.page_size },
                freeze: true,
                freeze_message: __("Searching..."),
                callback: function (r) {
                    if (r.message && r.message.results) {
                        page.total_results = r.message.total_results;
        
                        if (page.total_results > 0) {
                            filter_group.hide();
                            $(page.body).find('.form-section-heading').hide();
                            button_group.hide();
                            $(`<h4 class="form-section-heading">${__('MIS')}</h4>`).appendTo(page.body);
                            const excelPdfButtonGroup = $(`
                                <div class="form-group row" id="downloadPdfBtnGroup" style="margin-bottom: 10px;">
                                    <div class="col-sm-12 text-right">
                                     <button class="btn btn-sm btn-primary" style="margin-right: 10px;" id="downloadwardPDFBtn">
                                            <i class="fa fa-file-pdf-o" aria-hidden="true"></i>
                                            ${__('Ward Wise PDF')}
                                        </button>
                                      <button class="btn btn-sm btn-primary" style="margin-right: 10px;" id="downloadPDFBtn">
                                            <i class="fa fa-file-pdf-o" aria-hidden="true"></i>
                                            ${__('All PDF')}
                                        </button>
                                           <button class="btn btn-sm btn-success" style="margin-right: 10px;" id="downloadwardExcelBtn">
                                            <i class="fa fa-file-excel-o" aria-hidden="true"></i>
                                            ${__('Ward Wise Excel')}
                                        </button>
                                        <button class="btn btn-sm btn-success" style="margin-right: 10px;" id="downloadExcelBtn">
                                            <i class="fa fa-file-excel-o" aria-hidden="true"></i>
                                            ${__('All Excel')}
                                        </button>
                                    </div>
                                </div>
                            `).appendTo(page.body);
        
                            $('#downloadwardPDFBtn').on('click', function () {
                                downloadFile({ ...filters, detail: true },'pdf');
                            });
                            $('#downloadPDFBtn').on('click', function () {
                                downloadFile(filters,'pdf');
                            });
                            $('#downloadwardExcelBtn').on('click', function () {
                                downloadFile({ ...filters, detail: true },'excel');
                            });
    
                            $('#downloadExcelBtn').on('click', function () {
                                downloadFile(filters,'excel');
    
                            });
                        }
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
                { id: 'ulb', name: `<b>${__('ULB Code')}</b>`, align: 'center', width: 100, editable: false },
                { id: 'ulb_name', name: `<b>${__('ULB Name')}</b>`, align: 'center', width: 200, editable: false },
                { id: 'name', name: `<b>${__('Receipt No.')}</b>`, align: 'center', width: 150, editable: false },
                { id: 'water_connection', name: `<b>${__('Connection ID')}</b>`, align: 'center', width: 150, editable: false },
                { id: 'old_water_id', name: `<b>${__('Old Water ID')}</b>`, align: 'center', width: 150, editable: false },
                { id: 'consumer_name', name: `<b>${__('Consumer Name')}</b>`, align: 'center', width: 150, editable: false },
                { id: 'mobile_number', name: `<b>${__('Mobile Number')}</b>`, align: 'center', width: 100, editable: false },
                {
                    id: 'arrear_collection',
                    name: `<b>${__('Arrear Collection')}</b>`,
                    format: val => frappe.format(val, { fieldtype: 'Currency' }) || '',
                    align: 'right',
                    width: 150,
                    editable: false
                },
                {
                    id: 'current_year_collection',
                    name: `<b>${__('Current Collection')}</b>`,
                    format: val => frappe.format(val, { fieldtype: 'Currency' }) || '',
                    align: 'right',
                    width: 150,
                    editable: false
                },
                {
                    id: 'rebate_amount',
                    name: `<b>${__('Rebate')}</b>`,
                    format: val => frappe.format(val, { fieldtype: 'Currency' }) || '',
                    align: 'right',
                    width: 150,
                    editable: false
                },
                {
                    id: 'discount_amount',
                    name: `<b>${__('Lok Adalat Discount')}</b>`,
                    format: val => frappe.format(val, { fieldtype: 'Currency' }) || '',
                    align: 'right',
                    width: 150,
                    editable: false
                },
                {
                    id: 'advance',
                    name: `<b>${__('Advance')}</b>`,
                    format: val => frappe.format(val, { fieldtype: 'Currency' }) || '',
                    align: 'right',
                    width: 150,
                    editable: false
                },
                {
                    id: 'tax_amount',
                    name: `<b>${__('Collected Amount')}</b>`,
                    format: val => frappe.format(val, { fieldtype: 'Currency' }) || '',
                    align: 'right',
                    editable: false,
                    width: 150
                },
                { id: 'mode_of_collection', name: `<b>${__('Mode of Collection')}</b>`, align: 'center', width: 150, editable: false },
                { id: 'collection_type', name: `<b>${__("Collection Type")}</b>`, align: 'center', width: 150, editable: false },
                { id: 'connection_usage_type', name: `<b>${__("Collection Usage Type")}</b>`, align: 'center', width: 150, editable: false },
                { id: 'payment_status', name: `<b>${__("Payment Status")}</b>`, align: 'center', width: 150, editable: false },
                { id: 'creation', name: `<b>${__('Collection Date')}</b>`, align: 'center', width: 150, editable: false },
                { id: 'billing_type', name: `<b>${__('Billing Type')}</b>`, align: 'center', width: 150, editable: false },
                { id: 'connection_size', name: `<b>${__('Connection Size')}</b>`, align: 'center', width: 150, editable: false },
                { id: 'owner', name: `<b>${__('Collected By')}</b>`, align: 'center', width: 150, editable: false },
                { id: 'ward', name: `<b>${__('Ward')}</b>`, align: 'center', width: 70, editable: false },
                { id: 'zone', name: `<b>${__('Zone')}</b>`, align: 'center', width: 70, editable: false },
                { id: 'address', name: `<b>${__('Address')}</b>`, align: 'center', width: 200, editable: false },
                { id: 'remarks', name: `<b>${__('Remarks')}</b>`, align: 'center', width: 200, editable: false },   
                { id: 'cheque_issue_date', name: `<b>${__('Cheque Issue Date')}</b>`, align: 'center', width: 200, editable: false },
                { id: 'cheque_number', name: `<b>${__('Cheque Number')}</b>`, align: 'center', width: 200, editable: false },
                { id: 'bank_name', name: `<b>${__('Bank Name')}</b>`, align: 'center', width: 200, editable: false },
                { id: 'cheque_status', name: `<b>${__('Cheque Status')}</b>`, align: 'center', width: 200, editable: false }

            ];
        
            const datatable = new frappe.DataTable(result_container[0], {
                columns: columns,
                data: results,
                serialNoColumn: true,
                layout: 'fixed',
                checkboxColumn: false,
                noDataMessage: __('No Data Found')
            });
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
                        search_consumser(filters, page);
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
                        search_consumser(filters, page);
                    }
                });
        }
    
        function display_no_results_message(page) {
            const result_container = $('<div class="result-container"></div>').appendTo(page.body);
            result_container.append(`<p class="text-center">${__('No results found for the given filters.')}</p>`);
        }
    
    
        function downloadFile(filters, for_download) {
            const api_url = filters.detail ? 
            '/api/method/water_tax.water_tax.page.zone_ward_wise_repor.zone_ward_wise_report.get_collection_summary':
            '/api/method/water_tax.water_tax.page.zone_ward_wise_repor.zone_ward_wise_report.get_transactions';


            const data = { ...filters };
    
            if (for_download === 'excel') {
                data.for_excel = true;
            } else if (for_download === 'pdf') {
                data.for_pdf = true;
            }
            const queryString = new URLSearchParams(data).toString();
            window.open(api_url + "?" + queryString, "_blank");
        }
    }
    
    