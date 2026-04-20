frappe.pages['billing-status'].on_page_show = function(wrapper) {
	let failed_billing
	$(wrapper).empty();
	  var page = frappe.ui.make_app_page({
		  parent: wrapper,
		  title: 'Billing Status',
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
			placeholder: "ULB (auto fill per authorization)",
		reqd:1
		  },
		  {
			fieldname: "year",
			label: "Year",
			fieldtype: "Link",
			options: "Fiscal Year",
			placeholder: "Year",
		reqd:1
		  },
		  {
			fieldname: "billing_type",
			label: "Billing Type",
			fieldtype: "Link",
			options: "Water Billing Type",
			placeholder: "Billing Type"
		  },
		  {
			fieldname: "month",
			label: "Month",
			fieldtype: "Select",
			options: "1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12",
			placeholder: "Month"
		  },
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
		  page.body.find("#billing_btn_id").remove();
		  });
	  });
	
  }
  
  function search_applications(filters, page) {
	  page.body.find(".result-container").remove();
	  frappe.call({
		method:
		  "water_tax.api.demand.check_logs_fees",  
		args: {
		...filters
	  },
		callback: function (r) {
		  if (r.message) {	
			display_results(r.message.count, page,filters);
			failed_billing = r.message.logs
		  } else {
			display_no_results_message(page);
		  }
		},
	  });
  }
  
  function display_results(results, page,filters) {
	  const result_container = $('<div class="result-container" id="results"></div>').appendTo(
		page.body
	  );
	  if (results.length === 0) {
		display_no_results_message(page);  
		return;
	  }
  
	  results_header = ["Total Consumer","Billing Done","Billing Not Done","Error"]
	  results = [results.total,results.success,results.pending,results.error]
  
	  const table = $(`
			<style>
				  .table {
				   width: 500px;
				  border: 1; 
				}	
				.table thead {
					background-color: #eef2ff;
				}
				.table tbody tr:hover {
					background-color: #f5f5f5;
				}
			</style>
			<table class="table table-bordered">
				<thead>
					<tr>
						<th>Log Detail</th>
						<th></th>
					</tr>
				</thead>
				<tbody></tbody>
			</table>
		`).appendTo(result_container);
	
	  results_header.forEach((item, index) => {
		  const row = $(`
			  <tr>
				<td>${item || ""}</td>
				<td>${results[index]}</td>
			</tr>
		  `).appendTo(table.find("tbody"));
	  }); 
	  
	  const table_btn = $(`
		  <style>
		  .cs_btn {
			  background-color: white;
			  color: #164897;
			  margin-left: 300px;
		  }
		  </style>
		  <table>
		  <tr>
		  <td></td>
		  <td><button class="cs_btn">View List</button></tr></td>
		  </table>
		  `).appendTo(result_container);
  
		  $(".cs_btn").on("click", function () {
			open_dialog(failed_billing); 
		  });
  
		 
		const billing_btn = $(`
		  <style>
			  .download-button-container {
				  position: fixed;
				  bottom: 20px;  /* Adjust this value as needed */
				  right: 30px;   /* Adjust this value as needed */
				  z-index: 999;  /* Ensures the button is above other elements */
			  }
		  </style>
		  <div class="download-button-container"> <!-- Fixed position container -->
			  <div class="form-group row">
				  <div class="col-sm-12 text-right">
					  <!---<button class="btn btn-primary search-btn btn-md px-5" id="billing_btn_id">Reschedule Billing</button> -->
				  </div>
			  </div>
		  </div> 
	  `).appendTo(page.body);


	  $("#billing_btn_id").on("click", function () {
		const currentDate = new Date();
		const formattedDate = currentDate.getFullYear() + '-' 
    		+ String(currentDate.getMonth() + 1).padStart(2, '0') + '-' 
    		+ String(currentDate.getDate()).padStart(2, '0');
    
		let ulbValue = [page["ulb"].get_value()]; 
		let postingDate = formattedDate;
		frappe.call({
			method: "water_tax.schedule_events.water_connection.calculate_bill_logs_on_ulbs",
			args: {
				ulb_list: ulbValue,  
				date: postingDate
			},
			callback: function(r) {
				if (r.exc) {
					frappe.msgprint(__('Error occurred while processing.'));
				} 
			}
		});
		});  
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
  
  
  
  
  
  
  
  
  
  
  
  
  