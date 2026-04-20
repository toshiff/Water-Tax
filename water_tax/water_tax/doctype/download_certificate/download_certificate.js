// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Download Certificate", {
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
            <button type="button" class="btn btn-primary btn-lg download-btn">Download Duplicate Certificate</button>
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
      download_certificate(frm);
    });
}

function get_consumer_details(frm) {
  if (!frm.doc.certificate_type) {
    frappe.msgprint(__("Please select a Certificate Type before searching."));
    return;
  }
  frappe
    .call({
      method:
        "water_tax.water_tax.doctype.download_certificate.download_certificate.search_certificates",
      args: {
        certificate_type: frm.doc.certificate_type,
        filters: {
          ulb: frm.doc.ulb,
          name: frm.doc.water_connection_id,
          mobile_number: frm.doc.mobile_number,
        },
      },
    })
    .then((resp) => {
      if (resp.message !== false) {
        let customer_doc = resp?.message;
        frm.doc.consumer_details = [];
        refresh_field(["consumer_details"]);
        customer_doc.forEach((row) => {
          frm.add_child("consumer_details", {
            application_number: row.application_number,
            address:
              row.house_no_english +
              row.locality_english +
              row.colony +
              row.city +
              row.postal_code,
            mobile_number: row.mobile_number,
            connection_size: row.connection_size,
            consumer_id: row.name,
            zone: row.zone,
            connection_type: row.connection_type,
            application_id: row.application_number,
            ward: row.ward,
            connection_usage_type: row.water_usage_type,
            name1: row.name,
            colony: row.colony,
            connection_usage_sub_type: row.water_usage_sub_type,
          });
        });
        refresh_field(["consumer_details"]);
      }
    });
}
function clear_search_fields(frm) {
  frm.set_value("ulb", "");
  frm.set_value("certificate_type", "");
  frm.set_value("water_connection_id", "");
  frm.set_value("mobile_number", "");
  refresh_field([
    "ulb",
    "certificate_type",
    "water_connection_id",
    "mobile_number",
  ]);
}

function download_certificate(frm) {
  let selected_row =
    frm.fields_dict["consumer_details"].grid.get_selected_children();
  if (selected_row.length === 0) {
    frappe.msgprint(
      __("Please select Consumer Detail to Download the Certificate.")
    );
    return;
  }
  let row = selected_row[0];
  let doctype = frm.doc.certificate_type;
  let name = row.consumer_id;

  if (!name) {
    frappe.msgprint(__("Consumer ID is not exists"));
    return;
  }

  let url = frappe.urllib.get_full_url(
    `/app/print/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`
  );

  // Redirect to the print page
  window.open(url, "_blank");
}
