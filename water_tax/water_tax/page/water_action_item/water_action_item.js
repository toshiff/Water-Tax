frappe.pages["water-action-item"].on_page_show = function (wrapper) {
  $(wrapper).empty();
  var page = frappe.ui.make_app_page({
    parent: wrapper,
    title: "Action Item",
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

  if (frappe.session.user != "Administrator") {
    frappe.call({
      method: 'frappe.client.get_value',
      args: {
        'doctype': 'User Permission',
        'filters': { 'user': frappe.session.user, 'allow': "ULB" },
        'fieldname': [
          'for_value'
        ]
      },
      callback: function (r) {
        if (!r.exc) {
          page["ulb"].set_value(r.message.for_value);
        }
      }
    });
  }

  const search_filters = [
    {
      fieldname: "application_type",
      label: "Application Type",
      fieldtype: "Select",
      options: ["", "New Connection", "Reconnection", "Disconnection", "NOC"],
      placeholder: "Select"
    },
    {
      fieldname: "workflow_state",
      label: "Status",
      fieldtype: "Link",
      options: "Workflow State",
      placeholder: "Select"
    },
    {
      fieldname: "application_number",
      label: "Application No",
      fieldtype: "Data",
      placeholder: "Application Number"
    },
    { fieldname: "ward", label: "Ward", fieldtype: "Link", options: "Ward", placeholder: "Select" ,
      get_query: function() {
				return {
          query: "property_tax.controllers.queries.get_ward_filter",
          filters: {
            ulb_city_code: page.ulb.get_value()
          }
        };
			}
    },
    { fieldname: "zone", label: "Zone", fieldtype: "Link", options: "Zone", placeholder: "Select",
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
    { fieldname: "mobile_number", label: "Mobile No", fieldtype: "Data", placeholder: "Mobile No." },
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

  $('<hr><h4 class="form-section-heading">Created On</h4>').appendTo(
    page.body
  );
  const date_filters = [
    { fieldname: "from_date", label: "From Date", fieldtype: "Date", placeholder: "Date" },
    { fieldname: "to_date", label: "To Date", fieldtype: "Date", placeholder: "Date" },
  ];

  const date_filter_group = $('<div class="row"></div>').appendTo(page.body);
  date_filters.forEach((filter) => {
    const field_wrapper = $('<div class="col-md-3"></div>').appendTo(
      date_filter_group
    );
    const field = frappe.ui.form.make_control({
      df: filter,
      parent: field_wrapper,
      render_input: true,
    });
    field.refresh();
    page[filter.fieldname] = field;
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
    search_filters.concat(date_filters).forEach((filter) => {
      filters[filter.fieldname] = page[filter.fieldname].get_value();
    });
    search_applications(filters, page);
  });

  $(".clear-btn").on("click", function () {
    page.body.find(".result-container").remove();
    search_filters.concat(date_filters).forEach((filter) => {
      page[filter.fieldname].set_value("");
    });
  });
};

function search_applications(filters, page) {
  page.body.find(".result-container").remove();
  frappe.call({
    method:
      "water_tax.water_tax.page.water_action_item.water_action_item.search_applications",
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
  const result_container = $('<div class="result-container" style="max-height: 500px; overflow: auto;"></div>').appendTo(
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
                  <th>App Type</th>
                  <th>Status</th>
                  <th>App No.</th>
                  <th>Consumer Name</th>
                  <th>Zone</th>
                  <th>Colony</th>
                  <th>Ward</th>
                  <th>Mobile No.</th>
                  <th>Submitted On</th>
                  <th>Applied By</th>
                  <th>Approved On</th>
                  <th>Approved By</th>
                </tr>
            </thead>
            <tbody></tbody>
        </table>
    `).appendTo(result_container);

  // Mapping of application types to URLs
  const urlMapping = {
    "New Connection": "water-connection",
    "Reconnection": "water-reconnection",
    "Disconnection": "water-disconnection",
    "NOC": "water-charges-apply-for-noc"
  };

  results.forEach((result, index) => {
    const row = $(`
            <tr>
                <td>${result.application_type || ""}</td>
                <td>${result.status || ""}</td>
                <td>${result.application_number || ""}</td>
                <td>${result.consumer_name || ""}</td>
                <td>${result.zone || ""}</td>
                <td>${result.colony_name || ""}</td>
				        <td>${result.ward|| ""}</td>
                <td>${result.mobile_number || ""}</td>
		            <td>${result.submitted_on || ""}</td>
                <td>${result.applied_by || ""}</td>
                <td>${result.approved_on || ""}</td>
                <td>${result.approved_by || ""}</td>
            </tr>
        `).appendTo(table.find("tbody"));
    row.css("cursor", "pointer");
    row.on("click", function () {
      if(result.status != "Approved") {
        const applicationType = result.application_type;
        const doctypeUrl = urlMapping[applicationType];
        const newUrl = `/app/${doctypeUrl}/${result.application_number}`;
        window.location.href = newUrl;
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
