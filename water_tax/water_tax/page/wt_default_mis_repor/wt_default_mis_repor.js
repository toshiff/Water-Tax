
frappe.pages['wt_default_mis_repor'].on_page_show = function(wrapper) {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __('Defaulter Report'),
		single_column: true
	});
	
	page.current_page = 1;
	page.page_size = 50;
	page.total_results = 0;

	page.clear_actions();
	page.clear_menu();
	page.clear_custom_actions();
	$(page.body).addClass("page-layout-main-section");

	$(`<h4 class="form-section-heading"></h4>`).appendTo(page.body);

	const search_filters = [
	  
		{
			fieldname: "ulb",
			label: "ULB",
			fieldtype: "Link",
			options: "ULB",
			placeholder: "ULB(auto fill per user authorization)",
		  },
		  {
			fieldname: "water_id",
			label: "Connection ID",
			fieldtype: "Data",
			placeholder: "Enter Water ID",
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
			fieldname: "months",
			label: "Due From (In Month)",
			fieldtype: "Select",
			options: [" ",6,12,18,24],
			placeholder: "Select Month",
		  },
		  {
			fieldname: "amount_from",
			label: "Amount From",
			fieldtype: "Float",
			placeholder: "Enter Amount",
		  },
		  {
			fieldname: "amount_to",
			label: "Amount To",
			fieldtype: "Float",
			placeholder: "Enter Amount",
		  },
		  {
            fieldname: "billing_type",
            label: "Billing Type",
            fieldtype: "Link",
            options: "Water Billing Type",
            hidden: false
        },
		  {
			fieldname: "division",
			label: "Division",
			fieldtype: "Link",
			options: "Division",
			hidden:true
		  },
	];

	const filter_group = $('<div class="row"></div>').appendTo(page.body);
	search_filters.forEach(filter => {
		const field_wrapper = $('<div class="col-md-3"></div>').appendTo(filter_group);
		const field = frappe.ui.form.make_control({
			df: {
				...filter
			},
			parent: field_wrapper,
			render_input: true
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

	const button_group = $(`
		<div class="form-group row">
			<div class="col-sm-12 text-right">
				<button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">${__('Clear')}</button>
				<button class="btn btn-primary search-btn btn-md px-5" id="search_btn">${__('Generate Excel')}</button>
			</div>
		</div>
	`).appendTo(page.body);

	$('#search_btn').on('click', function () {
		page.current_page = 1;
		search_consumser(gather_filters(page), page);
	});


	function gather_filters(page) {
		const filters = {};
		search_filters.forEach(filter => {
			filters[filter.fieldname] = page[filter.fieldname].get_value();
		});
		return filters;
	}
	function search_consumser(filters, page) {
		page.body.find('.result-container').remove();
		page.body.find('.pagination-container').remove();
		page.body.find('#downloadPdfBtnGroup').remove();

		frappe.call({
			method: 'water_tax.water_tax.page.wt_default_mis_repor.wt_default_mis_repor.get_consumerdefaulter_data',
			args: { ...filters},
		});
	}
}