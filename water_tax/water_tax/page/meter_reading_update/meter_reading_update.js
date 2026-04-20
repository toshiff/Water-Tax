frappe.pages['meter-reading-update'].on_page_load = function(wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Meter Reading Update',
		single_column: true
	});

	page.clear_actions();
    page.clear_menu();
    page.clear_custom_actions();
    $(page.body).addClass("page-layout-main-section");

	const checkbox = [
        {
            fieldname: "single_connection",
            label: "Single Connection",
            fieldtype: "Check",
			default: 1
		},
		{
            fieldname: "mass_update",
            label: "Mass Update",
            fieldtype: "Check",
		},
	]

	const checkbox_group = $('<div id="checkbox_group" class="row"></div>').appendTo(page.body);
	$('<br/><h4 class="form-section-heading">Search Criteria</h4>').appendTo(page.body);

	create_checkbox(checkbox_group, checkbox, page) 

	$('#single_connection_check').change(function() {
		remove_pagination_and_table_container()
		if ($(this).is(':checked')) { 
			page["mass_update"].set_value(0)
			create_single_connection_filters(page)
			$('#mass_update_filters').remove();
		} else {
			$('#single_connection_filters').remove();
		}
	})

	$('#mass_update_check').change(function() {
		remove_pagination_and_table_container()
		if ($(this).is(':checked')) { 
			page["single_connection"].set_value(0)
			create_mass_update_filters(page)
			$('#single_connection_filters').remove();
		} else {
			$('#mass_update_filters').remove();
		}
	})
}

let create_checkbox = (checkbox_group, checkbox, page) => {
	checkbox.forEach(filter => {
        const field_wrapper = $('<div class="col-md-3"></div>').appendTo(checkbox_group);
        const field = frappe.ui.form.make_control({
            df: filter,
            parent: field_wrapper,
            render_input: true
        });
        field.refresh();
        page[filter.fieldname] = field;

		if (filter.fieldname === "single_connection") {
			field.$input.attr("id", "single_connection_check");
		} 
		if (filter.fieldname === "mass_update") {
			field.$input.attr("id", "mass_update_check");
		}
    });
}

let create_single_connection_filters = (page) => {
	const single_connection_filters = $('<div id="single_connection_filters" class="row"></div>').appendTo(page.body)
	connection_filters_obj = get_single_connection_feilds(page)
	connection_filters_obj.forEach(filter => {
        const field_wrapper = $('<div class="col-md-3"></div>').appendTo(single_connection_filters);
        const field = frappe.ui.form.make_control({
            df: filter,
            parent: field_wrapper,
            render_input: true
        });
        field.refresh();
        page[filter.fieldname] = field;
    });

	$(`<div class="col-sm-12 text-right">
        <button class="btn btn-primary search-btn btn-md px-5" id="search_btn">${__('Search')}</button>
    </div>`).appendTo(single_connection_filters)

	search_metered_connection_handler(page)
}

let search_metered_connection_handler = (page) => {
	$('#search_btn').on('click', function () {
        if (!validate_filters(page)) return;
        page.current_page = 1;
		page.page_size = 50;
		get_metered_connections(gather_filters(page), page)
    });
}

function gather_filters(page) {
	let search_filters = get_single_connection_feilds()
	const filters = {};
	search_filters.forEach(filter => {
		filters[filter.fieldname] = page[filter.fieldname].get_value();
	});
	return filters;
}

function get_metered_connections(filters, page) {
	additional_filters = {meter_number: ["not in", ["", "null"]], billing_type: "Metered"}
	if (page.meter_number.get_value()){
		additional_filters.meter_number = page.meter_number.get_value()
	}
	remove_pagination_and_table_container()

	filters = gather_filters(page)
	frappe.call({
		method: 'water_tax.api.water_connection.get_connections2',
		args: { ...filters, page: page.current_page, page_size: page.page_size, additional_filters},
		freeze: true,
		freeze_message: __("Searching..."),
		callback: function (r) {
			if (r.message && r.message.results) {
				display_results(r.message.results, page);
				create_pagination_controls(filters, page);
			} 
		}
	});
}

function display_results(results, page) {
	
	const result_container = $('<div id="connection_table" class="mt-3"></div>').appendTo(page.body);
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
			frappe.new_doc("Water Meter Reading Update");
		}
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
				get_metered_connections(filters, page)
			}
		});

	$('<button id="next_btn" class="btn btn-secondary">Next</button>')
		.appendTo(pagination_container)
		.on('click', function () {
			page.current_page++;
			get_metered_connections(filters, page)
		});
}

let create_mass_update_filters = (page) => {
	const mass_update_filters = $('<div id="mass_update_filters" class="row"></div>').appendTo(page.body)
	let mass_update_feilds = get_mass_update_feilds()
	mass_update_feilds.forEach(filter => {
        const field_wrapper = $('<div class="col-md-3"></div>').appendTo(mass_update_filters);
        const field = frappe.ui.form.make_control({
            df: filter,
            parent: field_wrapper,
            render_input: true
        });
        field.refresh();
        page[filter.fieldname] = field;
    });

	$(`<div class="col-md-6 mt-5">
		<h4 class="form-section-heading">Download Template, Enter reading and Upload to continue</h4>
	</div>`).appendTo(mass_update_filters)

	$(`<div class="col-md-6 mt-5 text-right">
        	<button class="btn btn-primary btn-md px-5" id="search_btn_mass">${__('Update')}</button>
			<button class="btn btn-primary btn-md px-5" id="download_template_mass">${__('Download Template')}</button>
	</div>`).appendTo(mass_update_filters)

	mass_update_handler(page)
}

let gather_filters_for_mass_update = (page) => {
	search_filters = get_mass_update_feilds()
	const filters = {};
	search_filters.forEach(filter => {
		filter.fieldname
		filters[filter.fieldname] = page[filter.fieldname].get_value();
	});
	return filters;
}

let mass_update_handler = (page) => {
	$('#search_btn_mass').on('click', function () {
		if (!validate_filters(page, type="Mass Update", is_upload=true)) return;
		update_mass_meter_reading(page)
    });

	$('#download_template_mass').on('click', function () {
		if (!validate_filters(page, type="Mass Update")) return;
		get_template_with_all_recent_reading_for_all_meter_connection(page)
    });
}

let update_mass_meter_reading = (page) => {
	frappe.call({
		method: 'water_tax.utils.meter_reading_utils.update_mass_meter_reading',
		args: {
			excel_file_link: page.upload_excel.get_value(),
			ulb: page.ulb.get_value(),
			month: page.month.get_value(),
			bill_year: page.bill_year.get_value()
		},
		freeze: true,
		freeze_message: __("creating Job..."),
		callback: function (r) {
			$('#search_btn_mass').prop('disabled', true);
		}
	});
}

let get_template_with_all_recent_reading_for_all_meter_connection = (page) => {
	d = frappe.msgprint(__("Please wait while we are generating the template for you. Dowload will start automatically..."));
    filters = gather_filters_for_mass_update(page);

    let url = frappe.urllib.get_full_url("/api/method/water_tax.utils.meter_reading_utils.get_template_for_mass_update");

    fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-Frappe-CSRF-Token': frappe.csrf_token
        },
        body: JSON.stringify(filters)
    })
    .then(response => {
        if (!response.ok) {
            return response.json().then(data => {
                throw new Error(data.message || "Data Not Found.");
            });
        }
        return response.blob();
    })
    .then(blob => {
        let file_name = `Metered-billing-update.xlsx`;
        let link = document.createElement('a');
        link.href = window.URL.createObjectURL(blob);
        link.download = file_name;
        link.click();

		//handle after download
		d.hide()
		frappe.show_alert({
			message: __('Template Downloaded'),
			indicator: 'green'
		});
    })
    .catch(error => {
        frappe.msgprint({
            message: error.message || "An error occurred while generating the Excel.",
            indicator: "red"
        });
        console.error("Error generating Excel:", error);
    });
	$('#download_template_mass').prop('disabled', true);
}

let get_single_connection_feilds = (page) => {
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
			fieldname: "name",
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
			options: "Colony",
			placeholder: "Select" , 
			get_query: function () {
				if (!page.ulb.get_value()) {
					frappe.msgprint(__("Please Enter ULB to proceed"))
					return {}
				} else {
					return {
						query: "property_tax.controllers.queries.get_colony_filter",
						filters: {
							ulb_city_code: page.ulb.get_value()
						}
					};
				}
			}
		},
		{
			fieldname: "mobile_number",
			label: "Mobile Number",
			fieldtype: "Data",
			placeholder: "Enter"
		},
	]
}

let get_mass_update_feilds = () => {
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
            fieldname: "bill_year",
            label: "Bill Year",
            fieldtype: "Link",
            options: "Fiscal Year",
            placeholder: "select",
            reqd: true,
		},
		{
            fieldname: "month",
            label: "Month",
            fieldtype: "Select",
            options: "1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12",
            placeholder: "select",
            reqd: true,
		},
		{
            fieldname: "upload_excel",
            label: "Upload Excel",
            fieldtype: "Attach",
            reqd: true,
		},
	]
}

let remove_pagination_and_table_container = () =>{
	$('.pagination-container').remove();
	$('#connection_table').remove();
}

let validate_filters = (page, type, is_upload) => {
	mandatory_feilds = []
	if (!page.ulb.get_value()) {
		mandatory_feilds.push("ULB")
	}

	if (type == "Mass Update") {
		if(!page.bill_year.get_value()) {
			mandatory_feilds.push("Bill Year")
		}
		if(!page.month.get_value()) {
			mandatory_feilds.push("Month")
		}
	}

	if (is_upload) {
		if(!page.upload_excel.get_value()) {
			mandatory_feilds.push("Upload Excel")
		}
	}
	
	if(mandatory_feilds.length) {
		frappe.msgprint(__("Please Enter "+ mandatory_feilds.join(", ")))
		return false
	}

	return true
}