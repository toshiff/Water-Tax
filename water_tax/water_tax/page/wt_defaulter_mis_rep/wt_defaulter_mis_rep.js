
frappe.pages['wt_defaulter_mis_rep'].on_page_show = function(wrapper) {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __('Defaulter Report'),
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
            fieldname: "division",
            label: "Division",
            fieldtype: "Link",
            options: "Division",
          },
        {
            fieldname: "ulb",
            label: "ULB",
            fieldtype: "Link",
            options: "ULB",
            placeholder: "ULB(auto fill per user authorization)",
            reqd: true,
          },
		  {
            fieldname: "water_id",
            label: "Connection ID",
            fieldtype: "Data",
            placeholder: "Enter Water ID",
          },
         
        { fieldname: "ward", 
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
          { fieldname: "zone", 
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
            fieldname: "months",
            label: "Due From (In Month)",
            fieldtype: "Select",
            options: [" ",6,12,18,24],
            placeholder: "Select Month",
          },
    ];

	const filter_group = $('<div class="row"></div>').appendTo(page.body);
    search_filters.forEach(filter => {
        const field_wrapper = $('<div class="col-md-4"></div>').appendTo(filter_group);
        const field = frappe.ui.form.make_control({
            df: {
                ...filter,
                get_query: (filter.fieldname === "ulb" && frappe.session.user !== "Administrator") ? function() {
                    return {
                        query: "water_tax.utils.report_function.get_division_wise_ulb",
                        filters: {
                            division: page.division.get_value()
                        }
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

	function search_consumser(filters, page) {
        page.body.find('.result-container').remove();
        page.body.find('.pagination-container').remove();
		page.body.find('#downloadPdfBtnGroup').remove();

        frappe.call({
            method: 'water_tax.water_tax.page.wt_defaulter_mis_rep.wt_defaulter_mis_rep.get_consumerdefaulter_data',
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
									<button class="btn btn-sm btn-primary" style="margin-right: 10px;" id="downloadPDFBtn">
										<i class="fa fa-file-pdf-o" aria-hidden="true"></i>
										${__('PDF')}
									</button>
									<button class="btn btn-sm btn-success" style="margin-right: 10px;" id="downloadExcelBtn">
										<i class="fa fa-file-excel-o" aria-hidden="true"></i>
										${__('Excel')}
									</button>
								</div>
							</div>
						`).appendTo(page.body);
    
						$('#downloadPDFBtn').on('click', function () {
							downloadFile(filters,'pdf');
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
            { id: 'ulb', name: `<b>${__('ULB Code')}</b>`, width: 100, editable: false },
            { id: 'ulb_name', name: `<b>${__('ULB Name')}</b>`, width: 200, editable: false },
            { id: 'name', name: `<b>${__('Water ID')}</b>`, width: 150, editable: false },
            { id: 'applicant_name_english', name: `<b>${__('Consumer Name')}</b>`, width: 200, editable: false },
            { id: 'current_amount', name: `<b>${__('Current Amount')}</b>`, format: val => frappe.format(val, { fieldtype: 'Currency' }) || '', width: 150, editable: false },
            { id: 'penalty', name: `<b>${__('Penalty')}</b>`, format: val => frappe.format(val, { fieldtype: 'Currency' }) || '', width: 150, editable: false },
            { id: 'arrear', name: `<b>${__('Arrear Amount')}</b>`, format: val => frappe.format(val, { fieldtype: 'Currency' }) || '', width: 150, editable: false },
            { id: 'total_due_amount', name: `<b>${__('Total Due Amount')}</b>`, format: val => frappe.format(val, { fieldtype: 'Currency' }) || '', width: 180, editable: false },
            { id: 'due_from', name: `<b>${__('Due From')}</b>`, width: 120, editable: false },
            { id: 'zone', name: `<b>${__('Zone')}</b>`, width: 70, editable: false },
            { id: 'ward', name: `<b>${__('Ward')}</b>`, width: 70, editable: false },
            { id: 'colony', name: `<b>${__('Colony')}</b>`, width: 200, editable: false },
            { id: 'mobile_number', name: `<b>${__('Mobile No.')}</b>`, width: 150, editable: false },
            { id: 'locality_english', name: `<b>${__("Address")}</b>`, width: 150, editable: false },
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
		const api_url = '/api/method/water_tax.water_tax.page.wt_defaulter_mis_rep.wt_defaulter_mis_rep.get_consumerdefaulter_data';
		const data = { ...filters };

        if (for_download === 'excel') {
            data.for_excel = true;
        } else if (for_download === 'pdf') {
            data.for_pdf = true;
        }
        open_url_post(api_url, data);
	}
}