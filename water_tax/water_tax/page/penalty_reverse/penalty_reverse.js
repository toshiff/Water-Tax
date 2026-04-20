frappe.pages['penalty-reverse'].on_page_show = function(wrapper) {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Penalty Reverse',
		single_column: true
	});
	page.start = 0;
	page.clear_actions();
	page.clear_menu();
	page.clear_custom_actions();
	$(page.body).addClass("page-layout-main-section");
	$('<h4 class="form-section-heading">Search Criteria</h4>').appendTo(page.body);

	create_filters(page)
	create_action_buttons(page)
	assign_event_handlers(page)
	set_ulb_accordingly_for_user(page)

}

function search_applications(filters, page) {
	frappe.call({
	  method:
	  "water_tax.api.demand.check_penalty_demands_for_reverse", 
	  args: {
		...filters
	  },
	  freeze: true,
	  freeze_message: __("Searching Data..."),
	}).then(r => {
		if (r.message.reverse_log.length) {
			page.status=r.message.reverse_log[0].status
			page.updated_count=r.message.reverse_log[0].updated_count
			page.error_message = r.message.reverse_log[0].error_message
		}
		if (r.message.count['success']!=0) {
			page.success_count = r.message.count.success
			display_results(filters, page);
		} else {
		  display_no_results_message(page);
		}
	  })
}

function get_result_on_completion_field(){
	return [
		{
			fieldname: "penalty_reversed",
			label: "Penalty Reversed",
			fieldtype: "Data",
			options: "",
			placeholder: "View Only",
			read_only: 1
		  },
		  {
			fieldname: "errors",
			label: "Errors",
			fieldtype: "Data",
			options: "",
			placeholder: "View Only",
			read_only: 1
		  },
	]
}

function handle_completion_status(page){
	completion_fields = get_result_on_completion_field()
	const completion_fields_group = $('<div class="row" id="lev3"></div>').appendTo(page.body);
	completion_fields.forEach((filter) => {
		const field_wrapper = $('<div class="col-md-3"></div>').appendTo(completion_fields_group);
		const field = frappe.ui.form.make_control({
		df: filter,
		parent: field_wrapper,
		render_input: true,
		});
		field.refresh();
		page[filter.fieldname] = field;
		if (filter.fieldname === "penalty_reversed" && page.updated_count) {
			page[filter.fieldname].set_value(page.updated_count);
		}

		if (filter.fieldname === 'errors' && page.error_message) {
		page[filter.fieldname].set_value(page.error_message);
		const button_wrapper2 = $('<div class="col-md-1 text-right" style="margin-top:17px;"></div>').appendTo(filter_group3); 
		}
	});
}

// Filters rendering and set values
function create_filters(page){
	search_filters = get_filter_field_map()
	const filter_group = $('<div class="row"></div>').appendTo(page.body);
	search_filters.forEach((filter) => {
		const field_wrapper = $('<div class="col-md-3"></div>').appendTo(
		filter_group
		);
		const field = frappe.ui.form.make_control({
		df: filter,
		parent: field_wrapper,
		render_input: true,
		});
		field.refresh();
		page[filter.fieldname] = field;
	});
}

function create_action_buttons(page) {
	const button_group = $(`
		<div class="form-group row mt-5">
			<div class="col-sm-12 text-right">
				<button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">Clear</button>
				<button class="btn btn-primary search-btn btn-md px-5" id="search_btn">Search</button>
			</div>
		</div>
	`).appendTo(page.body);
}

function create_initial_status_fields(filters, page){
	const total_billing = get_initial_status_fields_map()
	const filter_group2 = $('<div class="row" id="lev1"></div>').appendTo(page.body);
	total_billing.forEach((filter) => {
		const field_wrapper = $('<div class="col-md-3"></div>').appendTo(
		filter_group2
		);
		const field = frappe.ui.form.make_control({
			df: filter,
			parent: field_wrapper,
			render_input: true,
		});

		field.refresh();
		page[filter.fieldname] = field;
		page[filter.fieldname].set_value(page.success_count);

		const button_wrapper = $('<div class="col-md-1 text-right" style="margin-top:17px;"></div>').appendTo(filter_group2); 
        const bill_reverse_btn = $('<button class="btn btn-primary penalty_reverse_btn btn-md px-3" id="penalty_reverse_btn">Penalty Reverse</button>').appendTo(button_wrapper);
		
		if (page.status == "Pending" || page.status == "Completed") {
			bill_reverse_btn.prop('disabled', true); // Disables the button
		}
		assign_event_handler_for_reverse(filters, bill_reverse_btn)
	});
}

function set_ulb_accordingly_for_user(page) {
	if(frappe.session.user!="Administrator") {
		frappe.call({
		  method: 'frappe.client.get_value',
		  args: {
		  'doctype': 'User Permission',
		  'filters': {'user': frappe.session.user, 'allow': "ULB"},
		  'fieldname': ['for_value']
		  },
		  callback: function(r) {
			if (!r.exc) {
				page["ulb"].set_value(r.message.for_value);
			}
		  }
		});
	}
}

// event handlers 
function assign_event_handlers(page) {		
	$(".search-btn").on("click", function () {
		remove_all_elements(page)
		const filters = {};
		search_filters.forEach((filter) => {
		  filters[filter.fieldname] = page[filter.fieldname].get_value();
		});
		if(page["ulb"].get_value() && page["year"].get_value()) {
			search_applications(filters, page);
		  }else{
			msgprint("Please fill the mandatory filters");
		  }
	  });
	
	  $(".clear-btn").on("click", function () {
		remove_all_elements(page)
		search_filters.forEach((filter) => {
			page[filter.fieldname].set_value("");
			$(".search-btn").prop('disabled', false).text('Search');
		});
	  });
}

function assign_event_handler_for_reverse(filters, btn_reverse) {
	btn_reverse.on('click', function() {
		frappe.call({
			method:
			"water_tax.api.demand.reverse_penalty_demand", 
			args: {...filters},
			freeze: true,
			freeze_message: __("Reversing Penalties..."),
		}).then((r) => {
			frappe.msgprint(__("Reversing Penalties, Please come back Shortly"))
			btn_reverse.prop('disabled', true);
		})
	});
}

// return filters and fileds map

function get_filter_field_map() {
	return [
		{
			fieldname: "ulb",
			label: "ULB Code",
			fieldtype: "Link",
			options: "ULB",
			placeholder: "ULB(auto fill per user authorization)",
			reqd:1
		},
		{
		  fieldname: "billing_type",
		  label: "Billing Type",
		  fieldtype: "Link",
		  options: "Water Billing Type",
		  placeholder: "Select Billing Type"
		},
		{
		  fieldname: "year",
		  label: "Year",
		  fieldtype: "Link",
		  options: "Fiscal Year",
		  placeholder: "Select Year",
		  reqd:1
		},
		{
		  fieldname: "month",
		  label: "Month",
		  fieldtype: "Select",
		  options: "1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12",
		  placeholder: "Select Month"
		},
		{
			fieldname: "water_connection",
			label: "Water Connection ID",
			fieldtype: "Data",
			placeholder: "Input Water ID"
		},
	  ];
}

function get_initial_status_fields_map() {
	return [
		{
			fieldname: "penalty_posted",
			label: "Penalty Posted",
			fieldtype: "Data",
			options: "",
			placeholder: "View Only",
			read_only: 1
		  },
	]
}


// manging results and result containers

function display_no_results_message(page) {
	if (page.status == "Completed") {
		$('<div id="completion-msg" class="row p-4"><h4 class="form-section-heading text-warning">Penalty was reversed before for applied above filters</h4></div>').appendTo(page.body);
		handle_completion_status(page)
	}

	const result_container = $('<div id="empty-state" class="result-container"></div>').appendTo(
	page.body
	);

	const message = $("<div>No Penalties found to reverse based on the search.</div>")
	.css({
		"text-align": "center",
		"font-weight": "bold",
		padding: "200px",
		color: "#000000",
		"background-color": "#eef2ff",
		border: "2px solid #000000",
		"border-radius": "5px",
	})
	.appendTo(result_container);
}

function display_results(filters, page) {
	setup_result_containers(page)
	create_initial_status_fields(filters, page)
}

function setup_result_containers(page){
	const result_container = $('<div class="result-container" id="results"></div>').appendTo(
		page.body
	  );
	$('<h4 class="form-section-heading">Log Detail</h4>').appendTo(result_container);

	if (page.status == "Pending") {
		$('<h4 class="form-section-heading text-success">Penalty Reverse is in progress, Please come back soon...</h4>').appendTo(result_container);
	}

	return result_container
}

function remove_all_elements(page) {
	page.body.find("#empty-state").remove()
	page.body.find(".result-container").remove();
	page.body.find('#completion-msg').remove()
	page.body.find("#results").remove();
	page.body.find("#lev1").remove();
	page.body.find("#lev3").remove();
}
