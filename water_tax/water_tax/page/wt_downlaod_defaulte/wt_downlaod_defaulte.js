

frappe.pages['wt_downlaod_defaulte'].on_page_show = function (wrapper) {
    $(wrapper).empty();
    var page = frappe.ui.make_app_page({
        parent: wrapper,
        title: __('Water Charges Defaulter List Download'),
        single_column: true
    });
    page.current_page = 1;
    page.page_size = 50;
    page.total_results = 0;

    page.clear_actions();
    page.clear_menu();
    page.clear_custom_actions();
    $(page.body).addClass("page-layout-main-section");

    const search_filters = [
        { fieldname: 'ulb_city_code', label: __('ULB'), fieldtype: 'Link', options: "ULB",},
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

        field.df.onchange = function () {
            page.body.find('.result-container').remove();
            page.body.find('.pagination-container').remove();
            page.body.find('#downloadExcelBtn').remove();
        };
    });

    let permitted_ulb = frappe.defaults.get_user_permissions();
    const ulb_city_code = permitted_ulb.ULB && permitted_ulb.ULB.length > 0 ? permitted_ulb.ULB[0].doc : null;
    page.ulb_city_code.set_value(ulb_city_code);

    const search_button = $(`
        <div class="form-group row">
            <div class="col-sm-12 text-right">
                <button class="btn btn-primary search-btn btn-md px-5" id="search_btn">${__('Search')}</button>
            </div>
        </div>
    `).appendTo(page.body);
    
    $('#search_btn').on('click', function () {
        page.current_page = 1;
        const filters = gather_default_filters(page);
        water_defaulter_summary_list(filters, page);
    });


    function gather_default_filters(page) {
        const filters = {};
        search_filters.forEach(filter => {
            const value = page[filter.fieldname].get_value();
            if (value && value !== 'undefined') {
                filters[filter.fieldname] = value;
            }
        });
        return filters;
    }
    function water_defaulter_summary_list(filters, page) {
        page.body.find('.result-container').remove();
        page.body.find('.pagination-container').remove();
        frappe.call({
			method: 'water_tax.water_tax.page.wt_downlaod_defaulte.wt_download_defaulte.get_defaulter_details',
            args: { ...filters, page: page.current_page, page_size: page.page_size },
            freeze: true,
            freeze_message: __("Searching..."),
            callback: function (r) {
                if (r.message && r.message.results) {
                    page.total_results = r.message.total_results;
                    display_dflresults(r.message.results, page);
                    create_pagination_controls(filters, page);
                } else {
                    display_no_dlfresults_message(page);
                }
            }
        });
    }

    function display_dflresults(results, page) {

        if (results.length === 0) {
            display_no_dlfresults_message(page);
            return;
        }

        const result_container = $('<div class="transaction-table result-container" style="margin-top: 20px;"></div>').appendTo(page.body);

        const columns = [
            { id: 'generated_date', name: __('Date'), format: val => frappe.format(val, { fieldtype: 'Date' }) || '', width: 130 },
            { id: 'generated_time', name: __('Time'), format: val => frappe.format(val, { fieldtype: 'Time' }) || '', width: 120 },
            { id: 'ulb', name: __('ULB'), width: 110, editable: false },
            { id: 'name_ulb', name: __('ULB Name'), width: 200, editable: false },
            { id: 'ward', name: __('Ward'), width: 200, editable: false },
            { id: 'zone', name: __('Zone'), width: 150, editable: false },
            { id: 'total_records', name: __('Total Records'), width: 150, editable: false },
            { id: 'status', name: __('Status'), width: 150, editable: false },
            { id: 'excel_attachment', name: __('File'), width: 200, editable: false,
                format: value => value ? `<a class="btn btn-primary" href="${value}" target="_blank">${__('Download File')}</a>` : '-' 
            }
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
                    water_defaulter_summary_list(filters, page);
                }
            });

        $('<span class="mx-2">')
            .text(__('Page {0} of {1}', [page.current_page, total_pages]))
            .appendTo(pagination_container);

        $('<button id="prev_btn" class="btn btn-secondary">Next</button>')
            .appendTo(pagination_container)
            .prop('disabled', page.current_page === total_pages)
            .on('click', function () {
                if (page.current_page < total_pages) {
                    page.current_page++;
                    water_defaulter_summary_list(filters, page);
                }
            });
    }

    function display_no_dlfresults_message(page) {
        const result_container = $('<div class="result-container"></div>').appendTo(page.body);
        result_container.append(`<p class="text-center">${__('No results found for the given filters.')}</p>`);
    }
}