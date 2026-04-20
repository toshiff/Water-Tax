frappe.pages["demand-vs-collection"].on_page_show = function (wrapper) {
  $(wrapper).empty();
  const page = frappe.ui.make_app_page({
    parent: wrapper,
    title: __("Demand vs Collection"),
    single_column: true,
  });

  page.current_page_summary = 1;
  page.page_size_summary = 10;
  page.total_results_summary = 0;
  page.current_page_detail = 1;
  page.page_size_detail = 50;
  page.total_results_detail = 0;

  page.clear_actions();
  page.clear_menu();
  page.clear_custom_actions();

  $(page.body).addClass("page-layout-main-section");

  $(`<h4 class="form-section-heading">${__("Search Criteria")}</h4>`).appendTo(
    page.body,
  );

  const search_filters = [
    {
      fieldname: "ulb",
      label: __("ULB"),
      fieldtype: "Link",
      options: "ULB",
      reqd: true,
    },
    {
			fieldname: "assessment_year",
			label: __("Year"),
			fieldtype: "Link",
			options: "Fiscal Year",
			reqd: true,
		},
    { fieldname: "month", label: "Month", fieldtype: "Select", options: "\n1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12", placeholder: "Select Month", reqd: true},

    {
      fieldname: "ward",
      label: __("Ward"),
      fieldtype: "Link",
      options: "Ward",
      placeholder: "Select",
      get_query: function () {
        return {
          query: "property_tax.controllers.queries.get_ward_filter",
          filters: {
            ulb_city_code: page.ulb.get_value(),
          },
        };
      },
    },
    {
      fieldname: "zone",
      label: __("Zone"),
      fieldtype: "Link",
      options: "Zone",
      placeholder: "Select",
      hidden: true,
      get_query: function () {
        return {
          query: "property_tax.controllers.queries.get_zone_filter",
          filters: {
            ulb_city_code: page.ulb.get_value(),
          },
        };
      },
    },
    {
      fieldname: "billing_type",
      label: "Billing Type",
      fieldtype: "Select",
      options: ['','Flat', 'Metered'],
      placeholder: "Select",
      hidden: true
  },
    {
      fieldname: "ward_no",
      label: __("Ward"),
      fieldtype: "Data",
      hidden: true,
    },
  ];

  const filter_group = $('<div class="row"></div>').appendTo(page.body);
  search_filters.forEach((filter) => {
    const field_wrapper = $('<div class="col-md-3"></div>').appendTo(
      filter_group,
    );
    const field = frappe.ui.form.make_control({
      df: filter,
      parent: field_wrapper,
      render_input: true,
    });
    field.refresh();
    page[filter.fieldname] = field;

    field.df.onchange = function () {
      page.body.find(".transaction-table").remove();
      page.body.find(".result-container").remove();
      page.body.find(".pagination-container").remove();
    };
  });

  let permitted_ulb = frappe.defaults.get_user_permissions();
  const ulb =
    permitted_ulb.ULB && permitted_ulb.ULB.length > 0
      ? permitted_ulb.ULB[0].doc
      : null;
  page.ulb.set_value(ulb);
  // page.assessment_year.set_value(erpnext.utils.get_fiscal_year(frappe.datetime.get_today()));

  const _button_group = $(
    `<div class="form-group row">
            <div class="col-sm-12 text-right">
                <button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">${__("Clear")}</button>
                <button class="btn btn-primary search-btn btn-md px-5" id="demand_search_btn">${__("Search")}</button>
            </div>
        </div>`,
  ).appendTo(page.body);

  $("#demand_search_btn").on("click", function () {
    if (!validate_filters(page)) return;
    page.current_page_summary = 1;
    const filters = _gather_filters(page);
    ward_wise_collections(filters, page);
  });

  $("#clear_btn").on("click", function () {
    page.body.find(".transaction-table").remove();
    page.body.find(".result-container").remove();
    page.body.find(".pagination-container").remove();
    search_filters.forEach((filter) => {
      page[filter.fieldname].set_value("");
    });
  });

  function validate_filters(page) {
    const ulb = page.ulb.get_value();
    const month = page.month.get_value();

    if (!ulb) {
      frappe.msgprint({
        title: __("Missing Data"),
        indicator: "red",
        message: __("Please select the ULB before searching."),
      });
      return false;
    }

    if (!month) {
      frappe.msgprint({
        title: __("Missing Data"),
        indicator: "red",
        message: __("Please select the month before searching."),
      });
      return false;
    }

    return true;
  }

  function _gather_filters(page) {
    const filters = {};
    search_filters.forEach((filter) => {
      filters[filter.fieldname] = page[filter.fieldname].get_value();
    });
    return filters;
  }

  function ward_wise_collections(filters, page) {
    page.body.find(".transaction-table").remove();
    page.body.find(".result-container").remove();
    page.body.find(".pagination-container").remove();

    frappe.call({
      method:
        "water_tax.water_tax.page.demand_vs_collection.demand_vs_collection.search_report",
      args: filters,
      freeze: true,
      freeze_message: __("Searching..."),
      callback: function (r) {
        if (r.message) {
          if (r.message.summary.length > 0) {
            demand_display_result(r.message.summary, page);
            create_pagination_controls(filters, page, true);
          } else {
            display_no_results_message(page);
          }
        } else {
          display_no_results_message(page);
        }
      },
    });
  }

  function demand_display_result(data, page) {
    $(page.body).find(".transaction-table").remove();

    const table_container = $(
      `<div class="transaction-table" style="margin-bottom: 50px;"></div>`,
    ).appendTo(page.body);
    const headerWrapper = $(
      '<div class="transaction-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;"></div>',
    ).appendTo(table_container);
    $(
      `<h4 style="color:#164897; margin-bottom: 20px;" class="form-section-heading"><u>${__("Ward Wise Collection Summary")}</u></h4>`,
    ).appendTo(headerWrapper);

    const tableDiv = $('<div class="datatable-container"></div>').appendTo(
      table_container,
    );

    const columns = [
      {
        id: "ward",
        name: __("<strong>Ward No.</strong>"),
        width: 240,
        editable: false,
      },
  
      {
        id: "total_connection",
        name: __("<strong>Total Water Connection Count</strong>"),
        width: 150,
        editable: false,
      },
      {
        id: "current_year_demand",
        name: __("<strong>Current Year Demand</strong>"),
        width: 180,
        editable: false,
        format: (val) => frappe.format(val, { fieldtype: "Currency" }) || "",

      },
      {
        id: "arrear_year_demand",
        name: __("<strong>Arrear Demand</strong>"),
        width: 180,
        editable: false,
        format: (val) => frappe.format(val, { fieldtype: "Currency" }) || "",

      },
      {
        id: "demand",
        name: __("<strong>Total Demand</strong>"),
        width: 200,
        editable: false,
        format: (val) => frappe.format(val, { fieldtype: "Currency" }) || "",

      },
      {
        id: "current_year_collection",
        name: __("<strong>Current Year Collection</strong>"),
        width: 180,
        editable: false,
        format: (val) => frappe.format(val, { fieldtype: "Currency" }) || "",

      },
      {
        id: "arrear_year_collection",
        name: __("<strong>Arrear Collection</strong>"),
        width: 180,
        editable: false,
        format: (val) => frappe.format(val, { fieldtype: "Currency" }) || "",

      },
      {
        id: "collection",
        name: __("<strong>Total Collection</strong>"),
        width: 200,
        editable: false,
        format: (val) => frappe.format(val, { fieldtype: "Currency" }) || "",
      },
      {
        id: "percentage",
        name: __("<strong>Percentage</strong>"),
        width: 120,
        editable: false,
        format: (val) => frappe.format(val, { fieldtype: "Percent" }) || "",
      },
    ];
    

    page.data_for_table_summary = data;

    const dataTable = new frappe.DataTable(tableDiv[0], {
      columns: columns,
      data: data,
      layout: "fixed",
      height: 400,
    });

    const filters = _gather_filters(page);

    const downloadButtonsWrapper = $("<div></div>").appendTo(headerWrapper);
    const downloadExcelButton = $(
      `<button class="btn btn-sm btn-primary" style="margin-right: 10px;"><i class="fa fa-file-excel-o" aria-hidden="true"></i> ${__("Excel")}</button>`,
    ).appendTo(downloadButtonsWrapper);
    const downloadPdfButton = $(
      `<button class="btn btn-sm btn-primary"><i class="fa fa-file-pdf-o" aria-hidden="true"></i> ${__("PDF")}</button>`,
    ).appendTo(downloadButtonsWrapper);

    downloadExcelButton.on("click", function () {
      downloadFiles("excel", filters);
    });

    downloadPdfButton.on("click", function () {
      downloadFiles("pdf", filters);
    });

    $(table_container).on("click", ".dt-row", function () {
      const rowIndex = $(this).data("row-index");
      const rowData = page.data_for_table_summary[rowIndex];

      if (rowData && rowData.ward && rowData.zone) {
        filter_group.hide();
        $(page.body).find(".form-section-heading").hide();
        _button_group.hide();
        page["ward_no"].set_value(rowData.ward);

        page.current_page_detail = 1;

        setTimeout(() => {
          const filters = _gather_filters(page);
          water_ward_wise_collection(filters, page);
        }, 100);
      }
    });
  }

  function water_ward_wise_collection(filters, page) {
    page.body.find(".transaction-table").remove();
    page.body.find(".result-container").remove();
    page.body.find(".pagination-container").remove();

    frappe.call({
      method:
        "water_tax.water_tax.page.demand_vs_collection.demand_vs_collection.get_ward_wise_transactions",
      args: {
        ...filters,
        page: page.current_page_detail,
        page_size: page.page_size_detail,
      },
      freeze: true,
      freeze_message: __("Searching..."),
      callback: function (r) {
        if (r.message) {
          page.total_results_detail = r.message.total_results;
          if (page.total_results_detail > 0) {
            new_table_for_all_record(r.message.results, page);
            create_pagination_controls(filters, page, false);
          } else {
            display_no_results_message(page);
          }
        } else {
          display_no_results_message(page);
        }
      },
    });
  }

  function new_table_for_all_record(data, page) {
    const table_container = $(
      `<div class="transaction-table" style="margin-bottom: 50px;"></div>`,
    ).appendTo(page.body);
    const headerWrapper = $(
      '<div class="transaction-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;"></div>',
    ).appendTo(table_container);
    $(
      `<h4 style="color:#164897; margin-bottom: 20px;" class="form-section-heading"><u>${__("Ward Wise Transactions Detail")}</u></h4>`,
    ).appendTo(headerWrapper);

    const tableDiv = $('<div class="datatable-container"></div>').appendTo(
      table_container,
    );

    const columns = [
      { id: "name", name: __("Transaction ID"), width: 200, editable: false },
      { id: "ward", name: __("Ward"), width: 200, editable: false },
      { id: "zone", name: __("zone"), width: 200, editable: false },
      {
        id: "total_payable",
        name: __("Total Payable"),
        width: 200,
        editable: false,
      },
      {
        id: "collection_type",
        name: __("Collection Type"),
        width: 200,
        editable: false,
      },
      {
        id: "billing_type",
        name: __("Billing Type"),
        width: 200,
        editable: false,
      },
      { id: "owner", name: __("Collected By"), width: 200, editable: false },
      { id: "creation", name: __("Creation"), width: 200, editable: false },
    ];

    page.data_for_table_detail = data;

    const dataTable = new frappe.DataTable(tableDiv[0], {
      columns: columns,
      data: data,
      layout: "fixed",
      height: 400,
    });

    const filters = _gather_filters(page);

    const downloadButtonsWrapperDetail =
      $("<div></div>").appendTo(headerWrapper);
    const downloadExcelButtonDetail = $(
      `<button class="btn btn-sm btn-primary" style="margin-right: 10px;"><i class="fa fa-file-excel-o" aria-hidden="true"></i> ${__("Excel")}</button>`,
    ).appendTo(downloadButtonsWrapperDetail);
    const downloadPdfButtonDetail = $(
      `<button class="btn btn-sm btn-primary"><i class="fa fa-file-pdf-o" aria-hidden="true"></i> ${__("PDF")}</button>`,
    ).appendTo(downloadButtonsWrapperDetail);

    downloadExcelButtonDetail.on("click", function () {
      downloadFiles("excel", { ...filters, detail: true });
    });

    downloadPdfButtonDetail.on("click", function () {
      downloadFiles("pdf", { ...filters, detail: true });
    });
  }

  function downloadFiles(format, filters) {
    const api_url = filters.detail
      ? "/api/method/water_tax.water_tax.page.demand_vs_collection.demand_vs_collection.get_ward_wise_transactions"
      : "/api/method/water_tax.water_tax.page.demand_vs_collection.demand_vs_collection.search_report";

    const data = { ...filters };

    if (format === "excel") {
      data.for_excel = true;
    } else if (format === "pdf") {
      data.for_pdf = true;
    }

    const queryString = new URLSearchParams(data).toString();
    window.open(api_url + "?" + queryString, "_blank");
  }

  function create_pagination_controls(filters, page, is_summary) {
    const total_results = is_summary
      ? page.total_results_summary
      : page.total_results_detail;
    const current_page = is_summary
      ? page.current_page_summary
      : page.current_page_detail;
    const page_size = is_summary
      ? page.page_size_summary
      : page.page_size_detail;
    const total_pages = Math.ceil(total_results / page_size);

    if (total_pages === 0) return;

    const pagination_container = $(
      '<div class="pagination-container text-center" style="margin-top: 20px;"></div>',
    ).appendTo(page.body);

    $('<button id="prev_btn" class="btn btn-secondary">Previous</button>')
      .appendTo(pagination_container)
      .prop("disabled", current_page === 1)
      .on("click", function () {
        if (is_summary) {
          if (page.current_page_summary > 1) {
            page.current_page_summary--;
            ward_wise_collections(filters, page);
          }
        } else {
          if (page.current_page_detail > 1) {
            page.current_page_detail--;
            water_ward_wise_collection(filters, page);
          }
        }
      });

    $('<span class="mx-2">')
      .text(`Page ${current_page} of ${total_pages}`)
      .appendTo(pagination_container);

    $('<button id="next_btn" class="btn btn-secondary">Next</button>')
      .appendTo(pagination_container)
      .prop("disabled", current_page === total_pages)
      .on("click", function () {
        if (is_summary) {
          if (page.current_page_summary < total_pages) {
            page.current_page_summary++;
            ward_wise_collections(filters, page);
          }
        } else {
          if (page.current_page_detail < total_pages) {
            page.current_page_detail++;
            water_ward_wise_collection(filters, page);
          }
        }
      });
  }

  function display_no_results_message(page) {
    const result_container = $('<div class="result-container"></div>').appendTo(
      page.body,
    );
    result_container.append(
      `<p class="text-center">${__("No results found for the given filters.")}</p>`,
    );
  }
};
