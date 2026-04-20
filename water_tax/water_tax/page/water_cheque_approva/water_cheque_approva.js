frappe.pages['water-cheque-approva'].on_page_show = function(wrapper) {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __('Cheque Approval'),
		single_column: true
	});
	page.start = 0;
	page.clear_actions();
	page.clear_menu();
	page.clear_custom_actions();

	$(page.body).addClass("page-layout-main-section");

    $(`<h4 class="form-section-heading">${__("Search Criteria")}</h4>`).appendTo(page.body);

	const search_filters = [
		{
			fieldname: "ulb",
			label: __("ULB Code"),
			fieldtype: "Link",
			options: "ULB",
			reqd: true,
			placeholder: __("ULB(auto fill per user authorization)")
		},
		{
		  fieldname: "cheque_collection_date",
		  label: __("Cheque Collection Date"),
		  fieldtype: "Date",
		  options: "",
		  reqd: true,
		  placeholder: __("Enter Current Date")
		},
		{
		  fieldname: "user_id",
		  label: __("User ID"),
		  fieldtype: "Link",
		  options: "User",
		  placeholder: __("Select")
		},
		{
		  fieldname: "cheque_number",
		  label: __("Cheque Number"),
		  fieldtype: "Data",
		  placeholder: __("Enter Cheque Number")
		},
		{
		  fieldname: "water_connection",
		  label: __("Water Connection"),
		  fieldtype: "Data",
		  options: "",
		  placeholder: __("Enter Water ID")
		},
	  ];

	frappe.call({
		method: 'frappe.client.get_list',
		args: {
			doctype: 'User',
			fields: ['name'],
			filters: [
				['Has Role', 'role', 'in', ['Water Clerk','Water HOD']]
			]
		},
		callback: function(response) {	
			if (!response.message || response.message.length === 0) {
				frappe.msgprint(__('No users found with the specified roles.'));
				return;
			}
			const user_ids = response.message.map(user => user.name);

			const user_id_filter = search_filters.find(filter => filter.fieldname === 'user_id');
			if (user_id_filter) {
				user_id_filter.get_query = function() {
					return {
						filters: {
							name: ['in', user_ids] 
						}
					};
				};
			}
	}
	}); 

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

		field.df.onchange = function () {
			page.body.find(".result-container").remove();
			$(".search-btn").prop('disabled', false).text('Get Pending Cheques');
			page.body.find("#export_btn").remove();
			page.body.find("#floating_cheque_button").remove()
			page.body.find("#confirm_cheque").remove();
			page.body.find("#reject_cheque").remove();
			page.body.find("#table_header").remove();
		};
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
                <button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">${__("Clear")}</button>
                <button class="btn btn-primary search-btn btn-md px-5" id="search_btn">${__("Get Pending Cheques")}</button>
            </div>
        </div>
    `).appendTo(page.body);

  $(".search-btn").on("click", function () {
	page.body.find(".result-container").remove();
	page.body.find("#export_btn").remove();
	page.body.find("#floating_cheque_button").remove()
	page.body.find("#confirm_cheque").remove();
	page.body.find("#reject_cheque").remove();
	page.body.find("#table_header").remove();
    const filters = {};
    search_filters.forEach((filter) => {
      filters[filter.fieldname] = page[filter.fieldname].get_value();
    });
	if(page["ulb"].get_value() && page["cheque_collection_date"].get_value()) {
    	search_applications(filters, page);
	}else{
		frappe.msgprint(__("Please select ULB and Cheque Collection Date"));
	}
  });

  $(".clear-btn").on("click", function () {
    page.body.find(".result-container").remove();
    search_filters.forEach((filter) => {
      page[filter.fieldname].set_value("");
	  $(".search-btn").prop('disabled', false).text('Get Pending Cheques');
	  page.body.find("#export_btn").remove();
	  page.body.find("#floating_cheque_button").remove()
	  page.body.find("#confirm_cheque").remove();
	  page.body.find("#reject_cheque").remove();
	  page.body.find("#table_header").remove();
    });
  });
  

}

function search_applications(filters, page) {
	page.body.find(".result-container").remove();
	frappe.call({
	  method:
		"water_tax.water_tax.page.water_cheque_approva.water_cheque_approva.search_applications",
	  args: filters,
	  freeze: true,
	  freeze_message: __('Searching...'),
	  callback: function (r) {
		if (r.message) {
		  check_pendings(r.message, page);
		} else {
		  display_no_results_message(page);
		}
	  },
	});

  }

  function check_pendings(results, page) {
	cnt = 0;
	itr = 0;
	results.forEach((result) => {
		if(result.status=="Pending") {
			itr = itr+1;
		}else{
			cnt=cnt+1;
		}
	})

	if(itr>0) {
		display_results(results, page);
	}
	if(cnt==results.length) {
		display_no_results_message(page);
	}	
  }

  function display_results(results, page) {
	const excel_button = $(`
		<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css">
		<style>
		.cs_btn {
			background-color: white;
    		color: #164897;
			margin-left: 300px;
			border-radius: 10px;  
			padding: 8px 10px; 
		}
		</style>
		<div class="form-group row mt-5">
			<div class="col-sm-12 text-right">
				<button class="cs_btn" id="export_btn">
				<i class="fa-solid fa-download"></i> Export in Excel
				</button>
			</div>
		</div>
	`).appendTo(page.body);

	$("#export_btn").on("click", function () {
		export_data(results, page);
	  });

	  $(`<h4 class="form-section-heading" id="table_header">${__("Cheque Details Found")}</h4>`).appendTo(page.body);  
	const result_container = $('<div class="result-container" id="result-container"></div>').appendTo(
	  page.body
	);
	
	if (results.length === 0) {
	  display_no_results_message(page);
	  return;
	}
	const table = $(`
		  <style>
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
				  	  <th>${__("Select")}</th>
					  <th>${__("Transaction ID")}</th>
					  <th>${__("Connection ID")}</th>
					  <th>${__("Owner Name")}</th>
					  <th>${__("Bank Name")}</th>
					  <th>${__("Cheque Date")}</th>
					  <th>${__("Cheque No.")}</th>
					  <th>${__("Cheque Status")}</th>
					  <th>${__("Cheque Clear Date")}</th>
					  <th>${__("Token No./Remark")}</th>
					  <th>${__("View All")}</th>
				  </tr>
			  </thead>
			  <tbody></tbody>
		  </table>
	  `).appendTo(result_container);
  
	results.forEach((result) => {
		if(result.status=="Pending") {
			$(".search-btn").prop('disabled', true).text('Get Pending Cheques');
			const row = $(`
					<tr>
						<td><input type="checkbox" class="select-application" data-id="${result.source_id || ""}"></td>	
						<td>${result.source_id || ""}</td>
						<td>${result.water_connection || result.source_id || ""}</td>
						<td>${result.account_holder_name || ""}</td>
						<td>${result.bank_name || ""}</td>
						<td>${result.cheque_issue_date ? new Date(result.cheque_issue_date).toLocaleDateString() : ""}</td>
						<td>${result.cheque_number || ""}</td>
						<td>${result.status || ""}</td>
						<td><input type="date" class="cheque-clear-date" value="${result.cheque_clear_date|| ""}" style="border: none; border-bottom: 1px solid #ccc; padding: 3px; width: 90%;"></td>
						<td><input type="text" class="token-no" value="${result.token_no|| ""}" style="border: none; border-bottom: 1px solid #ccc; padding: 3px; width: 90%;"></td>
						<td><button type="button" class="open-dialog-btn">
								<i class="fa fa-search"></i> 
							</button></td>
					</tr>
				`).appendTo(table.find("tbody"));
				row.find(".cheque-clear-date").on("change", function () {
					const newValue = $(this).val();
					result.cheque_clear_date = newValue; // Update the row data
				});
				row.find(".token-no").on("input", function () {
					result.token_no= $(this).val(); // Update row data
				});        
					// Add listener to the "View All" button
					row.find("button").on("click", function () {
						frappe.call({
							method:
							  "water_tax.water_tax.page.water_cheque_approva.water_cheque_approva.day_closure_status",
							args: {
								source_id : result.source_id,
							},
							freeze: true,
							freeze_message: __('Searching...'),
							callback: function (r) {
							  if (r.message) {
								open_dialog(result,r.message);
							  }
							}
						  });
						
					});
					selectedApplication = null;
					row.find(".select-application").on("change", function () {
						$(".select-application").not(this).prop("checked", false);
						if ($(this).is(":checked")) {
							selectedApplication = $(this).data("id");
							res = result;
						} else {
							selectedApplication = null; 
						}
					});
		}
	});

	renderChequeButtons(page)
	
	$("#confirm_cheque").on("click", function () {
        if (selectedApplication) {
				frappe.confirm(
					'Are you sure you want to proceed?',
					() => {
						approveCheque(selectedApplication, res);  
					}
					
				);
					

        } else {
          frappe.msgprint({
            title: __('Reminder'),
            message: __('Please select a Transaction ID.'),
            indicator: 'orange'
        });
        }
    });

	$("#reject_cheque").on("click", function () {
        if (selectedApplication) {				
			frappe.confirm(
					'Are you sure you want to proceed?',
					() => {
						rejectCheque(selectedApplication, res); 
					}
					
				);
			

        } else {
          frappe.msgprint({
            title: __('Reminder'),
            message: __('Please select a Transaction ID.'),
            indicator: 'orange'
        });
        }
    });


	function approveCheque(selectedApplication, res) {
		// Validate input early to avoid unnecessary processing
		if (!res || !res.name || !res.account_holder_name || !res.amount || !res.cheque_number) {
			return frappe.msgprint(__('Missing necessary data fields.'));
		}
	
		if (!res.cheque_clear_date && !res.token_no) {
			return frappe.msgprint(__('Cheque Clearance Date and Token No. required'));
		}
	
		// Prepare common data for credit creation
		const creditData = {
			account_holder_name: res.account_holder_name,
			amount: res.amount,
			bank_name: res.bank_name,
			cheque_issue_date: res.cheque_issue_date,
			cheque_number: res.cheque_number,
			mobile_no: res.mobile_no,
			source_doctype: res.source_doctype,
			source_id: res.source_id,
			status: res.status,
			ulb: res.ulb,
			user_id: res.user_id,
			water_connection: res.water_connection,
			cheque_clear_date: res.cheque_clear_date,
			remark: res.token_no
		};
	
		// Handle database updates based on the source doctype
		const updateChequeApprovalStatus = () => {
			const approvalMappings = {
				"Water Connection": () => frappe.db.set_value('Water Connection', res.source_id, 'cheque_approved', 1),
				"Water Reconnection": () => frappe.db.set_value('Water Reconnection', res.source_id, 'cheque_approved', 1),
				"Water Disconnection": () => frappe.db.set_value('Water Disconnection', res.source_id, 'cheque_approved', 1),
				"Water Missing Connection Creation": () => frappe.db.set_value('Water Missing Connection Creation', res.source_id, 'cheque_approved', 1),
				"Water Tax Cash Desk": () => {
					const updateNOCAndDisconnection = () => {
						frappe.call({
							method: 'frappe.client.get_value',
							args: {
								doctype: 'Water Charges Apply for NOC',
								filters: { cheque_number: res.cheque_number, water_connection: res.water_connection },
								fieldname: ['name']
							},
							callback: ({ message }) => {
								if (message?.name) {
									frappe.db.set_value('Water Charges Apply for NOC', message.name, 'cheque_approved', 1);
								}
							}
						});
	
						frappe.call({
							method: 'frappe.client.get_value',
							args: {
								doctype: 'Water Disconnection',
								filters: { due_cheque_number: res.cheque_number, water_connection_id: res.water_connection },
								fieldname: ['name']
							},
							callback: ({ message }) => {
								if (message?.name) {
									frappe.db.set_value('Water Disconnection', message.name, 'cheque_approved_for_clear_dues', 1);
								}
							}
						});
	
						frappe.db.set_value('Water Tax Cash Desk', res.source_id, 'cheque_status', 'Completed');
					};
					updateNOCAndDisconnection();
				}
			};
	
			const updateAction = approvalMappings[res.source_doctype];
			if (updateAction) updateAction();
		};
	
		// Create credit and update log
		/*const createCredit = () =>
			frappe.call({
				method: "water_tax.water_tax.page.water_cheque_approva.water_cheque_approva.settle_cheque_amount",
				args: { data: creditData }
			});
		*/	
	
		const updateChequePaymentLog = () =>
			frappe.call({
				method: "water_tax.water_tax.page.water_cheque_approva.water_cheque_approva.update_cheque_payment_log",
				args: { docname: res.name, new_value: res }
			});
	
		// Execute the approval process
		const executeApproval = () => {
			updateChequeApprovalStatus();
	
			// Call updateChequePaymentLog in all cases
			Promise.all([
				res.source_doctype !== "Water Tax Cash Desk" ? "" : Promise.resolve(),
				updateChequePaymentLog()
			])
				.then(() => {
					frappe.msgprint(__('Cheque Approved Successfully'));
					setTimeout(() => window.location.href = '/app/water-cheque-approva', 2000);
				})
				.catch(error => frappe.msgprint(__('Error occurred: ') + error));
		};
	
		executeApproval();
	}
	

	function rejectCheque(selectedApplication, res) {


		// Validate necessary data fields early on
		if (!res || !res.name || !res.account_holder_name || !res.amount || !res.cheque_number) {
			frappe.msgprint(__('Missing necessary data fields.'));
			return;
		}

		if (!res.token_no) {
			frappe.msgprint(__('Token No. required'));
			return;
		}
		
		// Prepare the request data once
		const demandData = {
			account_holder_name: res.account_holder_name,
			amount: res.amount,
			bank_name: res.bank_name,
			cheque_issue_date: res.cheque_issue_date,
			cheque_number: res.cheque_number,
			mobile_no: res.mobile_no,
			source_doctype: res.source_doctype,
			source_id: res.source_id,
			status: res.status,
			ulb: res.ulb,
			user_id: res.user_id,
			water_connection: res.water_connection,
			cheque_clear_date: res.cheque_clear_date,
			remark: res.token_no
		};
	
		// Create a function for error handling to avoid duplication
		const handleError = (error, context) => {
			console.error(`${context} error:`, error);
			frappe.msgprint(__('Error occurred: ') + error);
		};
	
		// Function to call the server method for creating credit
		const createDemand = () => {
			return new Promise((resolve, reject) => {
				frappe.call({
					method: "water_tax.water_tax.page.water_cheque_approva.water_cheque_approva.create_demand", 
					args: { data: demandData },
					callback: (response) => {
						if (response.message) {
							resolve(response);
						} else {
							//reject(__('Failed to approve the cheque'));
						}
					},
					error: (error) => reject(error)
				});
			});
		};
	
		// Function to call the server method for updating the cheque payment log
		const updateChequePaymentLog2 = () => {
			return new Promise((resolve, reject) => {
				frappe.call({
					method: "water_tax.water_tax.page.water_cheque_approva.water_cheque_approva.update_cheque_payment_log_reject",  
					args: { docname: res.name, new_value: res },
					callback: (response) => {
						if (response.message.status === "success") {
							resolve(response);
						} else {
							reject(__('Error updating cheque payment log'));
						}
					},
					error: (xhr, status, error) => reject(error)
				});
			});
		};
	
		// Execute both promises concurrently
		Promise.all([createDemand(), updateChequePaymentLog2()])
			.then(() => {
				frappe.msgprint(__('Rejected'));
				setTimeout(() => {
					window.location.href = '/app/water-cheque-approva'; // Redirect after success
				}, 2000); // Timeout in milliseconds (2 seconds)
			})
			.catch((error) => {
				frappe.msgprint(error);
			});
		
	}
			
	}


  function export_data(results, page) {
	let workbook = `<?xml version="1.0"?>
		<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
				  xmlns:o="urn:schemas-microsoft-com:office:office"
				  xmlns:x="urn:schemas-microsoft-com:office:excel"
				  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
			<Styles>
				<Style ss:ID="Header">
					<Font ss:Bold="1"/>
					<Alignment ss:Horizontal="Center"/>
					<Borders>
						<Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
						<Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
						<Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
						<Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
					</Borders>
				</Style>
			</Styles>
			<Worksheet ss:Name="TableData">
				<Table>
					<Row>
						<Cell ss:StyleID="Header"><Data ss:Type="String">${__("Transaction ID")}</Data></Cell>
						<Cell ss:StyleID="Header"><Data ss:Type="String">${__("Connection ID")}</Data></Cell>
						<Cell ss:StyleID="Header"><Data ss:Type="String">${__("Owner Name")}</Data></Cell>
						<Cell ss:StyleID="Header"><Data ss:Type="String">${__("Bank Name")}</Data></Cell>
						<Cell ss:StyleID="Header"><Data ss:Type="String">${__("Cheque Date")}</Data></Cell>
						<Cell ss:StyleID="Header"><Data ss:Type="String">${__("Cheque No")}</Data></Cell>
						<Cell ss:StyleID="Header"><Data ss:Type="String">${__("Cheque Status")}</Data></Cell>
						<Cell ss:StyleID="Header"><Data ss:Type="String">${__("Cheque Clear Date")}</Data></Cell>
						<Cell ss:StyleID="Header"><Data ss:Type="String">${__("Token No/Rejection Mark")}</Data></Cell>
					</Row>`;

	// Iterate through `data` to populate rows
	results.forEach((item) => {
		workbook += `
					<Row>
						<Cell><Data ss:Type="String">${item.source_id || ''}</Data></Cell>
						<Cell><Data ss:Type="String">${item.water_connection || item.source_id }</Data></Cell>
						<Cell><Data ss:Type="String">${item.account_holder_name || ''}</Data></Cell>
						<Cell><Data ss:Type="String">${item.bank_name || ''}</Data></Cell>
						<Cell><Data ss:Type="String">${item.cheque_issue_date || ''}</Data></Cell>
						<Cell><Data ss:Type="String">${item.cheque_number || ''}</Data></Cell>
						<Cell><Data ss:Type="String">${item.status || ''}</Data></Cell>
						<Cell><Data ss:Type="String">${item.cheque_clear_date || ''}</Data></Cell>
						<Cell><Data ss:Type="String">${item.token_no || ''}</Data></Cell>
					</Row>`;
	});

	workbook += `
				</Table>
			</Worksheet>
		</Workbook>`;

	const blob = new Blob([workbook], { type: "application/vnd.ms-excel" });
	const link = document.createElement("a");
	link.href = URL.createObjectURL(blob);
	link.download = "Exported_Table_Data.xls";
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
}


  function open_dialog(result,closure) {
	const defaultChequeClearDate = result.cheque_clear_date || "";
    const defaultTokenNo =  result.token_no || "";
    const dialog = new frappe.ui.Dialog({
        title: "Cheque Details",
        fields: [
               {
                "fieldname": "water_connection",
                "fieldtype": "Data",
                "label": __("Connection ID"),
                "read_only": 1,
				default:result.water_connection
               },
			   {
                "fieldname": "cheque_number",
                "fieldtype": "Data",
                "label": __("Cheque Number"),
                "read_only": 1,
                default:result.cheque_number
               },
			   {
                "fieldname": "day_closure_status",
                "fieldtype": "Data",
                "label": __("Day Closure Status"),
                "read_only": 1,
				default:closure.day_closure_status
               },  
			   {
                "fieldname": "transaction_date",
                "fieldtype": "Date",
                "label": __("Transaction Date"),
                "read_only": 1,
				default:result.creation
               },
			   {
                "fieldname": "column_break_izbh",
                "fieldtype": "Column Break"
               },
			   {
                "fieldname": "user_id",
                "fieldtype": "Data",
                "label": __("Owner Name"),
                "read_only": 1,
                default:result.user_id
               },   
               {
                "fieldname": "cheque_date",
                "fieldtype": "Date",
                "label": __("Cheque Date"),
                "read_only": 1,
                default:result.cheque_issue_date
               },
			   {
                "fieldname": "day_closure_date",
                "fieldtype": "Data",
                "label": __("Day Closure Date"),
                "read_only": 1,
				default:closure.day_closure_date
               },  
			   {
                "fieldname": "transaction_time",
                "fieldtype": "Time",
                "label": __("Transaction Time"),
                "read_only": 1,
				default:result.creation
               },   
			   {
                "fieldname": "column_break_izbh",
                "fieldtype": "Column Break"
               },
			   {
                "fieldname": "mobile_no",
                "fieldtype": "Data",
                "label": __("Mobile No"),
                "read_only": 1,
				default:result.mobile_no
               },
			   {
                "fieldname": "bank_name",
                "fieldtype": "Data",
                "label": __("Bank Name"),
                "read_only": 1,
                default:result.bank_name
               },
			   {
                "fieldname": "day_closure_by",
                "fieldtype": "Data",
                "label": __("Day Closure By"),
                "read_only": 1,
				default:closure.day_closed_by
               },
			   {
                "fieldname": "cheque_clear_date",
                "fieldtype": "Date",
                "label": __("Cheque Clear Date"),
				default: defaultChequeClearDate,
				"read_only": 1 
               },
			   {
                "fieldname": "column_break_izbh",
                "fieldtype": "Column Break"
               },
			   {
                "fieldname": "amount",
                "fieldtype": "Currency",
                "label": __("Amount"),
                "read_only": 1,
				default:result.amount
               },
			   {
                "fieldname": "cheque_status",
                "fieldtype": "Data",
                "label": __("Cheque Status"),
                "read_only": 1,
                default:result.status
               },
               {
                "fieldname": "transaction_id",
                "fieldtype": "Data",
                "label": __("Transaction ID"),
                "read_only": 1,
				default:result.source_id
               },
               {
                "fieldname": "token_no",
                "fieldtype": "Data",
                "label": __("Token No./Rejection Remark"),
				default: defaultTokenNo,
				"read_only": 1
               },
        ],
        primary_action_label: 'OK',
        primary_action: function () {
			let values = dialog.get_values(); 

			dialog.hide();
		}  
    });

	
    // Set custom height and width
    dialog.$wrapper.css({
        'width': '1700px',  
        'height': '900px',
        'max-height': '80%', 
        'overflow-y': 'auto' 
    });
    dialog.$wrapper.find('.modal-title').css({
		'border-bottom': '3px solid #707af9 ', 
	});
  
    dialog.show();
}

function update_table_row(result, chequeClearDate, tokenNo) {
    // Find the row by Transaction ID (result.source_id)
    const row = $(`#result-container tbody tr`).filter(function () {
        return $(this).find("td").eq(1).text() == result.source_id; // Transaction ID is in 2nd column
    });

    if (row.length) {
        // Update the "Cheque Clear Date" and "Token No./Rejection Remark" columns
        row.find("td").eq(8).text(chequeClearDate || ""); // Update Cheque Clear Date (index 8)
        row.find("td").eq(9).text(tokenNo || ""); // Update Token No./Rejection Remark (index 9)
    }
}
  
  function display_no_results_message(page) {
	const result_container = $('<div class="result-container"></div>').appendTo(
	  page.body
	);
	const message = $(`<div>${__("No  Data found based on the Search.")}</div>`)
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
  
  function renderChequeButtons(page) {
		$('#floating_cheque_button, #cheque_buttons').remove();

		const cheque_action_buttons = $(`
			<style>
			.cheque-button-container {
				position: fixed;
				bottom: 20px;
				right: 30px;
				z-index: 999;
				display: none; /* Initially hidden */
			}
			.floating-cheque-button {
				position: fixed;
				bottom: 20px;
				right: 20px;
				background-color: #164897;
				color: white;
				border: none;
				border-radius: 50%;
				padding: 15px;
				font-size: 20px;
				cursor: pointer;
				z-index: 1000;
			}
			.floating-cheque-button i {
				font-size: 24px;
			}
		</style>

		<!-- Floating Button -->
		<button class="floating-cheque-button" id="floating_cheque_button">
			<i class="fa fa-money-check"></i>
		</button>

		<!-- Cheque Action Buttons -->
		<div class="cheque-button-container" id="cheque_buttons">
			<div class="form-group row">
				<div class="col-sm-12 text-right">
					<button class="btn btn-primary confirm_cheque btn-md px-5" id="confirm_cheque">
						${__("Confirm Cheque")}
					</button>
					<button class="btn btn-outline-danger border border-danger reject_cheque btn-md px-5 mr-2" id="reject_cheque">
						${__("Reject Cheque")}
					</button>
				</div>
			</div>
		</div>
		`).appendTo(page.body);

		$('#floating_cheque_button').on('click', function () {
			var buttonContainer = document.getElementById('cheque_buttons');
			buttonContainer.style.display =
				(buttonContainer.style.display === 'none' || buttonContainer.style.display === '')
					? 'block'
					: 'none';
		});
	}