frappe.pages["water-connection-sea"].on_page_show = function (wrapper) {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
	  parent: wrapper,
	  title: "New Connection Form",
	  single_column: true,
	});
	page.current_page = 1; // Track the current page
    page.page_size = 50; // Default page size
    page.total_results = 0; // Total results count

	page.clear_actions();
	page.clear_menu();
	page.clear_custom_actions();
	$(page.body).addClass("page-layout-main-section");

	const ulb = [
	  {
		fieldname: "ulb",
		label: "ULB Code",
		fieldtype: "Link",
		options: "ULB",
		reqd: true,
		placeholder: "ULB(auto fill per user authorization)"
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

	
	$('<hr><h4 class="form-section-heading">Search By</h4>').appendTo(
		page.body
	  );  

	const search_type_filters = [
		{
		  fieldname: "property",
		  label: "Property ID",
		  fieldtype: "Check",
		  placeholder: "Check",
		  id: "property" 
		},
		{
			fieldname: "rental",
			label: "Rental ID",
			fieldtype: "Check",
			placeholder: "Check",
			id: "rental" 
		},
		{
			fieldname: "without_property_rental",
			label: "Without Property/Rental",
			fieldtype: "Check",
			placeholder: "Check",
			id: "without_property_rental" 
		},
	  ];

	const filter_group_parent = $('<div class="row"></div>').appendTo(page.body);
	search_type_filters.forEach((filter) => {
	  const field_wrapper = $('<div class="col-md-3"></div>').appendTo(
		filter_group_parent
	  );
	  const field = frappe.ui.form.make_control({
		df: filter,
		parent: field_wrapper,
		render_input: true,
	  });
	  field.refresh();
	  page[filter.fieldname] = field;

		if (filter.fieldname === "property") {
			field.$input.attr("id", "property-checkbox");
		} 
		if (filter.fieldname === "rental") {
			field.$input.attr("id", "rental-checkbox");
		}
		if (filter.fieldname === "without_property_rental") {
			field.$input.attr("id", "without_property_rental-checkbox");
		}
	});

    // Adding a new section for property_redirect
    // $('<hr><h4 class="form-section-heading">If you do not have property id, Please <a href='https:www.figma.com/proto/CKtbqlt0DDoLbiQbMn3oBl/Srit-Project?node-id=812-6193&starting-point-node-id=208%3A6867' target='_blank' style='color: #164897; text-decoration: underline;'>Click</a> here to Create One."}</h4>').appendTo(page.body);

	$('<hr><h4 class="form-section-heading"></h4>').appendTo(page.body);

	const property_redirect_html = `
		<div class="row">
			<div class="col-md-12">
				<p>If you do not have a property ID, please 
					<a href="property-register/new-property-register-nybuwdhfjr" 
					   target="_blank" 
					   style="color: #164897; ">
					   Click here
					</a> to create one.
				</p>
			</div>
		</div>
	`;
	$(property_redirect_html).appendTo(page.body);
	

	$('<hr><h4 class="form-section-heading" id="section_hl">Search Criteria</h4>').appendTo(
		page.body
	  );  
  
	
	const search_filters_property = [
	  {
		fieldname: "property_id",
		label: "Property Tax ID",
		fieldtype: "Data",
		options: "Property",
		placeholder: "Enter Property ID",
		get_query: function(){
			return {
				query: "water_tax.query.set_property_tax_id_filter",
				filters: {
					ulb: page.ulb.get_value()
				}
			};
		}
	  },
	  {
		fieldname: "old_id",
		label: "Old Property ID",
		fieldtype: "Data",
		placeholder: "Old Property ID"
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
		fieldname: "colony",
		label: "Colony",
		fieldtype: "Link",
		options: "Colony",
		placeholder: "Select",
		get_query: function() {
			return {
				query: "property_tax.controllers.queries.get_colony_filter",
				filters: {
					ulb_city_code: page.ulb.get_value(),
					ward: page.ward.get_value()
				}
			};
		  }
	  },
	  { fieldname: "mobile_no", label: "Mobile No", fieldtype: "Data", placeholder: "Mobile No." },
	  {
		fieldname: "samagra_id",
		label: "Samagra ID",
		fieldtype: "Data",
		placeholder: "Samagra ID"
	  },
	];
  
	
	const filter_group_property = $('<div class="row" id="property-filters"></div>').appendTo(page.body);
	search_filters_property.forEach((filter) => {
	  const field_wrapper = $('<div class="col-md-3"></div>').appendTo(
		filter_group_property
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
	
	const search_filters_rental = [
		{
		  fieldname: "rental_id",
		  label: "Rental ID",
		  fieldtype: "Data",
		  placeholder: "Enter Rental ID"
		},
		{
		  fieldname: "old_id_r",
		  label: "Old Rental ID",
		  fieldtype: "Data",
		  placeholder: "Old Rental ID"
		},
		{ fieldname: "ward_r", label: "Ward", fieldtype: "Link", options: "Ward", placeholder: "Select" , get_query: function() {
			return {
				query: "water_tax.query.get_ward_filter",
				filters: {
					ulb: page.ulb.get_value()
				}
			};
		  }},
		  { fieldname: "zone_r", label: "Zone", fieldtype: "Link", options: "Zone", placeholder: "Select" , get_query: function() {
			return {
				query: "water_tax.query.filter_query.get_zone_filter_ulb_only",
				filters: {
					ulb: page.ulb.get_value()
				}
			};
		  }},
		  {
			fieldname: "colony_r",
			label: "Colony",
			fieldtype: "Link",
			options: "Colony",
			placeholder: "Select",
			get_query: function() {
				return {
					query: "water_tax.query.filter_query.get_colony_filter_ulb_only",
					filters: {
						ulb: page.ulb.get_value()
					}
				};
			  }
		  },
		{ fieldname: "mobile_no_r", label: "Mobile No", fieldtype: "Data", placeholder: "Mobile No." },
		{
		  fieldname: "samagra_id_r",
		  label: "Samagra ID",
		  fieldtype: "Data",
		  placeholder: "Samagra ID"
		},
	  ];

	
	  const filter_group_rental = $('<div class="row" id="rental-filters"></div>').appendTo(page.body);
	  search_filters_rental.forEach((filter) => {
		const field_wrapper = $('<div class="col-md-3"></div>').appendTo(
		  filter_group_rental
		);
		const field = frappe.ui.form.make_control({
		  df: filter,
		  parent: field_wrapper,
		  render_input: true,
		});
		field.refresh();
		page[filter.fieldname] = field;
		if (filter.fieldname === "mobile_no_r") {
			page.mobile_no_r.$input.on('blur', function() {
				const mobileNo = page.mobile_no_r.get_value();
				if (mobileNo && !/^\d{10}$/.test(mobileNo)) { 
					frappe.msgprint({
						title: __('Invalid Mobile Number'),
						indicator: 'red',
						message: __('Please enter a valid 10-digit mobile number.')
					});
					page.mobile_no_r.set_value('');  
				}
			});
		}
	  });

	  	$('#rental-filters').hide();
		$('#property-filters').hide();
		$('#section_hl').hide();

		// Event listeners for checkboxes
		$('#property-checkbox').change(function() {
			if ($(this).is(':checked')) {
				$('#section_hl').show();
				$('#property-filters').show();
				$('#rental-filters').hide();
				page["rental"].set_value(0);
				page["without_property_rental"].set_value(0);
				$('#rental-results').hide();
				search_filters_rental.forEach((filter) => {
					page[filter.fieldname].set_value("");
				});
			} else {
				$('#property-filters').hide();
				$('#property-results').hide();
			}
		});

		$('#rental-checkbox').change(function() {
			if ($(this).is(':checked')) {
				$('#section_hl').show();
				$('#rental-filters').show();
				$('#property-filters').hide();
				page["property"].set_value(0);
				page["without_property_rental"].set_value(0);
				$('#property-results').hide();
				search_filters_property.forEach((filter) => {
					page[filter.fieldname].set_value("");
				});
			} else {
				$('#rental-filters').hide();
				$('#rental-results').hide();
			}
		});

		$('#without_property_rental-checkbox').change(function() {
			if ($(this).is(':checked')) {
				page["rental"].set_value(0);
				page["property"].set_value(0);
				$('#property-filters').hide();
				$('#rental-filters').hide();
				$('#property-results').hide();
				$('#rental-results').hide();
				frappe.new_doc('Water Connection', {
					ulb: page["ulb"].get_value(),
				});
			} 
		});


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
	  filters["ulb"] = page["ulb"].get_value();
	  if(page["property"].get_value()){
		search_filters_property.forEach((filter) => {
			filters[filter.fieldname] = page[filter.fieldname].get_value();
		});
		}
	  if(page["rental"].get_value()){
		search_filters_rental.forEach((filter) => {
			filters[filter.fieldname] = page[filter.fieldname].get_value();
		});
		}
	  if(page["ulb"].get_value()) {
		if(page["property"].get_value()){
			const filters = gather_filters(page);
			page.current_page = 1; // Reset to first page
			search_property_data(filters, page);
		}else if(page["rental"].get_value()){
			const filters = gather_filters2(page);
			page.current_page = 1; // Reset to first page
			search_rental_data(filters, page);
		}else{
			msgprint("None selected");
		}
	 }else{
		msgprint("Please select ULB");
	 }
	});
  
	$(".clear-btn").on("click", function () {
	  page.body.find(".result-container").remove();
	  search_filters_property.forEach((filter) => {
		page[filter.fieldname].set_value("");
	  });
	  search_filters_rental.forEach((filter) => {
		page[filter.fieldname].set_value("");
	  });
	});
  };

  function search_property_data(filters, page) {

	const mobileNo = page["mobile_no"].get_value();

	if (mobileNo && (!/^\d{10}$/.test(mobileNo))) {
		frappe.msgprint(__('Please enter a valid 10-digit mobile number.')); 
	}else{
	page.body.find(".result-container").remove();
	frappe.call({
	  method:
		"water_tax.water_tax.page.water_connection_sea.water_connection_sea.get_property_details",
	  args: { ...filters },
	  freeze: true,
	  freeze_message: "Searching Results...",
	  callback: function (r) {
		if (r.message.total_results>0) {
			page.total_results = r.message.total_results;
			update_pagination(page);
		  	display_results_property(r.message, page);
		} else {
		  	display_no_results_message(page);
		}
	  },
	});
  }
}

function gather_filters(page) {
    return {
        ulb_city_code: page["ulb"].get_value(),
        name: page["property_id"].get_value(),
        old_property_id: page["old_id"].get_value(),
        colony: page["colony"].get_value(),
        ward_no: page["ward"].get_value(),
        zone: page["zone"].get_value(),
        mobile_no: page["mobile_no"].get_value(),
		samagarh_id: page["samagra_id"].get_value(),
        page: page.current_page,
        page_size: page.page_size
    };
}

function gather_filters2(page) {
    return {
        ulb: page["ulb"].get_value(),
        name: page["rental_id"].get_value(),
        old_id: page["old_id_r"].get_value(),
        colony: page["colony_r"].get_value(),
        ward: page["ward_r"].get_value(),
        zone: page["zone_r"].get_value(),
        mobile_number: page["mobile_no_r"].get_value(),
		samagra_id: page["samagra_id_r"].get_value(),
        page: page.current_page,
        page_size: page.page_size
    };
}

function update_results(page) {
	const filters = gather_filters(page);
    search_property_data(filters, page);
}

function update_results2(page) {
	const filters2 = gather_filters2(page);
    search_rental_data(filters2, page);
}

  
  function search_rental_data(filters, page) {
	console.log("Rental Filters: ",filters);
	const mobileNo = page["mobile_no_r"].get_value();

	if (mobileNo && (!/^\d{10}$/.test(mobileNo))) {
		frappe.msgprint(__('Please enter a valid 10-digit mobile number.')); 
	}else{
	page.body.find(".result-container").remove();
	frappe.call({
	  method:
		"water_tax.water_tax.page.water_connection_sea.water_connection_sea.get_rental_details_page",
	  args: filters,
	  callback: function (r) {
		if (r.message.total_results>0) {
			page.total_results = r.message.total_results;
			update_pagination(page);
		  	display_results_rental(r.message, page);
		} else {
		  	display_no_results_message(page);
		}
	  },
	});
 }
}

 
 function display_results_property(results, page) {
	let finl = results.results;
	const result_container = $('<div class="result-container" id="property-results"></div>').appendTo(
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
					  <th>Property ID</th>
					  <th>Name</th>
					  <th>Father/Husband Name</th>
					  <th>Ward</th>
					  <th>Zone</th>
					  <th>Colony</th>
					  <th>Address</th>
					  <th>Old Property ID</th>
				  </tr>
			  </thead>
			  <tbody></tbody>
		  </table>
	  `).appendTo(result_container);
  
	finl.forEach((result) => {
	  const row = $(`
			  <tr>
				  <td>${result.name || ""}</td>
				  <td>${result.owner_name || ""}</td>
				  <td>${result.father_husband_name_in_english || ""}</td>
				  <td>${result.ward || ""}</td>
				  <td>${result.zone || ""}</td>
				  <td>${result.colony || ""}</td>
				  <td>${result.house_no || ""}</td>
				  <td>${result.old_property_id || ""}</td>
			  </tr>
		  `).appendTo(table.find("tbody"));
	  row.css("cursor", "pointer");
	  row.on("click", function () {
		frappe.new_doc('Water Connection', {
			property: result.name,
		});

	  });
	});

	const pagination_controls = $(`
        <div class="form-group row text-center result-container">
            <div class="col-sm-12">
                <button id="prev_btn" class="btn btn-secondary" ${page.current_page === 1 ? 'disabled' : ''}>Previous</button>
                <span id="page_info" style="margin: 0 10px;">Page ${page.current_page}</span>
                <button id="next_btn" class="btn btn-secondary" ${page.current_page * page.page_size >= page.total_results ? 'disabled' : ''}>Next</button>
            </div>
        </div>
    `).appendTo(result_container);

    // Event listeners for pagination buttons
    $('#prev_btn').on('click', function () {
        if (page.current_page > 1) {
            page.current_page--;
            update_results(page);
        }
    });

    $('#next_btn').on('click', function () {
        if (page.current_page * page.page_size < page.total_results) {
            page.current_page++;
            update_results(page);
        }
    });
    update_pagination(page);

  }


  function display_results_rental(results, page) {
	let finl2 = results.results;
	const result_container = $('<div class="result-container" id="rental-results"></div>').appendTo(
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
					  <th>Rental ID</th>
					  <th>Name</th>
					  <th>Father/Husband Name</th>
					  <th>Ward</th>
					  <th>Zone</th>
					  <th>Colony</th>
					  <th>Address</th>
					  <th>Old Property ID</th>
				  </tr>
			  </thead>
			  <tbody></tbody>
		  </table>
	  `).appendTo(result_container);
  
	finl2.forEach((result) => {
	  const row = $(`
			  <tr>
				  <td>${result.name || ""}</td>
				  <td>${result.name1 || ""}</td>
				  <td>${result.father_name || ""}</td>
				  <td>${result.shop_ward || ""}</td>
				  <td>${result.shop_zone || ""}</td>
				  <td>${result.shop_colony || ""}</td>
				  <td>${result.shop_no || ""}</td>
				  <td>${""}</td>
			  </tr>
		  `).appendTo(table.find("tbody"));
	  row.css("cursor", "pointer");
	  row.on("click", function () {
		frappe.new_doc('Water Connection', {
			rental: result.name,
		});

	  });
	});

	const pagination_controls = $(`
        <div class="form-group row text-center result-container">
            <div class="col-sm-12">
                <button id="prev_btn" class="btn btn-secondary" ${page.current_page === 1 ? 'disabled' : ''}>Previous</button>
                <span id="page_info" style="margin: 0 10px;">Page ${page.current_page}</span>
                <button id="next_btn" class="btn btn-secondary" ${page.current_page * page.page_size >= page.total_results ? 'disabled' : ''}>Next</button>
            </div>
        </div>
    `).appendTo(result_container);

    // Event listeners for pagination buttons
    $('#prev_btn').on('click', function () {
        if (page.current_page > 1) {
            page.current_page--;
            update_results2(page);
        }
    });

    $('#next_btn').on('click', function () {
        if (page.current_page * page.page_size < page.total_results) {
            page.current_page++;
            update_results2(page);
        }
    });
    update_pagination(page);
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
  
  function update_pagination(page) {
    $('#page_info').text(`Page ${page.current_page}`);
    $('#prev_btn').prop('disabled', page.current_page === 1);
    $('#next_btn').prop('disabled', page.current_page * page.page_size >= page.total_results);
}