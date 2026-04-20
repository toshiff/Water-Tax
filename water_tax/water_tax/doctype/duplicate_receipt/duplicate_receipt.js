// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Duplicate Receipt", {
  onload: function (frm) {
    frm.get_field("consumer_details").grid.cannot_add_rows = true;
    frm.disable_save();
    render_html_fields(frm);
  },
});

function render_html_fields(frm) {
  var button_html = `
        <div class="text-right">
            <button type="button" class="btn btn-danger btn-lg mr-3 clear-btn">Clear</button>
            <button type="button" class="btn btn-primary btn-lg search-btn">Search</button>
        </div>`;
  var download_button_html = `
        <div class="text-right">
            <button type="button" class="btn btn-primary btn-lg download-btn">Download Duplicate Receipt</button>
        </div>`;

  frm.fields_dict.buttons_html.$wrapper.html(button_html);
  frm.fields_dict.download_button.$wrapper.html(download_button_html);

  // Attach event listeners to the buttons
  frm.fields_dict.buttons_html.$wrapper
    .find(".clear-btn")
    .on("click", function () {
      clear_search_fields(frm);
    });
  frm.fields_dict.buttons_html.$wrapper
    .find(".search-btn")
    .on("click", function () {
      get_consumer_details(frm);
    });
  frm.fields_dict.download_button.$wrapper
    .find(".download-btn")
    .on("click", function () {
      download_receipt(frm);
    });
}

function get_consumer_details(frm) {
  frappe
    .call({
      method:
        "water_tax.water_tax.doctype.duplicate_receipt.duplicate_receipt.search_receipts",
      args: {
        receipt_type: frm.doc.receipt_type,
        filters: {
          ulb: frm.doc.ulb,
          name: frm.doc.water_connection_id,
          application_number: frm.doc.application_number,
          mobile_number: frm.doc.mobile_no,
          //   receipt_no: frm.doc.receipt_no,
          year: frm.doc.year,
          month: frm.doc.month,
        },
      },
    })
    .then((resp) => {
      if (resp.message !== false) {
        let customer_doc = resp.message;
        frm.doc.consumer_details = [];
        refresh_field("consumer_details");
        customer_doc.forEach((row) => {
          frm.add_child("consumer_details", {
            application_no: frm.doc.application_number,
            receipt_no: row.name,
            name1: row.name,
            address:
              row.house_no_english +
              row.locality_english +
              row.colony +
              row.city +
              row.postal_code,
            zone: row.zone,
            ward: row.ward,
            colony: row.colony,
            mobile_no: row.mobile_number,
          });
        });
        refresh_field("consumer_details");
      }
    });
}

function clear_search_fields(frm) {
  frm.set_value("receipt_type", "");
  frm.set_value("ulb", "");
  frm.set_value("receipt_no", "");
  frm.set_value("water_connection_id", "");
  frm.set_value("year", "");
  frm.set_value("application_number", "");
  frm.set_value("month", "");
  frm.set_value("mobile_no", "");
  refresh_field([
    "receipt_type",
    "ulb",
    "receipt_no",
    "water_connection_id",
    "year",
    "application_number",
    "month",
    "mobile_no",
    "consumer_details",
  ]);
}

function download_receipt(frm) {
  let selected_row =
    frm.fields_dict["consumer_details"].grid.get_selected_children();
  if (selected_row.length === 0) {
    frappe.msgprint(
      __("Please select Consumer Detail to Download the Receipt.")
    );
    return;
  }
  let row = selected_row[0];
  let doctype = frm.doc.receipt_type;
  let name = row.receipt_no;

  if (!name) {
    frappe.msgprint(__("Receipt No. is not exists"));
    return;
  }

  let url = frappe.urllib.get_full_url(
    `/app/print/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`
  );

  // Redirect to the print page
  window.open(url, "_blank");
}
