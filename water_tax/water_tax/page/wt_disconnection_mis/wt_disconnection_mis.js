
frappe.pages['wt_disconnection_mis'].on_page_show = function(wrapper) {
    $(wrapper).empty();
    const page = frappe.ui.make_app_page({
        parent: wrapper,
        title: __('Disconnection Report'),
        single_column: true
    });

    page.current_page_summary = 1;
    page.page_size_summary = 10;
    page.total_results_summary = 0;
    page.current_page_detail = 1;
    page.page_size_detail = 50;
    page.total_results_detail = 0;

    page.clear_actions();
    page.clear_menu();
    page.clear_custom_actions();

    $(page.body).addClass("page-layout-main-section");

    $(`<h4 class="form-section-heading">${__('Search Criteria')}</h4>`).appendTo(page.body);

    const search_filters = [
        
        { 
            fieldname: "ulb_city_code", 
            label: "ULB", 
            fieldtype: "Link", 
            options: "ULB", 
            placeholder: "Select", 
        },
        {
            fieldname: 'from_date',
            label: __('From Date'),
            fieldtype: 'Date',
            reqd: true,
        },
        {
            fieldname: 'to_date',
            label: __('To Date'),
            fieldtype: 'Date',
            reqd: true,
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
            fieldname: 'connection_id',
            label: __('Connection ID'),
            fieldtype: 'Data',
			placeholder:"Enter Connection ID",
            hidden: false,
        },
		{
            fieldname: 'application_id',
            label: __('Application ID'),
            fieldtype: 'Data',
			placeholder:"Enter Application ID",
            hidden: false,
        },
        {
            fieldname: "billing_type",
            label: "Billing Type",
            fieldtype: "Link",
            options: "Water Billing Type",
            hidden: false
        },
        {
            fieldname: 'zone_transaction',
            label: __('Zone'),
            fieldtype: 'Data',
            hidden: true,
        },
        {
            fieldname: 'division',
            label: __('Division'),
            fieldtype: 'Link',
            options: "Division",
            hidden:true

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

		field.df.onchange = function () {
			page.body.find('.transaction-table').remove();
			page.body.find('.result-container').remove();
			page.body.find('.pagination-container').remove();
		};
    });

	let permitted_ulb = frappe.defaults.get_user_permissions();
    if (permitted_ulb && permitted_ulb.ULB && permitted_ulb.ULB.length > 0) {
    let ulb_city_code = permitted_ulb.ULB[0].doc;  
    page.ulb_city_code.set_value(ulb_city_code);}

    const button_group = $(
		`<div class="form-group row" style="margin-top: 10px; text-align: right;">
			<div class="col-sm-12">
				<button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">${__('Clear')}</button>
				<button class="btn btn-primary search-btn btn-md px-5" id="search_btn" style="display: inline-block !important;">${__('Search')}</button>
			</div>
		</div>`
	).appendTo(page.body);
	
    $('#search_btn').on('click', function() {
        if (!validate_filters(page)) return;
        page.current_page_summary = 1; 
        const filters = gather_filters(page);
        search_status_wise_collection(filters, page);
    });

    $('#clear_btn').on('click', function() {
        page.body.find('.transaction-table').remove();
        page.body.find('.result-container').remove();
        page.body.find('.pagination-container').remove();
        search_filters.forEach(filter => {
            page[filter.fieldname].set_value('');
        });
    });

    function validate_filters(page) {
        const ulb_city_code = page.ulb_city_code.get_value();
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
            filters[filter.fieldname] = page[filter.fieldname].get_value();
        });
        return filters;
    }

    function search_status_wise_collection(filters, page) {
        page.body.find('.transaction-table').remove();
        page.body.find('.result-container').remove();
        page.body.find('.pagination-container').remove();
        
        frappe.call({
            method: 'water_tax.water_tax.page.wt_disconnection_mis.wt_disconnection_mis.get_disconnection_summary',
            args: { ...filters, page: page.current_page_summary, page_size: page.page_size_summary },
            freeze: true,
            freeze_message: __("Searching data..."),
            callback: function(r) {
                if (r.message) {
                    page.total_results_summary = r.message.total_results;
                    if (r.message.length> 0) {
                        display_results(r.message, page);
					} else {
						display_no_results_message(page);
					}
                } else {
                    display_no_results_message(page);
                }
            }
        });
    }

    function display_results(data, page) {
        filter_group.hide();
    $(page.body).find('.form-section-heading').hide();
    button_group.hide();
        $(page.body).find('.transaction-table').remove();
    
        const table_container = $(`<div class="transaction-table" style="margin-bottom: 50px;"></div>`).appendTo(page.body);
        const headerWrapper = $('<div class="transaction-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;"></div>').appendTo(table_container);
        $(`<h4 style="color:#164897; margin-bottom: 20px;" class="form-section-heading"><u>${__('Disconnection Summary')}</u></h4>`).appendTo(headerWrapper);
        const tableDiv = $('<div class="datatable-container"></div>').appendTo(table_container);
        const totalRow = data.find(row => row.workflow_state === 'Total' || row.total_count === 'Total');
        const filteredData = data.filter(row => row !== totalRow);
        const indexedData = filteredData.map((row, index) => ({ ...row, row_index: index + 1 }));
    
        if (totalRow) {
            indexedData.push({ ...totalRow, row_index: '' });
        }
       
        const columns = [
            { id: 'row_index', name:`<b>${__('S.No')}</b>`, width: 80, editable: false },
            { id: 'workflow_state', name: `<b>${__('Application Status')}</b>`, width: 180, editable: false },
            { id: 'total_count', name: `<b>${__('Total Count')}</b>`, width: 120, editable: false },
            { id: 'temp_ulb_count', name: `<b>${__('Temporary Disconnection Applied from ULB Count')}</b>`, width: 350, editable: false },
            {
                id: 'temp_citizen_count',
                name: `<b>${__('Temporary Disconnection Applied by Citizen Count')}</b>`,
                editable: false,
                width: 350
            },
			{ id: 'per_ulb_count', name: `<b>${__('Permanent Disconnection Applied from ULB Count')}</b>`, width: 350, editable: false },
            {
                id: 'per_citizen_count',
                name: `<b>${__('Permanent Disconnection Applied by Citizen Count')}</b>`,
                editable: false,
                width: 350
            },
        ];
    
        page.data_for_table_summary = indexedData;
    
        const dataTable = new frappe.DataTable(tableDiv[0], {
            columns: columns,
            data: indexedData,
            layout: 'fixed',
            height: 400,
            serialNoColumn: false
        });
    
        const filters = gather_filters(page);
    
        const downloadButtonsWrapper = $('<div></div>').appendTo(headerWrapper);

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
`).appendTo(downloadButtonsWrapper);

// Add click event handlers
$('#downloadPDFBtn').on('click', function () {
    downloadFile(filters, 'pdf');
});

$('#downloadExcelBtn').on('click', function () {
    downloadFile(filters, 'excel');
});

    
        $(table_container).on('click', '.dt-row', function () {
            const rowIndex = $(this).data('row-index');
            const rowData = page.data_for_table_summary[rowIndex];
    
            if (rowData && rowData.workflow_state) {
                filter_group.hide();
                $(page.body).find('.form-section-heading').hide();
                button_group.hide();
                page['zone_transaction'].set_value(rowData.workflow_state);
                page.current_page_detail = 1;
    
                setTimeout(() => { 
                    const filters = gather_filters(page);
                    total_status_wise_collection(filters, page);
                }, 100);
            }
        });
    }
    
    function total_status_wise_collection(filters, page) {
        page.body.find('.transaction-table').remove();
        page.body.find('.result-container').remove();
        page.body.find('.pagination-container').remove();

        frappe.call({
            method: 'water_tax.water_tax.page.wt_disconnection_mis.wt_disconnection_mis.get_status_wise_transactions',
            args: { 
                ...filters,
                page: page.current_page_detail, 
                page_size: page.page_size_detail 
            },
            freeze: true,
            freeze_message: __("Searching..."),
            callback: function(r) {
                if (r.message) {
                    page.total_results_detail = r.message.total_results;
                    if (page.total_results_detail > 0) {
                        new_table_for_all_record(r.message.results, page);
                        create_pagination_controls(filters, page, false); 
                    } else {
						display_no_results_message(page);
					}
                } else {
                    display_no_results_message(page);
                }
            }
        });
    }
    function new_table_for_all_record(data, page) {
        const table_container = $(`<div class="transaction-table" style="margin-bottom: 50px;"></div>`).appendTo(page.body);
        const headerWrapper = $('<div class="transaction-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;"></div>').appendTo(table_container);
        $(`<h4 style="color:#164897; margin-bottom: 20px;" class="form-section-heading"><u>${__('Disconnection Detail')}</u></h4>`).appendTo(headerWrapper);
        
        const tableDiv = $('<div class="datatable-container"></div>').appendTo(table_container);
        const columns = [
            { id: 'ulb', name: `<b>${__('ULB Code')}</b>`, width: 80, editable: false },
            { id: 'ulb_name', name: `<b>${__('ULB Name')}</b>`, width: 150, editable: false },
			{ id: 'disconnection_type', name: `<b>${__('Disconnection Type')}</b>`, width: 150, editable: false },

            { id: 'name', name: `<b>${__('Application No.')}</b>`, width: 150, editable: false },
            { id: "workflow_state", name: `<b>${__('Status')}</b>`, width: 150, editable: false },
			{ id: "applied_by", name: `<b>${__('Applied By')}</b>`, width: 100, editable: false },
			{ id: "creation", name: `<b>${__('Applied On')}</b>`, width: 200, editable: false },
			{ id: "water_connection", name: `<b>${__('Water ID')}</b>`, width: 150, editable: false },
			{ id: "consumer_name", name: `<b>${__('Consumer Name')}</b>`, width: 200, editable: false },
            { id: "disconnection_charges", name: `<b>${__('Disconnection Charges')}</b>`, format: val => frappe.format(val, { fieldtype: 'Currency' }) || '', align: 'right', width: 100, editable: false },
            { id: "other_charges", name: `<b>${__('Other Charges')}</b>`, format: val => frappe.format(val, { fieldtype: 'Currency' }) || '', align: 'right', width: 100, editable: false },
            { id: "total_charges", name: `<b>${__('Total Charges')}</b>`, format: val => frappe.format(val, { fieldtype: 'Currency' }) || '', align: 'right', width: 100, editable: false },
			{ id: "zone", name: `<b>${__('Zone')}</b>`, width: 80, editable: false },
			{ id: "ward", name: `<b>${__('Ward')}</b>`, width: 70, editable: false },
			{ id: "colony", name: `<b>${__('Colony')}</b>`, width: 150, editable: false },
			{ id: "mobile_number", name: `<b>${__('Mobile No.')}</b>`, width: 120, editable: false },
			{ id: "connection_type", name: `<b>${__('Connection Type')}</b>`, width: 150, editable: false },
			{ id: "usage_type", name: `<b>${__('Connection Usage Type')}</b>`, width: 150, editable: false },
			{ id: "usage_sub_type", name: `<b>${__('Connection Usage Sub Type')}</b>`, width: 150, editable: false },
            { id: "billing_type", name: `<b>${__('Billing Type')}</b>`, width: 150, editable: false },
			{ id: "connection_size", name: `<b>${__('Connection Size')}</b>`, width: 100, editable: false },
			{ id: "processed_by", name: `<b>${__('Approved By ')}</b>`, width: 150, editable: false },


        ];
        
        page.data_for_table_detail = data;
        
        const dataTable = new frappe.DataTable(tableDiv[0], {
            columns: columns,
            data: data,
            layout: 'fixed',
            height: 400
        });

        const filters = gather_filters(page);
        
        const downloadButtonsWrapper = $('<div></div>').appendTo(headerWrapper);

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
        `).appendTo(downloadButtonsWrapper);
        
        // Add click event handlers
        $('#downloadPDFBtn').on('click', function () {
            downloadFile({ ...filters, detail: true }, 'pdf');
        });
        
        $('#downloadExcelBtn').on('click', function () {
            downloadFile({ ...filters, detail: true }, 'excel');
        });
        
    }
    
    function downloadFile(filters,format) {
        const api_url = filters.detail ? 
            '/api/method/water_tax.water_tax.page.wt_disconnection_mis.wt_disconnection_mis.get_status_wise_transactions' : 
            '/api/method/water_tax.water_tax.page.wt_disconnection_mis.wt_disconnection_mis.get_disconnection_summary';

        const data = { ...filters };

        if (format === 'excel') {
            data.for_excel = true;
        } else if (format === 'pdf') {
            data.for_pdf = true;
        }

        const queryString = new URLSearchParams(data).toString();
        window.open(api_url + "?" + queryString, "_blank");    }

    function create_pagination_controls(filters, page, is_summary) {
        const total_results = is_summary ? page.total_results_summary : page.total_results_detail;
        const current_page = is_summary ? page.current_page_summary : page.current_page_detail;
        const page_size = is_summary ? page.page_size_summary : page.page_size_detail;
        const total_pages = Math.ceil(total_results / page_size);

        if (total_pages === 0) return;

        const pagination_container = $('<div class="pagination-container text-center" style="margin-top: 20px;"></div>').appendTo(page.body);
        
        $('<button id="prev_btn" class="btn btn-secondary">Previous</button>')
            .appendTo(pagination_container)
            .prop('disabled', current_page === 1)
            .on('click', function() {
                if (is_summary) {
                    if (page.current_page_summary > 1) {
                        page.current_page_summary--;
                        search_status_wise_collection(filters, page);
                    }
                } else {
                    if (page.current_page_detail > 1) {
                        page.current_page_detail--;
                        total_status_wise_collection(filters, page);
                    }
                }
            });

        $('<span class="mx-2">')
            .text(`Page ${current_page} of ${total_pages}`)
            .appendTo(pagination_container);
        
        $('<button id="next_btn" class="btn btn-secondary">Next</button>')
            .appendTo(pagination_container)
            .prop('disabled', current_page === total_pages)
            .on('click', function() {
                if (is_summary) {
                    if (page.current_page_summary < total_pages) {
                        page.current_page_summary++;
                        search_status_wise_collection(filters, page);
                    }
                } else {
                    if (page.current_page_detail < total_pages) {
                        page.current_page_detail++;
                        total_status_wise_collection(filters, page);
                    }
                }
            });
    }

    function display_no_results_message(page) {
        const result_container = $('<div class="result-container"></div>').appendTo(page.body);
        result_container.append(`<p class="text-center">${__('No results found for the given filters.')}</p>`);
    }
}