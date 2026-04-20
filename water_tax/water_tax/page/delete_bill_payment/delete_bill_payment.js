
frappe.pages["delete-bill-payment"].on_page_show = function (wrapper) {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
	  parent: wrapper,
	  title: "Reverse Payment Receipt",
	  single_column: true,
	});
	page.start = 0;
	page.clear_actions();
	page.clear_menu();
	page.clear_custom_actions();
  $(page.body).addClass("page-layout-main-section");

	$(`<hr><h4 class="form-section-heading">${__("Search Criteria")}</h4>`).appendTo(
	  page.body
	);
	const filters = [
		{
			fieldname: "ulb",
			label: __("ULB"),
			fieldtype: "Link",
			options: "ULB",
			placeholder: "ULB(auto fill per user authorization)",
			reqd: true,
		  },
		{ fieldname: "application_type", label: __("Application Type"), fieldtype: "Select", options: ["", "New Connection", "Cashdesk"], placeholder:"Enter", reqd: true},
		{ fieldname: "water_connection_id", label: __("Water Connection ID"), fieldtype:"Data",placeholder: "Enter"},
		{ fieldname: "receipt_no", label: __("Receipt No"), fieldtype: "Data",placeholder:"Enter"},
		{ fieldname: "mobile_no", label: __("Mobile No"), fieldtype: "Data" ,placeholder:"Enter"},

	];

	const filter_group = $('<div class="row"></div>').appendTo(page.body);
	filters.forEach((filter) => {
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

	page.receipt_no.$wrapper.hide();

    page.application_type.$input.on('change', function() {
        const selectedType = page.application_type.get_value();

        if (selectedType === __("New Connection")) {
            page.water_connection_id.df.label = __("Water Application ID");
            page.water_connection_id.refresh();  
            page.receipt_no.$wrapper.hide();
        } else if (selectedType === __("Cashdesk")) {
            page.water_connection_id.df.label = __("Water Connection ID");
            page.water_connection_id.refresh(); 
            page.receipt_no.$wrapper.show();
        } else {
            page.receipt_no.$wrapper.hide();
        }
    });

	// Create buttons
	const button_group = $(`
		  <div class="form-group row">
			  <div class="col-sm-12 text-right">
          <button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">${__("Clear")}</button>
          <button class="btn btn-primary search-btn btn-md px-5" id="search_btn">${__("Search")}</button>
			  </div>
		  </div>
	  `).appendTo(page.body);
	$("#search_btn").on("click", function () {	
	  const filters = {};
	  filters.name = page.water_connection_id.get_value();
	  filters.ulb = page.ulb.get_value();
	  filters.application_type = page.application_type.get_value();
	  filters.mobile_number = page.mobile_no.get_value();
	  filters.receipt_no = page.receipt_no.get_value();

	  search_data(filters, page);
	});
	$("#clear_btn").on("click", function () {
	  page.body.find(".result-container").remove();
	  filters.forEach((filter) => {
		page[filter.fieldname].set_value("");
	  });
	});
  };
  function search_data(filters, page) {
	page.body.find(".result-container").remove();
	frappe.call({
	   method:
	   "water_tax.water_tax.page.delete_bill_payment.delete_bill_payment.search_applications",
	   args: filters,
	  callback: function (r) {
		if (r.message) {
		  display_results(r.message, page);
		} else {
		  display_no_results_message(page);
		}
	  },
	});
  }
function display_results(results, page) {
    const result_container = $('<div class="result-container"></div>').appendTo(page.body);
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
        <table class="table table-bordered main-table">
            <caption style="caption-side: top; text-align: left; font-weight: bold; font-size: 18px; margin-bottom: 10px;">
            </caption>
            <thead>
                <tr>
					<th>Application Type</th>
                    <th>Consumer ID/Application ID</th>
                    <th>Old ID</th>
                    <th>Name</th>
                    <th>Zone</th>
                    <th>Colony</th>
                    <th>Ward</th>
                    <th>Address</th>
                    <th>Mobile No.</th>
                    <th>Connection Type</th>
                    <th>Connection Usage Type</th>
                    <th>Connection Usage Sub Type</th>
                    <th>Connection Size</th>
                </tr>
            </thead>
            <tbody></tbody>
        </table>
    `).appendTo(result_container);

    results.forEach((result) => {
        const row = $(`
            <tr>
				<td>${result.application_type || ""}</td>
                <td>${result.consumer_id || ""}</td>
                <td></td>
                <td>${result.applicant_name_english || ""}</td>
                <td>${result.zone || ""}</td>
                <td>${result.colony_name || result.colony || ""}</td>
                <td>${result.ward || ""}</td>
                <td>${result.address || ""}</td>
                <td>${result.mobile_number || ""}</td>
                <td>${result.connection_type || ""}</td>
                <td>${result.water_usage_type || ""}</td>
                <td>${result.water_usage_sub_type || ""}</td>
                <td>${result.connection_size || ""}</td>
            </tr>
        `).appendTo(table.find("tbody"));

        row.on("click", function () {
            // Hide the main table
            $('.main-table').hide();
		    $('.filter-group').hide(); 
		    $('.button-group').hide(); 
            frappe.call({
                method: "water_tax.water_tax.page.delete_bill_payment.delete_bill_payment.search_consumer",
                args: {
                    consumer_id: result.consumer_id,
					application_type: result.application_type
                },
                callback: function(response) {
                    const data = response.message;

                    $('.details-container').remove();
                    if (data && data.length > 0) {
                        const detailsTable = $(`
                            <div class="details-container">
                                <table class="table table-bordered details-table">
                                    <thead>
                                        <tr>
											<th>Application Type</th>
                                            <th>Consumer ID/Application ID</th>
                                            <th>Receipt No.</th>
                                            <th>Receipt Date</th>
                                            <th>Owner Name</th>
                                            <th>Owner Name in Hindi</th>
                                            <th>Payment Mode</th>
                                            <th>Paid Amount</th>
                                            <th>Rebate</th>
                                            <th>Lok Adalat Discount</th>
                                            <th>Remark</th>
                                          ${data.some(row => row.cheque) ? '<th>Cheque Status</th>' : ''}
										  	<th>User ID</th>
                                        </tr>
                                    </thead>
                                    <tbody></tbody>
                                </table>
                            </div>
                        `).appendTo(result_container);

                        const tbody = detailsTable.find("tbody");
                        data.forEach((row) => {
							const paymentModes = [];
							if (row.cash) paymentModes.push("Cash");
							if (row.cheque) paymentModes.push("Cheque");
							if (row.upi) paymentModes.push("UPI");
							if (row.pos) paymentModes.push("POS");

							const paymentModeString = paymentModes.join(", ");
                            const tableRow = $(`
                                <tr>
									<td>${row.application_type || ""}
                                    <td>${row.consumer_id || ""}</td>
                                    <td>${row.name || ""}</td>
                                    <td>${row.receipt_date || ""}</td>
                                    <td>${row.consumer_name || ""}</td>
                                    <td>${row.consumer_namehindi|| ""}</td>
                                    <td>${paymentModeString || ""}</td>
                                    <td>${(row.amount || 0).toFixed(2)}</td>
									<td>${(row.rebate || 0).toFixed(2)}</td>
									<td>${(row.calculate_lok_adalat_discount || 0).toFixed(2)}</td>

                                    <td>${row.deletion_remark || ""}</td>
                                    ${row.cheque ? `<td>${row.cheque_status || "--"}</td>` : ''}                                    
					                 <td>${row.user_id || "--"}</td>
                                </tr>
                            `).appendTo(tbody);

							tableRow.on("click", function () {
								$('html, body').animate({
									scrollTop: $(document).height()
								}, 500); 
								$('.filter-group').hide();
								$('.button-group').hide();
								let formContainer = $('.form-container');
							
								if (formContainer.length === 0) {
									formContainer = $(`
										<div class="form-container">
											<style>
												.form-row {
													display: flex;
													flex-wrap: wrap;
													margin-bottom: 15px;
												}
												.form-group {
													flex: 1 0 25%;
													padding: 0 10px;
													box-sizing: border-box;
												}
												.form-group label {
													display: block;
													margin-bottom: 5px;
												}
												.form-buttons {
													margin-top: 75px;
													display: flex;
													justify-content: flex-end;
												}
												.form-buttons button {
													margin-left: 10px;
												}
												 .mandatory {
													color: red;
													font-weight: bold;
													margin-left: 5px;
												}
													  .attachment-label {
													text-decoration: underline;
													color:  #383f9a;
												}

												/* Red color for the paragraph */
												.attachment-info {
													color: red;
													font-size: 0.9em;
													margin-top: 5px;
												}
											</style>
											
											<h4>Details of Transaction</h4>
											<div class="form-row">
												<div class="form-group">
													<label>Receipt No:<span></span></label>
													<input type="text" class="form-control" id="receipt-no" value="" readonly />
												</div>
												<div class="form-group">
													<label>Connection ID/Application ID:<span></span></label>
													<input type="text" class="form-control" id="connection-id" value="" readonly />
												</div>
												<div class="form-group">
													<label>Receipt Date:<span></span></label>
													<input type="text" class="form-control" id="receipt-date" value="" readonly />
												</div>
												<div class="form-group">
													<label>Owner Name:<span></span></label>
													<input type="text" class="form-control" id="owner-name" value="" readonly />
												</div>
											</div>
											<div class="form-row">
												<div class="form-group">
													<label>Zone:<span ></span></label>
													<input type="text" class="form-control" id="zone" value="" readonly />
												</div>
												<div class="form-group">
													<label>Ward:<span></span></label>
													<input type="text" class="form-control" id="ward" value="" readonly />
												</div>
												<div class="form-group">
													<label>Colony:<span></span></label>
													<input type="text" class="form-control" id="colony" value="" readonly />
												</div>
												<div class="form-group">
													<label>Address:<span></span></label>
													<input type="text" class="form-control" id="address" value="" readonly />
												</div>
											</div>
											<div class="form-row">
												<div class="form-group">
													<label>Transaction Time:<span></span></label>
													<input type="text" class="form-control" id="transaction-time" value="" readonly />
												</div>
												<div class="form-group">
													<label>Payment Mode:<span></span></label>
													<input type="text" class="form-control" id="payment-mode" value="" readonly />
												</div>
												<div class="form-group">
													<label>Mobile No:<span ></span></label>
													<input type="text" class="form-control" id="mobile-no" value="" readonly />
												</div>
												<div class="form-group">
													<label>Email:<span></span></label>
													<input type="text" class="form-control" id="email" value="" readonly />
												</div>
											</div>
											<div class="form-row">
												<div class="form-group">
													<label>Paid Amount:<span></span></label>
													<input type="text" class="form-control" id="paid-amount" value="" readonly />
												</div>
												<div class="form-group">
													<label>Rebate:<span></span></label>
													<input type="text" class="form-control" id="rebate" value="" readonly />
												</div>
												<div class="form-group">
													<label>Lok Adalat Discount:<span></span></label>
													<input type="text" class="form-control" id="lok-adalat-discount" value="" readonly />
												</div>
												<div class="form-group">
													<label>Remark:<span></span></label>
													<input type="text" class="form-control" id="remark" value="" readonly />
												</div>
											</div>
											<div class="form-row">
												<div class="form-group">
													<label>Remark:<span class="mandatory">*</span></label>
													<input type="text" class="form-control" id="remarks" class="form-control mandatory">
												</div>
											</div>
											<div class="form-group">
											<label class="attachment-label">Attachment:<span class="mandatory">*</span></label>
											<p class="attachment-info">Supported formats: .jpg, .png, .svg, .pdf | Max File size: 10MB</p>
                                             <button type="button" class="btn btn-primary" id="custom-upload-btn">Upload File</button>
											<div id="uploaded-file-info" style="margin-top: 10px; color: green;"></div>
										    </div>

											<div class="form-buttons">
												<button class="btn btn-primary delete-btn">Reverse Payment</button>
												<button class="btn btn-secondary back-btn">Back</button>
											</div>
										</div>
									`).appendTo(result_container);
									formContainer.find('#custom-upload-btn').on('click', function () {
										const uploader = new frappe.ui.FileUploader({
											doctype: "Water Tax Cash Desk",
											docname: row.name,
											allow_multiple: false,
											restrictions: {
												allowed_file_types: [".jpg", ".png", ".svg", ".pdf"],
												max_file_size: 10 * 1024 * 1024 // 10 MB
											},
											on_success(file) {
												const file_url = file.file_url;
									            $('#uploaded-file-info').html(`✅ File uploaded: <a href="${file_url}" target="_blank">${file.file_name}</a>`);
												$('#custom-upload-btn').data('file-url', file_url);
											}
										});
									});
									
									formContainer.find('.back-btn').on("click", function() {
										formContainer.remove();
									});
							
									formContainer.find('.delete-btn').on("click", function (e) {
										e.preventDefault();
										const remark = formContainer.find('#remarks').val().trim();
										const attachment_url = $('#custom-upload-btn').data('file-url');

										if (!remark) {
											frappe.msgprint({
												title: __('Validation Error'),
												message: __('Please fill the "Remark" field before Reverse Payment.'),
												indicator: 'red'
											});
											return;
										}

										if (!attachment_url) {
											frappe.msgprint({
												title: __('Validation Error'),
												message: __('Please upload an attachment  before Reverse Payment.'),
												indicator: 'red'
											});
											return;	
										}
										frappe.confirm(
											__("Are you sure you want to reverse this transaction?"),
											function () {
												frappe.call({
													method: "water_tax.water_tax.page.delete_bill_payment.delete_bill_payment.cancel_bill_and_update_credit",
													args: {
														application_type: row.application_type,
														transaction_name: row.name,
														reverse_message: remark,
														attachment_url: attachment_url || ""
													},
													freeze: true,
													freeze_message: __("Reversing...")
												}).then(response => {
													if (response.message && response.message.status === "success") {
														frappe.msgprint({
															title: __("Success"),
															message: __("Transaction Receipt Successfully Reversed"),
															indicator: "green"
														});
														setTimeout(() => {
															window.location.href = "/app/water-charges";
														}, 2000);
													}
												}).catch(error => {
													frappe.msgprint({
														title: __("Error"),
														message: __("An error occurred while reversing the transaction. Please try again."),
														indicator: "red"
													});
												});
											},
											function () {
												frappe.msgprint({
													title: __("Cancelled"),
													message: __("Transaction reversal has been cancelled."),
													indicator: "blue"
												});
											}
										);
										
									});
									

								} else {
									formContainer.find('input').val('');
								}
								formContainer.find('#receipt-no').val(row.name || "");
								formContainer.find('#connection-id').val(row.water_connection || "");
								formContainer.find('#receipt-date').val(row.receipt_date || "");
								formContainer.find('#owner-name').val(row.consumer_name || "--");
								formContainer.find('#zone').val(row.zone || "");
								formContainer.find('#ward').val(row.ward || "");
								formContainer.find('#colony').val(row.colony_name || row.colony || "");
								formContainer.find('#address').val(row.address || "N/A");
								formContainer.find('#transaction-time').val(row.receipt_time || "N/A");
								formContainer.find('#payment-mode').val((() => {
									const paymentModes = [];
									if (row.cash) paymentModes.push("Cash");
									if (row.cheque) paymentModes.push("Cheque");
									if (row.upi) paymentModes.push("UPI");
									if (row.pos) paymentModes.push("POS");
									return paymentModes.join(", ") || "N/A";
								})());
								formContainer.find('#mobile-no').val(row.mobile_number || "");
								formContainer.find('#email').val(row.email_id || "N/A");
								formContainer.find('#paid-amount').val((row.amount || 0).toFixed(2));
                                formContainer.find('#rebate').val((row.rebate_amount || 0).toFixed(2));
								formContainer.find('#lok-adalat-discount').val((row.discount_amount || 0).toFixed(2));
								formContainer.find('#remark').val(row.deletion_remark || "N/A");
							});
							
							
                        });
                    } else {
                        frappe.msgprint("No details found for this consumer ID.");
						$('.main-table').show();

                    }
                }
            });
        });
    });
}

  function display_no_results_message(page) {
	const result_container = $('<div class="result-container"></div>').appendTo(
	  page.body
	);
	const message = $(
	  "<div>No data found based on the selected filter.</div>"
	)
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