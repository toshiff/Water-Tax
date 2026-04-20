frappe.pages["water-track-application"].on_page_show = function (
  wrapper
) {
  $(wrapper).empty();
  var page = frappe.ui.make_app_page({
    parent: wrapper,
    title: "Water Track Application",
    single_column: true,
  });
  page.start = 0;
  page.clear_actions();
  page.clear_menu();
  page.clear_custom_actions();
  $(page.body).addClass("page-layout-main-section");

  $('<h4 class="form-section-heading">Track Application</h4>').appendTo(
    page.body
  );
  const application_filter = [
    {
      fieldname: "application_type",
      label: "Application Type",
      fieldtype: "Select",
      options: ["", "New Connection", "Reconnection", "Disconnection","NOC"],
      reqd: true,
    },
    {
      fieldname: "application_no",
      label: "Application No.",
      fieldtype: "Data",
    },
    { fieldname: "status", label: "Status", fieldtype: "Select", options: ["", "Pending", "Document Verified", "Inspection Done/Demand Generated", "Payment Collected", "Returned", "Returned L2", "Approved","Rejected"], },
  ];

  const application_filter_group = $('<div class="row"></div>').appendTo(
    page.body
  );
  application_filter.forEach((filter) => {
    const field_wrapper = $('<div class="col-md-3"></div>').appendTo(
      application_filter_group
    );
    const field = frappe.ui.form.make_control({
      df: filter,
      parent: field_wrapper,
      render_input: true,
    });
    field.refresh();
    page[filter.fieldname] = field;
  });

  $('<hr><h4 class="form-section-heading">Search Criteria</h4>').appendTo(
    page.body
  );
  const search_filters = [
    {
      fieldname: "zone",
      label: "Zone",
      fieldtype: "Link",
      options: "Zone",
    },
    {
      fieldname: "ward",
      label: "Ward",
      fieldtype: "Link",
      options: "Ward",
    },
    {
      fieldname: "colony",
      label: "Colony",
      fieldtype: "Link",
      options: "Colony",
    },
    {
      fieldname: "mobile_number",
      label: "Mobile Number",
      fieldtype: "Int"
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

  $('<hr><h4 class="form-section-heading">Created On</h4>').appendTo(page.body);
  const date_filters = [
    {
      fieldname: "from_date",
      label: "From Date",
      fieldtype: "Date",
      reqd: true,
      default: frappe.datetime.add_months(frappe.datetime.get_today(), -1),
    },
    {
      fieldname: "to_date",
      label: "To Date",
      fieldtype: "Date",
      reqd: true,
      default: frappe.datetime.get_today(),
    },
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

    if (filter.default) {
      field.set_value(filter.default);
    }
  });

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
    const mobile_number = page.mobile_number.get_value();
    const from_date = page.from_date.get_value();
    const to_date = page.to_date.get_value();
    if (mobile_number && !/^\d{10}$/.test(mobile_number)) {
      frappe.msgprint({
          title: __('Invalid Mobile Number'),
          indicator: 'red',
          message: __('Please enter a valid 10-digit mobile number.')
      });
      return; // Stop execution if the validation fails
  }
  if (!from_date || !to_date) {
    frappe.msgprint({
      title: __('Missing Dates'),
      indicator: 'red',
      message: __('Please select both "From Date" and "To Date".')
    });
    return;
  }
    filters.application_type = page.application_type.get_value();
    filters.application_no = page.application_no.get_value();
    filters.status = page.status.get_value();

    filters.zone = page.zone.get_value();
    filters.ward = page.ward.get_value();
    filters.colony = page.colony.get_value();
    filters.mobile_number = mobile_number;

    filters.from_date = page.from_date.get_value();
    filters.to_date = page.to_date.get_value();
    search_applications(filters, page);
  });

  const all_filters = search_filters.concat(application_filter, date_filters);

  $("#clear_btn").on("click", function () {
    page.body.find(".result-container").remove();
    all_filters.forEach((filter) => {
      page[filter.fieldname].set_value("");
    });
  });
};

function search_applications(filters, page) {
  page.body.find(".result-container").remove();
  frappe.call({
    method:
      "water_tax.water_tax.page.water_track_application.water_track_application.search_applications",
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
  const result_container = $('<div class="result-container"></div>').appendTo(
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
        <table class="table table-bordered table-responsive">
            <thead>
                <tr>
                    <th>App Type</th>
                    <th>Status</th>
                    <th>App No.</th>
                    <th>Consumer Name</th>
                    <th>Property ID</th>
                    <th>Zone</th>
                    <th>Colony</th>
                    <th>Ward</th>
                    <th>Mobile No</th>
                    <th>Created On</th>
                    <th>Applied By</th>
                    <th>Approved On</th>
                    <th>Approved By</th>
                </tr>
            </thead>
            <tbody></tbody>
        </table>
    `).appendTo(result_container);
  results.forEach((result) => {
    const row = $(`
            <tr>
                <td>${result.application_type || ""}</td>
                <td>${result.status || ""}</td>
                <td>${result.application_no || ""}</td>
                <td>${result.consumer_name || ""}</td>
                <td>${result.property || ""}</td>
                <td>${result.zone || ""}</td>
                <td>${result.colony || ""}</td>
                <td>${result.ward || ""}</td>
                <td>${result.mobile_number || ""}</td>
                <td>${
                  frappe.format(result.created_on, { fieldtype: "Date" }) || ""
                }</td>
                <td>${result.applied_by || ""}</td>
                <td>${
                  frappe.format(result.approved_on, { fieldtype: "Date" }) || ""
                }</td>
                <td>${result.approved_by || ""}</td>
            </tr>
        `).appendTo(table.find("tbody"));

    row.css("cursor", "pointer");
    row.on("click", function () {
      let url = frappe.urllib.get_full_url(
        `/app/water-application-details?application_no=${encodeURIComponent(
          result.application_no
        )}`
      );
      window.location.href = url;
    });
  });
}

function display_no_results_message(page) {
  const result_container = $('<div class="result-container"></div>').appendTo(
    page.body
  );
  const message = $(
    "<div>No Connection Data found based on the selected filter.</div>"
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
