// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Correction in Meter Reading", {
  onload: function (frm) {
    render_html_fields(frm);
  },
  refresh(frm) {
    if (frm.is_new()) {
      [
        "section_break_jeps",
        "customer_details_section",
        "meter_reading_details_section",
        "attach_document_section",
        "section_break_jqeu",
        "section_break_wsue",
      ].forEach((field) => frm.set_df_property(field, "hidden", 1));
    } else {
      [
        "search_criteria_section",
        "section_break_wgig",
        "section_break_jeps",
      ].forEach((section) => frm.set_df_property(section, "hidden", 1));
    }
  },
});
frappe.ui.form.on("Water Meter Consumers", {
  form_render: (frm, cdt, cdn) => {
    let item_doc = frappe.model.get_doc(cdt, cdn);
    set_input_values(item_doc, frm);
    fetch_meter_reading(frm, item_doc.consumer_id).then(() => {
      toggle_field_visibility(frm);
      $(document)
        .find('div[id="body"]')
        .children('div[id="freeze"]')
        .removeClass("in")
        .click();
    });
  },
});
function fetch_meter_reading(frm, meter_number) {
  return frm
    .call("get_meter_reading", {
      meter_number: meter_number,
    })
    .then((result) => {
      let meter_reading = result.message ? result.message.meter_reading : 0;
      frm.set_value("meter_reading", meter_reading);
      refresh_field("meter_reading");
    });
}

let set_input_values = (item_doc, frm) => {
  let fields_dict = {
    ulb_cust: "ulb",
    water_connection_id_cust: "consumer_id",
    old_id_cust: "",
    meter_number_cust: "consumer_id",
    consumer_name: "name1",
    address: "zone" + "ward" + "colony",
    zone_cust: "zone",
    ward_cust: "ward",
    colony_cust: "colony",
    connection_type_cust: "connection_type",
    connection_usage_type_cust: "usage_type",
    connection_usage_sub_type_cust: "usage_sub_type",
    connection_size_cust: "size",
  };

  for (const [key, value] of Object.entries(fields_dict)) {
    frm.set_value(key, item_doc[value]);
    refresh_field(key);
  }
};

function toggle_field_visibility(frm) {
  const fields_to_show = [
    "customer_details_section",
    "meter_reading_details_section",
    "section_break_jqeu",
    "section_break_wsue",
  ];
  fields_to_show.forEach((field) => {
    frm.set_df_property(field, "hidden", 0);
  });

  const fields_to_hide = [
    "search_criteria_section",
    "section_break_wgig",
    "section_break_jeps",
  ];
  fields_to_hide.forEach((field) => {
    frm.set_df_property(field, "hidden", 1);
  });
}

function render_html_fields(frm) {
  var searchclear_button = `
        <div class="form-group row">
            <div class="col-sm-12 text-right">
                <button class="btn clear-btn"
                    style="border: 2px solid red; 
                           background-color: transparent; 
                           color: red; 
                           font-weight: bold; 
                           border-radius: 4px; 
                           width: 120px; 
                           height: 35px;">
                Clear
            </button>
				<button class="btn search-btn" 
                    style="background-color: #003E99; 
                           color: white; 
                           font-weight: bold; 
                           border-radius: 4px; 
                           width: 120px; 
                           height: 35px; 
                           margin-left: 10px;">
                Search
            </button>
            </div>
        </div>`;

  var reverse_button_html = `
        <div class="form-group row">
            <div class="col-sm-12 text-right">
				<button class="btn reverse-btn"
                    style="background-color: #003E99; 
                           color: white; 
                           font-weight: bold; 
                           border-radius: 4px; 
                           width: 120px; 
                           height: 35px; 
                           margin-left: 10px;">
                Reverse
            </button>
            </div>
        </div>`;

  frm.fields_dict.searchclear_button.$wrapper.html(searchclear_button);
  frm.fields_dict.reverse_button.$wrapper.html(reverse_button_html);
  // Attach event listeners to the buttons
  frm.fields_dict.searchclear_button.$wrapper
    .find(".clear-btn")
    .on("click", function () {
      clear_search_fields(frm);
    });
  frm.fields_dict.searchclear_button.$wrapper
    .find(".search-btn")
    .on("click", function () {
      get_details(frm);
    });
  frm.fields_dict.reverse_button.$wrapper
    .find(".reverse-btn")
    .on("click", function () {
      reverse(frm);
    });
}

function clear_search_fields(frm) {
  frm.set_value("ulb", "");
  frm.set_value("meter_number", "");
  frm.set_value("water_connection_id", "");
  frm.set_value("old_water_id", "");
  frm.set_value("year", "");
  frm.set_value("month", "");
  frm.set_value("section_break_jeps", "hidden", 1);
  refresh_field([
    "ulb",
    "meter_number",
    "water_connection_id",
    "old_water_id",
    "year",
    "month",
    "section_break_jeps",
  ]);
}
function get_details(frm) {
  frm
    .call("get_connections", {
      ulb: frm.doc.ulb,
      name: frm.doc.water_connection_id,
    })
    .then((result) => {
      if (result.message.length > 0) {
        frm.set_df_property("section_break_jeps", "hidden", 0);
        frm.doc.consumers = [];
        refresh_field("consumers");
        result.message.map((doc) => {
          frm.add_child("consumers", {
            consumer_id: doc.name,
            old_id: "",
            name1:
              doc.details_of_applicant.lenth > 0
                ? doc.details_of_applicant[0].applicant_name_english
                : "",
            ward: doc.ward,
            zone: doc.zone,
            colony: doc.colony,
            mobile_no:
              doc.details_of_applicant.lenth > 0
                ? doc.details_of_applicant[0].mobile_number
                : "",
            meter_number: doc.name,
            connection_type: doc.connection_type,
            usage_type: doc.water_usage_type,
            usage_sub_type: doc.water_usage_sub_type,
            size: doc.connection_size,
            ulb: doc.ulb,
          });
        });
        refresh_field("consumers");
      } else {
        frappe.msgprint("No connections found for the given search criteria.");
      }
    });
}
function reverse(frm) {
  frappe.msgprint(__("Your Document Reverse Succesfully"));
}
