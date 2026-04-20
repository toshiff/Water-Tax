frappe.pages['bill-reverse'].on_page_show = function(wrapper) {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Bill Reverse',
		single_column: true
	});
	page.start = 0;
	page.clear_actions();
	page.clear_menu();
	page.clear_custom_actions();
	$(page.body).addClass("page-layout-main-section");
	
	$('<h4 class="form-section-heading">Search Criteria</h4>').appendTo(page.body);

	const search_filters = [
		{
		  fieldname: "ulb",
		  label: "ULB Code",
		  fieldtype: "Link",
		  options: "ULB",
		  placeholder: "Select ULB",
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
			fieldname: "ward",
			label: "Ward",
			fieldtype: "Link",
			options: "Ward",
			placeholder: "Select Ward",
			get_query: function() {
				return {
					query: "water_tax.query.filter_query.get_ward_filter_ulb_only",
					filters: {
						ulb: page.ulb.get_value()
					}
				};
			}
		},
		{
			fieldname: "zone",
			label: "Zone",
			fieldtype: "Link",
			options: "Zone",
			placeholder: "Select Zone",
			get_query: function() {
				return {
					query: "water_tax.query.filter_query.get_zone_filter_ulb_only",
					filters: {
						ulb: page.ulb.get_value()
					}
				};
			}
		},
		{
			fieldname: "water_connection",
			label: "Water Connection ID",
			fieldtype: "Data",
			placeholder: "Input Water ID"
		},
		{
			fieldname: "mobile_number",
			label: "Mobile Number",
			fieldtype: "Data",
			placeholder: "Input Mobile Number"
		}
	  ];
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
			if (filter.fieldname === "mobile_number") {
				page.mobile_number.$input.on('blur', function() {
					const mobileNo = page.mobile_number.get_value();
					if (mobileNo && !/^\d{10}$/.test(mobileNo)) { 
						frappe.msgprint({
							title: __('Invalid Mobile Number'),
							indicator: 'red',
							message: __('Please enter a valid 10-digit mobile number.')
						});
						page.mobile_number.set_value('');  
					}
				});
			}
		});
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
		const button_group = $(`
			<div class="form-group row mt-5">
				<div class="col-sm-12 text-right">
					<button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">Clear</button>
					<button class="btn btn-primary search-btn btn-md px-5" id="search_btn">Search</button>
				</div>
			</div>
		`).appendTo(page.body);
	
	  $(".search-btn").on("click", function () {
		const filters = {};
		search_filters.forEach((filter) => {
		  filters[filter.fieldname] = page[filter.fieldname].get_value();
		});
		if(page["ulb"].get_value() && page["year"].get_value()) {
			search_applications(filters, page);
		  }else{
			msgprint("Please fill the mandatory");
		  }
	  });
	
	  $(".clear-btn").on("click", function () {
		page.body.find(".result-container").remove();
		search_filters.forEach((filter) => {
			page[filter.fieldname].set_value("");
			$(".search-btn").prop('disabled', false).text('Search');
			page.body.find(".result-container").remove();
			page.body.find("#results").remove();
			page.body.find("#lev1").remove();
			page.body.find("#lev3").remove();

		});
	  });
}

function search_applications(filters, page) {
	frappe.call({
	  method:
	  "water_tax.api.demand.check_billing_demands_for_reverse", 
	  args: {
		...filters
	  },
	  freeze: true,
	  freeze_message: __("Searching Data..."),
	}).then(r => {
		if (r.message.count['success']!=0) {
			display_results(r.message.count, page,filters);
		} else {
		  	display_no_results_message(page);
		}
	  })
}


function display_results(results, page, filters) {
	
	if ($('#results').length > 0) {
        return; // Don't add if already present
    }

	const result_container = $('<div class="result-container" id="results"></div>').appendTo(
	  page.body
	);

	if (results.length === 0) {
		display_no_results_message(page);  
		return;
	  }
	
	results = [results.success]
		
	$('<h4 class="form-section-heading">Log Detail</h4>').appendTo(result_container);
	
	const total_billing = [
		{
			fieldname: "total_billing_done",
			label: "Total Billing Done",
			fieldtype: "Data",
			placeholder: "View Only",
			read_only: 1
		  },
	]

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
		page[filter.fieldname].set_value(results[0]);

		const button_wrapper = $('<div class="col-md-1 text-right" style="margin-top:17px;"></div>').appendTo(filter_group2); 
        const bill_reverse_btn = $('<button class="btn btn-primary bill_reverse_btn btn-md px-3" id="bill_reverse_btn">Bill Reverse</button>').appendTo(button_wrapper);

        bill_reverse_btn.on('click', function() {

			frappe.call({
				method:
				"water_tax.api.demand.reverse_billing_demand", 
				args: {
				  ...filters
				},
				freeze: true,
				freeze_message: __("Searching Data..."),
			  }).then(r => {
				  if (r.message) {
					if ($('#lev3').length > 0) {
						return;  // Prevent adding it again
					}
		
					const total_billing2 = [
						{
							fieldname: "bill_reversed",
							label: "Bill Reversed",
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
				
					const filter_group3 = $('<div class="row" id="lev3"></div>').appendTo(page.body);
					total_billing2.forEach((filter) => {
						const field_wrapper = $('<div class="col-md-3"></div>').appendTo(
						filter_group3
						);
						const field = frappe.ui.form.make_control({
						df: filter,
						parent: field_wrapper,
						render_input: true,
						});
						field.refresh();
						page[filter.fieldname] = field;
						if (filter.fieldname === "bill_reversed" && r.message) {
							page[filter.fieldname].set_value(r.message.updated_count);
						}
		
						if (filter.fieldname === 'errors') {
							page[filter.fieldname].set_value(r.message.error_message);  
							const button_wrapper2 = $('<div class="col-md-1 text-right" style="margin-top:17px;"></div>').appendTo(filter_group3); 
							const list_btn = $('<button class="btn btn-primary list_btn btn-md px-3" id="list_btn">List</button>').appendTo(button_wrapper2);
					
							list_btn.on('click', function() {
							open_dialog();
							});
						}
					});
				
					$('<div class="clearfix"></div>').appendTo(result_container);
					 
				  } 
				})
           
        });
	});

	$('<div class="clearfix"></div>').appendTo(result_container);

	
  }


function display_no_results_message(page) {
	const result_container = $('<div class="result-container"></div>').appendTo(
	  page.body
	);
	const message = $("<div>No  Data found based on the Search.</div>")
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


  function open_dialog(data) {
	let dialog = new frappe.ui.Dialog({
		title: 'Log Detail',
		fields: [
			{
				fieldtype: 'HTML',
				fieldname: 'html_field'
			}
		]
	});

	// Style the dialog
	dialog.$wrapper.find('.modal-dialog').css({
		"max-width": "55%",
		"height": "35vh",
	});

	// Dialog HTML Content
	const dialog_content = `
	   <style>
		  .billing_container {
			  width: 100%;
			  max-width: 981px;
			  background: white;
			  padding: 20px;
			  border-radius: 8px;
			  box-shadow: 0 0 10px rgba(0, 0, 0, 0.1);
		  }
		  h2 {
			  margin-bottom: 10px;
			  font-size: 1.5em;
		  }
		  table {
			  width: 100%;
			  border-collapse: collapse;
			  margin-bottom: 20px;
		  }
		  table thead {
			  background-color: #e3f2fd;
		  }
		  table th,
		  table td {
			  padding: 10px;
			  text-align: left;
			  border-bottom: 1px solid #ddd;
		  }
		  table th {
			  color: #555;
			  font-weight: 600;
		  }
		  table tbody tr:hover {
			  background-color: #f5f5f5;
		  }
		  .pagination {
			  display: flex;
			  justify-content: flex-start;
			  gap: 10px;
			  margin-bottom: 20px;
		  }
		  .pagination button {
			  padding: 5px 10px;
			  border: 1px solid #ddd;
			  border-radius: 4px;
			  background-color: #f0f0f0;
			  cursor: pointer;
		  }
		  .pagination button.active {
			  background-color: #1976d2;
			  color: white;
		  }
		  .pagination button:hover {
			  background-color: #e0e0e0;
		  }
		  .buttons {
			  display: flex;
			  justify-content: flex-end;
			  gap: 10px;
		  }
		  button.download,
		  button.ok {
			  padding: 8px 20px;
			  border: none;
			  border-radius: 4px;
			  color: white;
			  cursor: pointer;
			  font-size: 1em;
			  background-color: #1976d2;
		  }
		  button.download:hover,
		  button.ok:hover {
			  background-color: #1565c0;
		  }
		  .no-data {
			  text-align: center;
			  color: #888;
			  font-style: italic;
			  padding: 20px;
		  }
		  /* Dropdown styling */
		  select {
			  padding: 8px;
			  float: right;
			  border-radius: 4px;
			  border: 1px solid #ddd;
			  background-color: #fff;
			  cursor: pointer
			  margin-bottom: 5px;
		  }
		  select:hover {
			  border-color: #1976d2;
		  }
		  </style>

		  <div class="billing_container">
		  <h2>Log Detail</h2>

		  <!-- Dropdown for status filter -->
		  <!--
		  <select id="statusFilter">
			  <option value="all">All</option>
			  <option value="success">Success</option>
			  <option value="failed">Failed</option>
			  <option value="pending">Pending</option>
		  </select>
			-->
		  <table>
			  <thead>
			  <tr>
				  <th>Water Connection ID</th>
				  <th>Status</th>
				  <th>Error</th>
			  </tr>
			  </thead>
			  <tbody id="logTableBody">
			  <!-- Content will be dynamically injected -->
			  </tbody>
		  </table>

		  <div class="pagination">
			  <button class="pagination-btn" data-limit="50">50</button>
			  <button class="pagination-btn" data-limit="100">100</button>
			  <button class="pagination-btn" data-limit="150">150</button>
			  <button class="pagination-btn" data-limit="250">250</button>
		  </div>

		  <div class="buttons">
			  <button class="download" id="downloadBtn">Download</button>
			  <button class="ok" id="okBtn">Ok</button>
		  </div>
		  </div>

	`;

	// Inject content into the dialog
	dialog.fields_dict.html_field.$wrapper.html(dialog_content);

	// Load initial data
	loadPaginatedData(data, 50);
	dialog.$wrapper.find('.pagination-btn[data-limit="50"]').addClass('active');

	// Bind events within dialog context
	dialog.$wrapper.on('click', '.pagination-btn', function () {
		const limit = $(this).data('limit');
		loadPaginatedData(data, limit);

		// Update button state
		dialog.$wrapper.find('.pagination-btn').removeClass('active');
		$(this).addClass('active');
	});

	dialog.$wrapper.on('click', '#downloadBtn', function () {
		const limit = dialog.$wrapper.find('.pagination-btn.active').data('limit');
		const dataToDownload = data.slice(0, limit);
		const csvContent = convertToCSV(dataToDownload);
		downloadCSV(csvContent, 'billing_log_detail.csv');
	});

	dialog.$wrapper.on('click', '#okBtn', function () {
		dialog.hide();
	});

	function loadPaginatedData(data, limit) {
		const $logTableBody = dialog.$wrapper.find('#logTableBody');
  
		$logTableBody.empty();

		if (Array.isArray(data) && data.length > 0) {
		  const slicedData = data.slice(0, limit);
		  slicedData.forEach(log => {
			  // showing only failed records...
			  $logTableBody.append(`
				  <tr>
					  <td>${log.water_id || '-'}</td>
					  <td class='text-danger'> Failed </td>
					  <td class='text-danger'> ${log.error || '-'}</td>
				  </tr>
			  `);
		  });
	  } else {
		  $logTableBody.append(`
			  <tr>
				  <td colspan="3" class="no-data">No data available.</td>
			  </tr>
		  `);
	  }
	}

	function convertToCSV(data) {
		const headers = ['Water Connection ID', 'Status', 'Error'];
		const rows = data.map(log => [
			log.water_id || '-',
			"Failed",
			log.error || '-'
		]);
		return [headers, ...rows].map(row => row.join(',')).join('\n');
	}

	function downloadCSV(content, filename) {
		const blob = new Blob([content], { type: 'text/csv' });
		const link = document.createElement('a');
		link.href = URL.createObjectURL(blob);
		link.download = filename;
		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);
	}

	// Show the dialog
	dialog.show();
}
