
let selectedApplication = null;
let selectedReceiptType = null;
frappe.pages["water-duplicate-rece"].on_page_show = function (wrapper) {
    $(wrapper).empty();
    var page = frappe.ui.make_app_page({
        parent: wrapper,
        title: "Duplicate Receipt",
        single_column: true,
    });
    page.start = 0;
    page.clear_actions();
    page.clear_menu();
    page.clear_custom_actions();

    $(page.body).addClass("page-layout-main-section");

    $('<h4 class="form-section-heading">Search Criteria</h4>').appendTo(page.body);
    
    const ulb = [{
        fieldname: "ulb",
        label: "ULB Code",
        fieldtype: "Link",
        options: "ULB",
        reqd: true,
        placeholder: "ULB(auto fill per user authorization)"
    }];
    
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
                'fieldname': ['for_value']
            },
            callback: function (r) {
                if (!r.exc) {
                    page["ulb"].set_value(r.message.for_value);
                }
            }
        });
    }

    const search_filters = [
        {fieldname: "receipt_type", label: "Receipt Type", fieldtype: "Select", options: ['','New Connection', 'Cashdesk', 'Reconnection', 'Disconnection'], reqd: true,placeholder:"Select"},
        {fieldname: "year", label: "Year", fieldtype: "Link", options: "Fiscal Year", reqd: true,placeholder:"Select"},
        {
            fieldname: "month",
            label: "Month",
            fieldtype: "Select",
            reqd: true,
            options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],placeholder:"Select"
        },
        {fieldname: "name", label: "Water Connection ID", fieldtype: "Data",placeholder:"Enter"},
        {fieldname: "mobile_number", label: "Mobile No", fieldtype: "Data",placeholder:"Enter"},
        {fieldname: "receipt_number", label: "Receipt No", fieldtype: "Data",placeholder:"Enter"},
        {fieldname: "water_connection_reference", label: "Application Number", fieldtype: "Data",placeholder:"Enter"},
    ];

    const filter_group = $('<div class="row"></div>').appendTo(page.body);
    search_filters.forEach((filter) => {
        const field_wrapper = $('<div class="col-md-3"></div>').appendTo(filter_group);
        const field = frappe.ui.form.make_control({
            df: filter,
            parent: field_wrapper,
            render_input: true,
        });
        field.refresh();
        page[filter.fieldname] = field;
        field.$input.on("change", function () {
            selectedApplication = null;
            selectedReceiptType = null;
            page.body.find(".result-container").remove();  
            page.body.find(".download_receipt_button").remove();  
            page.body.find(".download-button-receipt").remove();  // Ensure download button is removed


            
        });
    });

    const button_group = $(
        `<div class="form-group row mt-5">
            <div class="col-sm-12 text-right">
                <button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">Clear</button>
                <button class="btn btn-primary search-btn btn-md px-5" id="search_btn">Search</button>
            </div>
        </div>`
    ).appendTo(page.body);

    $(".search-btn").on("click", function () {
        const filters = {};
        filters["ulb"] = page["ulb"].get_value();
        search_filters.forEach((filter) => {
            filters[filter.fieldname] = page[filter.fieldname].get_value();
        });
        search_receiptapplications(filters, page);
    });

    $(".clear-btn").on("click", function () {
        page.body.find(".result-container").remove();
        page.body.find(".download-button-receipt").remove();  

        search_filters.forEach((filter) => {
            page[filter.fieldname].set_value("");
        });
    });
};

  
  function search_receiptapplications(filters, page) {
    page.body.find(".result-container").remove();
    page.body.find(".download_receipt_button").remove();

    frappe.call({
      method:
	   "water_tax.water_tax.page.water_duplicate_rece.water_duplicate_rece.search_applications",
args: filters,
      callback: function (r) {
        if (r.message) {
          display_receiptresults(r.message, page);
        } else {
          display_no_receipt_message(page);
        }
      },
    });
  }
  
  function display_receiptresults(results, page) {
    const result_container = $('<div class="result-container"></div>').appendTo(
      page.body
    );
    if (results.length === 0) {
        display_no_receipt_message(page);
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
                  <th></th
                <th></th>
                <th>Receipt Type</th>
                  <th>Consumer ID</th>
                   <th>Receipt No.</th>
                   <th>Consumer Name</th>
                   <th>Address</th>
                   <th>Ward</th>
                   <th>Zone</th>
                   <th>Colony</th>
                     
                  </tr>
              </thead>
              <tbody></tbody>
          </table>
      `).appendTo(result_container);
   
    results.forEach((result) => {
      const row = $(`
              <tr>
                <td>
                    <input type="radio" name="receipt_selection" class="receipt-radio" data-index="">
                </td>
                  <td>${result.receipt_type || ""}</td>
                  <td>${result.consumer_id || ""}</td>
                  <td>${result.receipt_number || ""}</td>
                  <td>${result.applicant_name_english || ""}</td>
                  <td>${result.address|| ""}</td>
                  <td>${result.ward|| ""}</td>
                  <td>${result.zone || ""}</td>
                  <td>${result.colony || ""}</td>
              
              </tr>
          `).appendTo(table.find("tbody"));
        row.find(".receipt-radio").on("change", function () {
            selectedApplication = result.receipt_number;
            selectedReceiptType = result.receipt_type;
        });
     
    });
    const download_receipt_button = $(`
        <style>
            .download-button-receipt {
                position: fixed;
                bottom: 20px;
                right: 30px;
                z-index: 999;
            }
        </style>
        <div class="download-button-receipt">
            <div class="form-group row">
                <div class="col-sm-12 text-right">
                    <button class="btn btn-primary" id="download_receiptid">Download Duplicate Receipt</button>
                </div>
            </div>
        </div>
    `).appendTo(page.body);

    $(document).off("click", "#download_receiptid").on("click", "#download_receiptid", function () {
        if (selectedApplication) {
            downloadreceiptPDF(selectedApplication, selectedReceiptType);
        } else {
            if (!$(".msg-dialog").length) {  // Prevent duplicate messages
                frappe.msgprint({
                    title: __('Reminder'),
                    message: __('Please select a Receipt for download.'),
                    indicator: 'orange'
                });
            }
        }
    });
    
    function downloadreceiptPDF(applicationIds, receiptTypee) {  
            let url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.page.water_duplicate_rece.water_duplicate_rece.duplicate_receipt_pdf");
            fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Frappe-CSRF-Token': frappe.csrf_token
                },
                body: JSON.stringify({
                    document_ids: applicationIds,
                    receipt_type:receiptTypee,
                    office_copy: true,
                })
            })
            .then(response => response.blob())  
            .then(blob => {
                let filename = `${receiptTypee}-Payment-Receipt.pdf`;
                let file_name = `${filename}.pdf`;  
                
                let link = document.createElement('a');
                link.href = window.URL.createObjectURL(blob);
                link.download = file_name;  
                link.click();  
            })
            .catch(error => {
                console.error("Error generating PDF:", error);  
            });
    }
  }
  
  function display_no_receipt_message(page) {
    page.body.find(".result-container").remove();
    page.body.find(".download-button-receipt").remove();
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