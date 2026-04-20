
frappe.pages["certificate-download"].on_page_show = function (wrapper) {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
	  parent: wrapper,
	  title: "Download Certificate",
	  single_column: true,
	});
	page.start = 0;
	page.clear_actions();
	page.clear_menu();
	page.clear_custom_actions();

	$(page.body).addClass("page-layout-main-section");

	$('<h4 class="form-section-heading">Search Criteria</h4>').appendTo(
		page.body
	  );
	  const ulb = [
		{
		  fieldname: "ulb",
		  label: "ULB",
		  fieldtype: "Link",
		  options: "ULB",
		  placeholder: "ULB(auto fill per user authorization)",
		  reqd: true,
		},
	  ];
	  const ulb_group = $('<div class="row"></div>').appendTo(page.body);
	  ulb.forEach((filter) => {
		const field_wrapper = $('<div class="col-md-3"></div>').appendTo(ulb_group);
		const field = frappe.ui.form.make_control({
		  df: filter,
		  parent: field_wrapper,
		  render_input: true,
		});
		field.refresh();
		page[filter.fieldname] = field;
	  });

	$('<hr><h4 class="form-section-heading"></h4>').appendTo(
	  page.body
	);
	const filters = [
		{fieldname: "certificate_type",label: "Certificate Type",fieldtype:"Select",options:['','New Connection','NOC'],reqd:true,placeholder:"Select"},
		{fieldname: "water_connection_id",label: "Water Connection ID",fieldtype: "Data",placeholder:"Enter"},
		{fieldname: "mobile_no",label: "Mobile No.",fieldtype: "Data",placeholder:"Enter"},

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
	  if (filter.fieldname === "mobile_no") {
		page.mobile_no.$input.on('blur', function() {
			const mobileNo = page.mobile_no.get_value();
			if (mobileNo && !/^\d{10}$/.test(mobileNo)) { 
				frappe.msgprint({
					title: __('Invalid Mobile Number'),
					indicator: 'red',
					message: __('Please enter a valid 10-digit mobile number.')
				});
				page.mobile_no.set_value('');  
			}
		});
	}
	});
	page.certificate_type.$input.on('change', function() {
		const certificate_type = page.certificate_type.get_value();
		let link_to_doc = '';
    select_doc=""
    print_format=""
		if (certificate_type === 'New Connection') {
			link_to_doc = 'Water Connection';
            select_doc="Water Connection" 
            print_format="Water New Connection Certificate"

		} else if (certificate_type === 'NOC') {
			link_to_doc = 'Water';
            select_doc="Water" 
            print_format="water_noc_downloadcertificate" 

		}
		page.water_connection_id.df.options = link_to_doc;
		page.water_connection_id.refresh();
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


	// Create buttons
	const button_group = $(`
		  <div class="form-group row">
			  <div class="col-sm-12 text-right">
				  
				  <button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">Clear</button>
				<button class="btn btn-primary search-btn btn-md px-5" id="search_btn">Search</button>
			  </div>
		  </div>
	  `).appendTo(page.body);
	
	$("#search_btn").on("click", function () {	

	  const filters = {};
	  filters.ulb = page.ulb.get_value();
	  filters.certificate_type = page.certificate_type.get_value();
	  filters.application_number=page.water_connection_id.get_value();
	  filters.mobile_number=page.mobile_no.get_value();
	 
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
	page.results = []
	page.body.find(".result-container").remove();
	frappe.call({
	   method:
	   "water_tax.water_tax.page.certificate_download.certificate_download.search_applications",
	   args: filters,
	  callback: function (r) {
		if (r.message) {
			page.results = r.message 
		  display_results(page);
		} else {
		  display_no_results_message(page);
		}
	  },
	});
  }
function display_results(page) {
    const result_container = $('<div class="result-container"></div>').appendTo(page.body);
    if (page.results.length === 0) {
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
              <caption style="caption-side: top; text-align: left; font-weight: bold; font-size: 18px; margin-bottom: 10px;">
                  Consumer Found, click to download.
              </caption>
              <thead>
                  <tr>			      
					<th>Application Type</th>
                      <th>Application No.</th>
                      <th>Connection ID.</th>
					  <th>Consumer Name</th>
                      <th>Address</th>
                      <th>Ward</th>
                      <th>Zone</th>
                      <th>Colony</th>
                      <th>View All</th>
                  </tr>
              </thead>
              <tbody></tbody>
          </table>
      `).appendTo(result_container);
    
    page.results.forEach((result, index) => {
		console.log(index)
        const row = $(`
              <tr>
                  <td>${result.application_type || ""}</td>
                  <td>${result.name || ""}</td>
                  <td>${result.application_number || ""}</td>
				  <td>${result.applicant_name_english || ""}</td>
                  <td>${result.address || ""}</td>
                  <td>${result.ward || ""}</td>
                  <td>${result.zone || ""}</td>
                  <td>${result.colony || ""}</td>
                  <td>
                       <button type="button" class="open-dialog-icon" style="background: none; border: none;">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M10 2a8 8 0 105.3 14.3l5.4 5.4a1 1 0 001.4-1.4l-5.4-5.4A8 8 0 0010 2zm0 2a6 6 0 110 12 6 6 0 010-12z"/>
                          </svg>
                        </button>
                  </td>   
				</tr>`).appendTo(table.find("tbody"));

		row.on("click", () => {download_certificates(result)})
        row.find(".open-dialog-icon").on("click", function () {
			let dialog = new frappe.ui.Dialog({
				title: 'Consumer Detail',
				fields: [
					{
						fieldtype: 'HTML',
						fieldname: 'html_field'
					}
				]
			});
			dialog.$wrapper.find('.modal-dialog').css({
				"max-width": "55%",
				"height": "35vh",
			});
			dialog.fields_dict.html_field.$wrapper.html(frappe.render_template("certificate_download",{data:result}));
			dialog.show()
		});
	});
}
async function download_certificates(data) {
	if (data.esigned_cerificate_url) {
		window.open(data.esigned_cerificate_url, '_blank')
		return;
	}

	frappe.confirm("Certificate not Signed, Proceed to E-sign and dowload Signed certificate", async ()=> {
			debugger
		try {
			if(data.certificate_url) {
				water_tax.sign_certificate_via_emudra(data.name, data.doctype, data.ulb).then((esigned_cerificate_url) => {
				window.open(esigned_cerificate_url, '_blank')
				window.location.href = '/app/certificate-download';
			})
			} else {
				frm = {
					doc: {
						name: data.name,
						doctype: data.doctype,
						water_connection: data.application_number,
						water_connection_id: data.application_number
					}
				}
					frm.doc.water_connection = data.application_number
				
				await water_tax.get_and_save_certificate(frm, download=false);
				await water_tax.sign_certificate_via_emudra(data.name, data.doctype, data.ulb).then((esigned_cerificate_url) => {
						window.open(esigned_cerificate_url, '_blank')
					})
				window.location.href = '/app/certificate-download';
				}
		} catch (err) {
			console.error("Error during process:", err);
			frappe.msgprint("An error occurred while processing the certificate.");
		}
	});
}

// functionality if no data found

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
