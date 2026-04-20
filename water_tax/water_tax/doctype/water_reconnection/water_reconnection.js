// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Reconnection", {
  onload: function (frm) {
    render_html_fields(frm);
    frm.get_field("applicant_details").grid.cannot_add_rows = true;
    var df = frappe.meta.get_docfield("Water Applicant Details", "water_id", cur_frm.doc.name);
    df.hidden = 0
    if (frm.is_new()) {
      if (frm.doc.water_connection) {
        get_water_connection_details(frm)

      }
    }
  
  },
  onload_post_render: function (frm) {
    open_application_details_model(frm);
  },
  refresh(frm) {
    frm.disable_save();
    frm.page.actions.remove();
    if (frm.is_new()) {
      frm.page.set_title("Apply for Reconnection")
      if (frm.doc.water_connection) {
        get_water_connection_details(frm)

      }
    }
    if (!frm.doc.__islocal) {
      frm.set_df_property("preview_button", "hidden", 1);
    }

    //Diffrent field filter
    set_property_type_filter(frm);
    set_usage_type_filter(frm);
    set_usage_sub_type_filter(frm);
    set_billing_type_filter(frm);
    set_connection_size_filter(frm);
  },
  same_as_connection_address: (frm) => {
    if (frm.doc.same_as_connection_address) {
      const field_maps = {
        house_no_corres: "house_no",
        building_name_corres: "building_name",
        zone_corres: "zone",
        ward_corres: "ward",
        colony_corres: "colony",
        city_corres: "city",
        postal_code_corres: "postal_code",
      };

      for (const [key, value] of Object.entries(field_maps)) {
        if (frm.doc[value]) {
          frm.set_value(key, frm.doc[value]);
        } else {
          frm.set_value(key, ""); 
        }
        frm.set_df_property(key, "read_only", 1);
        refresh_field(key); 
      }
    } else {
      [
        "house_no_corres",
        "building_name_corres",
        "zone_corres",
        "ward_corres",
        "colony_corres",
        "city_corres",
        "postal_code_corres",
      ].forEach((field) => {
        frm.set_value(field, "");
        frm.set_df_property(field, "read_only", 0); 
        refresh_field(field);
      });
    }
  },

  property_type: async (frm) => {
    let rate = await get_tax_related_data();
    frm.set_value("rate", rate);
    refresh_field("rate");
  },
  connetion_type: async (frm) => {
    let rate = await get_tax_related_data();
    frm.set_value("rate", rate);
    refresh_field("rate");
  },
  usage_type: async (frm) => {
    let rate = await get_tax_related_data();
    frm.set_value("rate", rate);
    refresh_field("rate");
  },
  billing_type: async (frm) => {
    let rate = await get_tax_related_data();
    frm.set_value("rate", rate);
    refresh_field("rate");
  },
  connection_size: async (frm) => {
    let rate = await get_tax_related_data();
    frm.set_value("rate", rate);
    refresh_field("rate");
  },
  usage_sub_type: async (frm) => {
    let rate = await get_tax_related_data();
    frm.set_value("rate", rate);
    refresh_field("rate");
  },

  before_workflow_action: async function (frm) {
    // Prevent immediate workflow action
    frappe.validated = false;

    try {
      await show_approval_modal(frm);
      // Proceed with the workflow action after the modal activity is completed
      frappe.validated = true;
    } catch (error) {
      console.error("Error during modal activity:", error);
      frappe.msgprint(__("Failed to save attachments and remarks."));
    }
  }
});

async function get_tax_related_data() {
  if (
    !(
      cur_frm.doc.ulb &&
      cur_frm.doc.connetion_type &&
      cur_frm.doc.usage_sub_type &&
      cur_frm.doc.connection_size &&
      cur_frm.doc.billing_type &&
      cur_frm.doc.usage_type
    )
  )
    return;
  let resp = await frappe.call({
    method: "water_tax.api.tax_calculation.get_charges_data",
    args: {
      ulb: cur_frm.doc.ulb,
      connection_type: cur_frm.doc.connetion_type,
      water_usage_type: cur_frm.doc.usage_type,
      water_usage_sub_type: cur_frm.doc.usage_sub_type,
      connection_size: cur_frm.doc.connection_size,
      posting_date:
        cur_dialog?.get_value("posting_date") || frappe.datetime.get_today(),
      billing_type: cur_frm.doc.billing_type,
      units: 10,
      for_fees: true
    },
  });
  return resp?.message;
}

//set diffrent filters on field
function set_property_type_filter(frm) {
  frm.set_query("property_type", (doc) => {
    return {
      query: "water_tax.query.filter_query.get_property_type",
      filters: {
        ulb: frm.doc.ulb,
      },
    };
  });
}

function set_usage_type_filter(frm) {
  frm.set_query("usage_type", (doc) => {
    return {
      query: "water_tax.query.get_usage_type",
      filters: {
        ulb: frm.doc.ulb,
        connection_type: frm.doc.connetion_type,
        property_type: frm.doc.property_type,
      },
    };
  });
}

function set_usage_sub_type_filter(frm) {
  frm.set_query("usage_sub_type", (doc) => {
    return {
      query: "water_tax.query.get_usage_sub_type",
      filters: {
        ulb: frm.doc.ulb,
        connection_type: frm.doc.connetion_type,
        water_usage_type: frm.doc.usage_type,
      },
    };
  });
}

function set_billing_type_filter(frm) {
  frm.set_query("billing_type", (doc) => {
    return {
      query: "water_tax.query.get_billing_type",
      filters: {
        ulb: frm.doc.ulb,
        connection_type: frm.doc.connetion_type,
        usage_sub_type: frm.doc.usage_sub_type,
        water_usage_type: frm.doc.usage_type,
      },
    };
  });
}

function set_connection_size_filter(frm) {
  frm.set_query("connection_size", (doc) => {
    return {
      query: "water_tax.query.get_connection_size",
      filters: {
        ulb: frm.doc.ulb,
        connection_type: frm.doc.connetion_type,
        usage_sub_type: frm.doc.usage_sub_type,
        billing_type: frm.doc.billing_type,
        water_usage_type: frm.doc.usage_type,
      },
    };
  });
}


function get_water_connection_details(frm) {
  frappe
    .call({
      method: "water_tax.api.water_connection.get_connections",
      args: {
        water_connection: frm.doc.water_connection,
      },
    })

    .then((resp) => {
      frm.doc.applicant_details = [];
      if (resp.message) {
        resp?.message?.map((row) => {
          row?.details_of_applicant?.map((item) => {
            frm.add_child("applicant_details", {
              applicant_name_english: item.applicant_name_english,
              applicant_name_hindi: item.applicant_name_hindi,
              father_husband_name_english:
                item.father_husband_name_english,
              father_husband_name_hindi: item.father_husband_name_hindi,
              mobile_number: item.mobile_number,
              email_id: item.email_id,
              samagra_id: water_tax.mask_data(item.samagra_id),
              aadhar_number: water_tax.mask_data(item.aadhar_number),
              water_id:frm.doc.water_connection
            });

            if (
              item.applicant_name_english &&
              item.applicant_name_hindi &&
              item.father_husband_name_english &&
              item.father_husband_name_hindi &&
              item.mobile_number &&
              item.email_id &&
              item.samagra_id &&
              item.aadhar_number &&
              item.water_id
            ) {
              frm.set_df_property("applicant_details", "read_only", 1);
            } else {
              if (item.applicant_name_english) {
                cur_frm.fields_dict.applicant_details.grid.update_docfield_property(
                  "applicant_name_english",
                  "read_only",
                  1
                );
              }
              if (item.applicant_name_hindi) {
                cur_frm.fields_dict.applicant_details.grid.update_docfield_property(
                  "applicant_name_hindi",
                  "read_only",
                  1
                );
              }
              if (item.father_husband_name_english) {
                cur_frm.fields_dict.applicant_details.grid.update_docfield_property(
                  "father_husband_name_english",
                  "read_only",
                  1
                );
              }
              if (item.father_husband_name_hindi) {
                cur_frm.fields_dict.applicant_details.grid.update_docfield_property(
                  "father_husband_name_hindi",
                  "read_only",
                  1
                );
              }
              if (!!(item.mobile_number && item.mobile_number.trim())) {
                cur_frm.fields_dict.applicant_details.grid.update_docfield_property(
                  "mobile_number",
                  "read_only",
                  1
                );
              }
              if (!!(item.email_id && item.email_id.trim())) {
                cur_frm.fields_dict.applicant_details.grid.update_docfield_property(
                  "email_id",
                  "read_only",
                  1
                );
              }
              if (!!(item.samagra_id && item.samagra_id.trim())) {
                cur_frm.fields_dict.applicant_details.grid.update_docfield_property(
                  "samagra_id",
                  "read_only",
                  1
                );
              }
              if (!!(item.aadhar_number && item.aadhar_number.trim())) {
                cur_frm.fields_dict.applicant_details.grid.update_docfield_property(
                  "aadhar_number",
                  "read_only",
                  1
                );
              }
              
            }
          });
          refresh_field("applicant_details");
          //address details
          frm.set_value("ulb", row.ulb);
          frm.set_value("old_water_id", row.old_water_id);
          frm.set_value("house_no", row.house_no_english);
          frm.set_value("building_name", row.locality_english);
          frm.set_value("zone", row.zone);
          frm.set_value("ward", row.ward);
          frm.set_value("colony", row.colony);
          frm.set_value("city", row.city);
          frm.set_value("postal_code", row.postal_code);
          frm.set_value("property_type",row.property_type);
          // frm.set_value("reconenction_property_name",row.property_type);
          frm.set_value("connetion_type",row.connection_type);
          frm.set_value("usage_type",row.water_usage_type);
          frm.set_value("usage_sub_type",row.water_usage_sub_type);
          frm.set_value("billing_type",row.billing_type);
          frm.set_value("connection_size",row.connection_size);
          frm.set_value("rate",row.rate);

          frm.set_value("property",row.property);
          frm.set_value("rental",row.rental);
          frm.set_value("reason",row.reason);
          
          if (row.property) {
            frm.set_value("processed_by", "Property ID");
            frm.refresh_field("processed_by");
          } else if (row.rental) {
            frm.set_value("processed_by", "Rental ID");
            frm.refresh_field("processed_by");
          } else {
            frm.set_value("processed_by", "Without Property ID/Rental ID");
            frm.refresh_field("processed_by");
          }

          if (row.house_no_english)
            frm.set_df_property("house_no", "read_only", 1);
          if (row.house_no_english)
            frm.set_df_property("building_name", "read_only", 1);
          if (row.zone) frm.set_df_property("zone", "read_only", 1);
          if (row.ward) frm.set_df_property("ward", "read_only", 1);
          if (row.colony) frm.set_df_property("colony", "hidden", 1);
          if (row.city) frm.set_df_property("city", "read_only", 1);
          if (row.postal_code)
            frm.set_df_property("postal_code", "read_only", 1);
          if (row.ulb)
            frm.set_df_property("ulb", "read_only", 1);
          refresh_field([
            "house_no",
            "building_name",
            "zone",
            "ward",
            "colony",
            "city",
            "postal_code",
            "ulb",
            "property_type",
            "connetion_type",
            "usage_type",
            "usage_sub_type",
            "billing_type",
            "connection_size",
            "rate",
            "rental",
            "property",
            "reason"





          ]);
        });
      }
    });
}


//render preview popup
function render_html_fields(frm) {
  //preview button
  var preview_button_html = `
  <div style="text-align: center;">
    <button type="button" class="btn btn-primary preview-btn" style="
      width: 120px;
      height: 34.64px;
      border-radius: 4px;
    ">Preview</button>
  </div>`;
  frm.fields_dict.preview_button.$wrapper.html(preview_button_html);
  frm.fields_dict.preview_button.$wrapper
    .find(".preview-btn")
    .on("click", function () {
      // Check if terms are accepted
      if (!document.getElementById("terms-checkbox").checked) {
        frappe.msgprint({
          title: __('Missing Fields'),
          indicator: "red",
          message: __("Please Agree Terms and Conditions"),
        });
        return;
      }
      else {
        render_preview_popup(frm);
      }
    });


  //terms and codition
  var htmlTermElement = frm.get_field("html_term");
  if (htmlTermElement) {
    var isNewForm = frm.is_new();
    htmlTermElement.html(`
        <p>
            <input type="checkbox" id="terms-checkbox" style="margin-right: 10px;" ${isNewForm ? '' : 'checked'}>
            I agree to the <a href="javascript:void(0);" onclick="window.showDialog()" style="color: blue; text-decoration: underline;">Terms and conditions</a> of eNagarpalika.
          </p>
      `);
    document.getElementById("terms-checkbox").addEventListener("change", function (event) {
      // Validate mandatory fields before allowing checkbox to be checked
      let meta = frappe.get_meta(frm.doc.doctype);
      let missingFields = [];
      var allFieldsValid = true;

      meta.fields.forEach((value) => {
        if (!["Section Break", "Column Break"].includes(value.fieldtype)) {
          // Check if the field is required, visible, and empty
          if (value.reqd && value.hidden == 0 && !frm.doc[value.fieldname]) {
            allFieldsValid = false;
            missingFields.push(value.label);
          }

          // Validate child tables
          if ((value.fieldtype == "Table" || value.fieldtype == "Table MultiSelect") && value.reqd && value.hidden == 0) {
            let child_table_data = frm.doc[value.fieldname] || [];
            if (child_table_data.length === 0) {
              allFieldsValid = false;
              missingFields.push(value.label);
            } else {
              // Loop through child table rows and validate required fields
              child_table_data.forEach((row, idx) => {
                frappe.meta.get_docfields(value.options).forEach(df => {
                  if (df.reqd && !row[df.fieldname]) {
                    allFieldsValid = false;
                    missingFields.push(`${value.label} (Row ${idx + 1}): ${df.label}`);
                  }
                });
              });
            }
          }
        }
      });

      // If all fields are valid, allow checkbox to be checked, otherwise show a message
      if (!allFieldsValid) {
        event.preventDefault();
        frappe.msgprint({
          title: __('Missing Fields'),
          message: __('Please fill in the following mandatory fields:') + '<br><br>' + missingFields.join('<br>'),
          indicator: 'red'
        });
        this.checked = false;
        frm.termsChecked = false;
      } else if((frm.doc.reason == "Religious Institution" && !frm.doc.religious_establishment_certificate)
        || (frm.doc.reason == "Government Quarter" && !frm.doc.possession_c)
        || (frm.doc.reason == "Slum area's property" && !frm.doc.slum_residence_proof && !frm.doc.slum_no)
      ) {
        frappe.msgprint({
          title: __('Missing Fields'),
          message: __('Please fill the following mandatory fields'),
          indicator: 'red'
        });
        this.checked = false;
        frm.termsChecked = false;
      } 
      else {
        frm.termsChecked = this.checked;
      }
    });
  }
}

let render_preview_popup = function (frm) {
  let d = new frappe.ui.Dialog({
    title: "Preview",
    fields: [
      {
        label: "Water Connection ID",
        fieldname: "water_connection_id",
        fieldtype: "HTML",
        options: render_water_connection_id(frm),
      },
      {
        label: "Applicant Details",
        fieldname: "owner_details",
        fieldtype: "HTML",
        options: render_owner_details(frm),
      },
      {
        label: "Connection Address",
        fieldname: "connection_address",
        fieldtype: "HTML",
        options: render_reconnection_address(frm),
      },
      {
        label: "Correspondence Address",
        fieldname: "correspondence_address",
        fieldtype: "HTML",
        options: render_correspondence_address(frm),
        hidden: frm.doc.same_as_connection_address==1,
      },
      {
        label: "Water Connection & Usage Details",
        fieldname: "water_connection_usage_details",
        fieldtype: "HTML",
        options: render_water_reconnection(frm),
      },
      {
        label: "Attachment",
        fieldname: "attachment",
        fieldtype: "HTML",
        options: render_attachment(frm),
      },
    ],
    size: "extra-large",
    primary_action_label: "Submit",
    primary_action(values) {
      frappe.confirm(
        'Are you sure you want to submit the application?',
        function () {
          frm.call({
            method: "save_water_reconnection",
            doc: frm.doc,
            callback: function (r) {
              if (r.message) {
                d.hide();
                let application_number = r.message;
                frappe.msgprint({
                  title: "Application Submitted",
                  indicator: "green",
                  message: `Your application has been successfully submitted. <br><br><strong>Application Number: ${application_number}</strong>`,
                  primary_action: {
                    label: __('OK'),
                    action: function () {
                      window.location.href = '/app/water-charges';
                    }
                  }
                });
              }
            }
          });
        },
        function () {
          return false
        }
      );
    },
  });

  d.$wrapper.find('.modal-footer').css({
    'display': 'flex',
    'justify-content': 'center',
    'align-items': 'center',
  });

  d.$wrapper.modal({
    backdrop: 'static',
    keyboard: false,
  });
  d.show();
};

let render_water_connection_id = (frm) => {
  return `
    <div class="frappe-control">
      <div class="form-section">
        <h5 class="form-section-heading">Water Connection ID: ${frm.doc.water_connection || ""}</h5>
      </div>
    </div>`;
};

let render_details_of_applicant = (frm) => {
  let html = "";
  // Loop through each applicant and build the table rows
  frm.doc.applicant_details.forEach((row) => {
    html += `<tr>`;

    // Render applicant name in English only if it exists
    if (row.applicant_name_english) {
      html += `<td>${row.applicant_name_english}</td>`;
    }

    // Render applicant name in Hindi only if the column is enabled and the value exists
    if (row.applicant_name_hindi) {
      html += `<td>${row.applicant_name_hindi}</td>`;
    }

    // Render father/husband name in English only if it exists
    if (row.father_husband_name_english) {
      html += `<td>${row.father_husband_name_english}</td>`;
    }

    // Render father/husband name in Hindi only if the column is enabled and the value exists
    if (row.father_husband_name_hindi) {
      html += `<td>${row.father_husband_name_hindi}</td>`;
    }

    // Render relation only if it exists
    if (row.relation) {
      html += `<td>${row.relation}</td>`;
    }

    // Render mobile number only if it exists
    if (row.mobile_number) {
      html += `<td>${row.mobile_number}</td>`;
    }

    // Render email ID only if it exists
    if (row.email_id) {
      html += `<td>${row.email_id}</td>`;
    }

    // Render samagra ID only if it exists
    if (row.samagra_id) {
      html += `<td>${row.samagra_id}</td>`;
    }

    // Render aadhar number only if it exists
    if (row.aadhar_number) {
      html += `<td>${row.aadhar_number}</td>`;
    }

    html += `</tr>`;
  });
  
  return html;
};

let render_owner_details = (frm) => {
  return `<div class="frappe-control">
    <div class="form-section">
      <h5 class="form-section-heading">${frm.doc.property ? "Submitted Using: Property ID" : ""}</h5>
      <h5 class="form-section-heading"> ${frm.doc.rental ? "Submitted Using: Rental ID" : ""}</h5>
     <h5 class="form-section-heading">
      ${!frm.doc.property && !frm.doc.rental ? "Submitted Using: Without Property ID/Rental ID" : ""} 
      <br>
      ${frm.doc.reason ? `Reason: ${frm.doc.reason}` : ""}
      </h5>
      <h5 class="form-section-heading" style="text-decoration: underline;">Applicant Details</h5>
      <table class="table table-bordered">
        <thead>
          ${frm.doc.applicant_details.some(row => row.applicant_name_english) ? 
            `<th>Name</th>` : ``}
          ${frm.doc.applicant_details.some(row => row.applicant_name_hindi)? '<th>आवेदक का नाम</th>' : ''}
          ${frm.doc.applicant_details.some(row => row.father_husband_name_english) ? 
                      `<th>Father/Husband Name</th>` : ``}
          ${frm.doc.applicant_details.some(row => row.father_husband_name_hindi) ? '<th> पिता/पति का नाम </th>' : ''}
          ${frm.doc.applicant_details.some(row => row.relation) ? 
            `<th>Relation</th>` : ``}
          ${frm.doc.applicant_details.some(row => row.mobile_number) ? 
              `<th>Mobile No</th>` : ``}
          ${frm.doc.applicant_details.some(row => row.email_id) ? 
              `<th>Email ID</th>` : ``}
          ${frm.doc.applicant_details.some(row => row.samagra_id) ? 
              `<th>Samagra ID</th>` : ``}
          ${frm.doc.applicant_details.some(row => row.aadhar_number) ? 
            `<th>Aadhar No</th>` : ``}
        </thead>
        <tbody>
          ${render_details_of_applicant(frm)}
        </tbody>
      </table>
    </div>
  </div>`;
};

let render_reconnection_address = (frm) => {
  return `
    <div class="frappe-control">
    <div class="form-section">
      <h5 class="form-section-heading" style="text-decoration: underline;">Connection Address</h5>
    
    <div class="row">
    
     <div class="col-md-12" style="padding: 2px;">
     <textarea style="background-color: #f3f3f3;" class="form-control" readonly rows="4" cols="50">
${connection_address(frm) || "N/A"}
</textarea>
      </div>
     </div>

    </div>
    </div>
    `;
};

let render_correspondence_address = (frm) => {
  return `
     <div class="frappe-control">
    <div class="form-section">
      <h5 class="form-section-heading" style="text-decoration: underline;">Correspondence Address</h5>
    <div class="row">
    
      <div class="col-md-12" style="padding: 2px;">
      <textarea style="background-color: #f3f3f3;" class="form-control" readonly rows="4" cols="50">
${correspondence_address(frm) || "N/A"}
</textarea>
      </div>
      </div>

    </div>
    </div>
    `;
};


let render_water_reconnection = (frm) => {
  let html = `
    <div class="frappe-control">
    <div class="form-section">
      <h5 class="form-section-heading" style="text-decoration: underline;">Water Connection & Usage Details</h5>
  `;

  if (frm.doc.property || frm.doc.rental) {
    html += `
      <div class="row mb-3">
        <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
          <label> <span style="color:black;">Property Type :  </span>${frm.doc.reconenction_property_name || 'Not Available'}</label>
        </div>
      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Connection Type : </span>${frm.doc.connetion_type || 'Not Available'}</label>
      </div>

      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Water Usage Type : </span>${frm.doc.usage_type || 'Not Available'}</label>
      </div>

      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Sub Type : </span>${frm.doc.usage_sub_type || 'Not Available'}</label>
      </div>
    </div>

    <div class="row mb-3">
      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Billing Type : </span>${frm.doc.billing_type || 'Not Available'}</label>
      </div>

      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Connection Size : </span>${frm.doc.connection_size || 'Not Available'}</label>
      </div>

      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Monthly Rate : </span>${frm.doc.rate || 'Not Available'}</label>
      </div>
    </div>
  </div>
    `;
  }else{
  html += `
    <div class="row mb-3">
       <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Connection Type : </span>${frm.doc.connetion_type || 'Not Available'}</label>
      </div>

      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Water Usage Type : </span>${frm.doc.usage_type || 'Not Available'}</label>
      </div>

      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Sub Type : </span>${frm.doc.usage_sub_type || 'Not Available'}</label>
      </div>

       <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Billing Type : </span>${frm.doc.billing_type || 'Not Available'}</label>
      </div>
      </div>
      <div class="row mb-3">
       <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Connection Size : </span>${frm.doc.connection_size || 'Not Available'}</label>
      </div>

      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Monthly Rate : </span>${frm.doc.rate || 'Not Available'}</label>
      </div>
    </div>
  </div>
  `;
  }

  return html;
};

let render_attachment = (frm) => {
  return `<div class="frappe-control">
    <div class="form-section">
      <h5 class="form-section-heading" style="text-decoration: underline;">Attachment</h5>
      <div class="row">
        ${frm.doc.electricity_bill ? render_attachment_fields(frm, "electricity_bill", "Electricity Bill"): ""}
        ${frm.doc.electricity_bill_no ? render_attachment_fields(frm, "electricity_bill_no", "Electricity Bill No."): ""}
        ${frm.doc.slum_residence_proof ? render_attachment_fields(frm, "slum_residence_proof", "Slum Residence Proof"): ""}
        ${frm.doc.slum_no ? render_attachment_fields(frm, "slum_no", "Slum No."): ""}
        ${frm.doc.religious_establishment_certificate ? render_attachment_fields(frm, "religious_establishment_certificate", "Religious Establishment Certificate"): ""}
        ${frm.doc.possession_c ? render_attachment_fields(frm, "possession_c", "Possession Certificate (Adhipatya)"): ""}

      </div>
    </div>
  </div>`;
};

let render_attachment_fields = (frm, field_name, label) => {
  return `<div class="col-md-3 mb-3">
    <label class="control-label">${label}</label>
    <input type="text" class="form-control" readonly value="${frm.doc[field_name] || ""}"/>
  </div>`;
};

//workflow approval part
function show_approval_modal(frm) {
  return new Promise((resolve, reject) => {
    frappe.dom.unfreeze();
    let d = new frappe.ui.Dialog({
      title: "Add Attachments and Remarks",
      fields: [
        {
          fieldname: "attachment",
          label: "Attachment",
          fieldtype: "Attach",
          reqd: 1,
        },
        {
          fieldname: "remarks",
          label: "Remarks",
          fieldtype: "Small Text",
          reqd: 1,
        },
      ],
      primary_action_label: "Submit",
      primary_action(values) {
        frappe.call({
          method:
            "water_tax.water_tax.doctype.water_reconnection.water_reconnection.save_approval_attachments",
          args: {
            docname: frm.doc.name,
            attachment: values.attachment,
            remarks: values.remarks,
            verification_type: frm.doc.workflow_state,
            action: frm.selected_workflow_action,
          },
          callback: function (r) {
            if (!r.exc) {
              d.hide();
              resolve();
            } else {
              reject(r.exc);
            }
          },
          error: function (r) {
            reject(r);
          },
        });
      },
    });
    d.show();
  });
}
$(document).on("workflow-action-completed", function (event) {
  if (cur_frm) {
    frappe.validated = true;
    cur_frm.save();
  }
});

//terms and condition dialog
window.showDialog = function () {
  var dialog = document.createElement("div");
  dialog.style.position = "fixed";
  dialog.style.left = "50%";
  dialog.style.top = "50%";
  dialog.style.transform = "translate(-50%, -50%)";
  dialog.style.padding = "20px";
  dialog.style.backgroundColor = "#fff";
  dialog.style.border = "1px solid #ccc";
  dialog.style.boxShadow = "0 4px 8px rgba(0,0,0,0.1)";
  dialog.style.zIndex = "1000";
  dialog.style.maxHeight = "80vh";
  dialog.style.overflowY = "auto";

  dialog.innerHTML = `<div style="text-align: center; margin-bottom: 20px;">
      <img src="/files/logo.png" alt="Header Image" style="width: 150px; height: auto;">
    </div>
    <p>
      I declare that the above information is true and correct. I will fully follow the orders and rules of the Municipal Corporation from time to time and will get the water connection (tap connection) done by the person authorized by the Municipal Corporation in the correct manner with ferrule. In case of HDPE pipeline, I will get the water connection done through fusion saddle and ferrule. All the information given by me is true as per my knowledge and belief. I have not hidden anything in it. I am aware that if I give false or misleading information, criminal / punitive action can be taken against me and all the benefits received by me will be returned.<br>
      Terms and conditions:<br>
      1. I fulfill the following conditions to get paid tap connection.<br>
      2. Before getting paid water supply, I will have to deposit Rs. 2500/- (or as determined by the Corporation/Municipality/Council) as per the rules.<br>
      3. I will bear the entire cost of all the necessary equipment/items for water connection. That is, I will have to deposit the connection/disconnection fee in the Corporation office as per the rules.<br>
      4. The received water connection will be used only for myself. Water will not be used for any purpose other than the approved purpose, nor will it be sold or transferred without the competent approval of the Corporation/Municipality/Council. In case of violation, the Corporation/Municipality/Council will have the right to disconnect the water connection.<br>
      5. It is that the public servants of the Corporation/Municipality/Council will be able to inspect the water system in my premises by giving short notice and will also be able to check whether the water is being misused or used for any other purpose.<br>
      6. I will duly protect the water connection system. If water is found flowing wastefully due to any kind of breakage in the water connection system, due to not installing the tap or due to any other reason, then the Corporation/Municipality/Council will have the right to disconnect the water connection. I will not have any objection.<br>
      7. It is that in case of any obstruction or defect/breakage in all the work related to the connection or the water system, I will get the repair work done by the institution/person/employee authorized by the Corporation/Municipality/Council only after obtaining approval in person in the office of the Corporation/Municipality/Council and as per their instructions, the entire expense of which will be borne by me. In case of work being done by an unauthorized person, the Corporation/Municipality/Council will have the right to disconnect the water connection.<br>
      8. It is that the Corporation/Municipality/Council does not guarantee water supply. The Corporation/Municipality/Council will not be responsible for any loss or damage caused due to obstruction/defect in the main pipe or equipment of the water supply, natural calamity, accidental event, unavailability of drinking water, power cut or any such emergency/unavoidable situation due to which it is not possible for the Corporation/Municipality/Council to supply water. The Corporation/Municipality/Council will be the sole decision maker in case of water supply being stopped due to the above reasons. And such decision will be completely binding and the monthly water charges will be deposited in case of any situation arising as per the above.<br>
      9. It is that the Corporation/Municipality/Council reserves the full right to determine and control the duration and time of water supply. The corporation/municipality/council does not bind itself with regard to the type of water supply, its quantity and pressure. In case of water supply being stopped or suspended due to any reason, the corporation will not have the right to claim or receive any compensation against the corporation.<br>
      10. That under no circumstances will I get water by connecting any equipment (motor, hand pump etc.) directly to my water pipe! In case of violation, the corporation / municipality / council will have the right to seize such equipment / goods, disconnect the tap connection and confiscate the entire amount deposited for connection fee.<br>
      11. That I can avail the water connection facility on any day, but it will be necessary to deposit the full water fee for that current month.<br>
      12. That I, the first party, will regulate the water supply system and follow all orders / instructions, laws / bye-laws, rules / bye-laws, amendments etc. given by the second party or the government from time to time for the purpose of tap and they will be considered a part of this contract and will be considered binding on the first party.<br>
      13. The amount of water tax will be deposited by me in the designated office of the Corporation/Municipality/Council every three months (or as per the category and as per the rules by the Corporation). It is mandatory that it should be deposited by the 10th of the next month after three months (or as per the category and as per the rules by the Corporation). If the first party wants, then in case of domestic connection, Rs. 200/- (Rupees two hundred only or as per the category and as per the rules, if the rates are changed by the Corporation, then the prevailing rate accordingly) per connection can also be deposited every month. In case of other types of connections, the amount will have to be deposited by the said date as per the rules.<br>
      14. In case of non-receipt of bill, it is the responsibility of the consumer to obtain the bill from the Municipal Corporation and deposit the amount of water tax by the prescribed time.<br>
      15. In case of non-payment of water tax by 10th of the next month after the stipulated date of three months (or as per category and as per rules by the Corporation), a penalty of 10% per month (or as per category and as per rules by the Corporation) will be imposed and in such a situation, the Corporation / Municipality / Council will have the right to disconnect the water connection without notice and the Corporation / Municipality / Council will have the right to confiscate the entire amount deposited and will also have the right to recover the remaining amount of water tax as per rules.<br>
      16. The Corporation / Municipality / Council will have the right to increase the amount of water tax, which I will have to pay.<br>
      17. Hence, I accept the terms and conditions of this contract with a healthy mind and stable mind without any pressure and without consuming intoxicants.
    </p>
    <div style="text-align: center;">
      <button onclick="this.parentNode.parentNode.remove()" style="background-color: #007bff; color: white; border: none; padding: 10px 20px; border-radius: 4px; cursor: pointer;">OK</button>
    </div>
  `;
  document.body.appendChild(dialog);
};


//open popup for displaying application details
function open_application_details_model(frm) {
  if (frm.doc.__islocal || frm.doc.workflow_state == "Approved" || frm.doc.workflow_state == "Rejected") {
    return;
  }
  let dialog = new frappe.ui.Dialog({
    title: "Action Item Details",
    fields: [
      //generate tab button
      {
        label: "Action Buttom Details",
        fieldname: "button_details",
        fieldtype: "HTML",
        options: generate_action_button_html(frm),
      },
      //application details tab
      {
        fieldname: "sb1",
        fieldtype: "Section Break",
      },
      {
        fieldname: "water_tax_application_details",
        fieldtype: "HTML",
        options: generate_application_details_html(frm),
      },
      {
        fieldname: "next_action_button",
        fieldtype: "HTML",
      },
      //workflow tab
      {
        fieldname: "sb2",
        fieldtype: "Section Break",
        hidden: true,
      },
      {
        fieldname: "water_tax_workflow_details",
        fieldtype: "HTML",
        options: generate_workflow_html(frm),
      },
      {
        fieldname: "next_action_button2",
        fieldtype: "HTML",
      },
      //action button tab
      {
        fieldname: "sb3",
        fieldtype: "Section Break",
        hidden: true,
      },
      {
        fieldname: "water_tax_action_details",
        fieldtype: "HTML",
        options: generate_action_html(frm),
      },
      //water connection and usage details (action tab)
      {
        fieldname: "sb4",
        label: "Water Connection & Usage Details",
        fieldtype: "Section Break",
        hidden: true,
      },
      {
        fieldname: "property_type",
        label: "Property Type",
        fieldtype: "Link",
        options: "Usage Type",
        reqd: true,
        read_only:1,
        onchange: function () {
          frappe.call({
            method: "water_tax.api.tax_calculation.get_charges_data",
            args: {
              ulb: frm.doc.ulb,
              connection_type: dialog.get_value("connection_type"),
              water_usage_type: dialog.get_value("water_usage_type"),
              water_usage_sub_type: dialog.get_value("water_usage_sub_type"),
              connection_size: dialog.get_value("connection_size"),
              posting_date: frappe.datetime.get_today(),
              billing_type: dialog.get_value("billing_type"),
              units: 10,
              for_fees: true
            },
            callback: function (r) {
              if (r.message) {
                dialog.set_value('rate', r.message);
              }
            }
          })
        },
        hidden: !frm.doc.property && !frm.doc.rental, 
      },
      {
        fieldname: "billing_type",
        label: "Billing Type",
        fieldtype: "Link",
        options: "Water Billing Type",
        reqd: true,
        read_only:1,
        get_query() {
          return {
            query: "water_tax.query.get_billing_type",
            filters: {
              ulb: frm.doc.ulb,
              connection_type: dialog.get_value("connection_type"),
              usage_sub_type: dialog.get_value("water_usage_sub_type"),
              water_usage_type: dialog.get_value("water_usage_type"),
            },
          };
        },
        onchange: function () {
          frappe.call({
            method: "water_tax.api.tax_calculation.get_charges_data",
            args: {
              ulb: frm.doc.ulb,
              connection_type: dialog.get_value("connection_type"),
              water_usage_type: dialog.get_value("water_usage_type"),
              water_usage_sub_type: dialog.get_value("water_usage_sub_type"),
              connection_size: dialog.get_value("connection_size"),
              posting_date: frappe.datetime.get_today(),
              billing_type: dialog.get_value("billing_type"),
              units: 10,
              for_fees: true
            },
            callback: function (r) {
              if (r.message) {
                dialog.set_value('rate', r.message);
              }
            }
          })
        }
      },
      {
        fieldname: "cb1",
        fieldtype: "Column Break",
      },
      {
        fieldname: "connection_type",
        label: "Connection Type",
        fieldtype: "Link",
        options: "Water Connection Type",
        reqd: true,
        read_only:1,
        onchange: function () {
          frappe.call({
            method: "water_tax.api.tax_calculation.get_charges_data",
            args: {
              ulb: frm.doc.ulb,
              connection_type: dialog.get_value("connection_type"),
              water_usage_type: dialog.get_value("water_usage_type"),
              water_usage_sub_type: dialog.get_value("water_usage_sub_type"),
              connection_size: dialog.get_value("connection_size"),
              posting_date: frappe.datetime.get_today(),
              billing_type: dialog.get_value("billing_type"),
              units: 10,
              for_fees: true
            },
            callback: function (r) {
              if (r.message) {
                dialog.set_value('rate', r.message);
              }
            }
          })
        }
      },
      {
        fieldname: "connection_size",
        label: "Connection Size",
        fieldtype: "Link",
        options: "Water Connection Size",
        reqd: true,
        get_query() {
          return {
            query: "water_tax.query.get_connection_size",
            filters: {
              ulb: frm.doc.ulb,
              connection_type: dialog.get_value("connection_type"),
              usage_sub_type: dialog.get_value("water_usage_sub_type"),
              billing_type: dialog.get_value("billing_type"),
              water_usage_type: dialog.get_value("water_usage_type"),
            },
          };
        },
        onchange: function () {
          frappe.call({
            method: "water_tax.api.tax_calculation.get_charges_data",
            args: {
              ulb: frm.doc.ulb,
              connection_type: dialog.get_value("connection_type"),
              water_usage_type: dialog.get_value("water_usage_type"),
              water_usage_sub_type: dialog.get_value("water_usage_sub_type"),
              connection_size: dialog.get_value("connection_size"),
              posting_date: frappe.datetime.get_today(),
              billing_type: dialog.get_value("billing_type"),
              units: 10,
              for_fees: true
            },
            callback: function (r) {
              if (r.message) {
                dialog.set_value('rate', r.message);
              }
            }
          })
        }
      },
      {
        fieldname: "cb2",
        fieldtype: "Column Break",
      },
      {
        fieldname: "water_usage_type",
        label: "Usage Type",
        fieldtype: "Link",
        options: "Water Usage Type",
        reqd: true,
        read_only:1,
        get_query() {
          return {
            query: "water_tax.query.get_usage_type",
            filters: {
              ulb: frm.doc.ulb,
              connection_type: dialog.get_value("connection_type"),
            },
          };
        },
        onchange: function () {
          frappe.call({
            method: "water_tax.api.tax_calculation.get_charges_data",
            args: {
              ulb: frm.doc.ulb,
              connection_type: dialog.get_value("connection_type"),
              water_usage_type: dialog.get_value("water_usage_type"),
              water_usage_sub_type: dialog.get_value("water_usage_sub_type"),
              connection_size: dialog.get_value("connection_size"),
              posting_date: frappe.datetime.get_today(),
              billing_type: dialog.get_value("billing_type"),
              units: 10,
              for_fees: true
            },
            callback: function (r) {
              if (r.message) {
                dialog.set_value('rate', r.message);
              }
            }
          })
        }
      },
      {
        fieldname: "rate",
        label: "Rate",
        fieldtype: "Float",
        reqd: true,
        read_only: true,
        get_query() {
          return {
            method: "water_tax.api.tax_calculation.get_charges_data",
            args: {
              ulb: frm.doc.ulb,
              connection_type: dialog.get_value("connection_type"),
              water_usage_type: dialog.get_value("water_usage_type"),
              water_usage_sub_type: dialog.get_value("water_usage_sub_type"),
              connection_size: dialog.get_value("connection_size"),
              posting_date: frappe.datetime.get_today(),
              billing_type: dialog.get_value("billing_type"),
              units: 10,
              for_fees: true
            },
          };
        },
      },
      {
        fieldname: "cb3",
        fieldtype: "Column Break",
      },
      {
        fieldname: "water_usage_sub_type",
        label: "Usage Sub Type",
        fieldtype: "Link",
        options: "Water Usage Sub Type",
        reqd: true,
        read_only:1,
        get_query() {
          return {
            query: "water_tax.query.get_usage_sub_type",
            filters: {
              ulb: frm.doc.ulb,
              connection_type: dialog.get_value("connection_type"),
              water_usage_type: dialog.get_value("water_usage_type"),
            },
          };
        },
        onchange: function () {
          frappe.call({
            method: "water_tax.api.tax_calculation.get_charges_data",
            args: {
              ulb: frm.doc.ulb,
              connection_type: dialog.get_value("connection_type"),
              water_usage_type: dialog.get_value("water_usage_type"),
              water_usage_sub_type: dialog.get_value("water_usage_sub_type"),
              connection_size: dialog.get_value("connection_size"),
              posting_date: frappe.datetime.get_today(),
              billing_type: dialog.get_value("billing_type"),
              units: 10,
              for_fees: true
            },
            callback: function (r) {
              if (r.message) {
                dialog.set_value('rate', r.message);
              }
            }
          })
        }
      },
      //charges (action tab)
      {
        fieldname: "sb5",
        label: "Charges",
        fieldtype: "Section Break",
        hidden: true,
      },
      {
        fieldname: "reconnection_charges",
        label: "Reconnection Charges",
        fieldtype: "Float",
      },

      {
        fieldname: "total_charges",
        label: "Total Charges",
        fieldtype: "Float",
        read_only:1,
      },

      {
        fieldname: "cb4",
        fieldtype: "Column Break",
      },
      {
        fieldname: "other_charges",
        label: "Other Charges",
        fieldtype: "Float",
      },
      // Mode of Payment (action tab)
      {
        fieldname: 'sb6',
        label: 'Mode of Payment',
        fieldtype: 'Section Break',
        hidden: true
      },
      {
        label: 'Cash',
        fieldname: 'cash',
        fieldtype: 'Check',
        default: 1
      },
      {
        label: 'Cheque Issue Date',
        fieldname: 'cheque_date',
        fieldtype: 'Date',
        depends_on: "eval:doc.cheque==1",
        mandatory_depends_on: "eval:doc.cheque==1",
      },
      {
        label: 'Account Holder Name',
        fieldname: 'cheque_drawer_name',
        fieldtype: 'Data',
        depends_on: "eval:doc.cheque==1",
        mandatory_depends_on: "eval:doc.cheque==1",
      },
      /*{
        label: 'POS Reference Number',
        fieldname: 'pos_reference_number',
        fieldtype: 'Data',
        depends_on: "eval:doc.pos==1",
        mandatory_depends_on: "eval:doc.pos==1",
      },
      {
        label: 'Epay Transaction Number',
        fieldname: 'epay_transaction_number',
        fieldtype: 'Data',
        depends_on: "eval:doc.upi==1",
        mandatory_depends_on: "eval:doc.upi==1",
      },*/
      {
        fieldname: 'cb_mode_payment1',
        fieldtype: 'Column Break'
      },
      {
        label: 'Cheque',
        fieldname: 'cheque',
        fieldtype: 'Check',
        default: frm.doc.cheque ? 1 : 0
      },
      {
        label: 'Cheque Number',
        fieldname: 'cheque_number',
        fieldtype: 'Data',
        depends_on: "eval:doc.cheque==1",
        mandatory_depends_on: "eval:doc.cheque==1",
      },
      {
        label: 'Bank Name',
        fieldname: 'cheque_bank_name',
        fieldtype: 'Data',
        depends_on: "eval:doc.cheque==1",
        mandatory_depends_on: "eval:doc.cheque==1",
      },
      /*{
        label: 'EDC Bank Name',
        fieldname: 'edc_bank_name',
        fieldtype: 'Data',
        depends_on: "eval:doc.pos==1",
        mandatory_depends_on: "eval:doc.pos==1",
      },
      {
        label: 'Epay Bank Name',
        fieldname: 'epay_bank_name',
        fieldtype: 'Data',
        depends_on: "eval:doc.upi==1",
        mandatory_depends_on: "eval:doc.upi==1",
      },*/
      {
        fieldname: 'cb_mode_payment2',
        fieldtype: 'Column Break'
      },
      /*{
        label: 'POS',
        fieldname: 'pos',
        fieldtype: 'Check',
        default: frm.doc.pos ? 1 : 0
      },*/
     
      /*{
        label: 'Bank Card Name',
        fieldname: 'bank_card_name',
        fieldtype: 'Data',
        depends_on: "eval:doc.pos==1",
        mandatory_depends_on: "eval:doc.pos==1",
      },
      {
        label: 'Epay Bank Date',
        fieldname: 'epay_bank_date',
        fieldtype: 'Date',
        depends_on: "eval:doc.upi==1",
        mandatory_depends_on: "eval:doc.upi==1",
      },*/
      {
        fieldname: 'cb_mode_payment3',
        fieldtype: 'Column Break'
      },
      /*{
        label: 'UPI',
        fieldname: 'upi',
        fieldtype: 'Check',
        default: frm.doc.upi ? 1 : 0
      },*/
      /*{
        label: 'Card Last Four Digits',
        fieldname: 'card_last_four_digits',
        fieldtype: 'Data',
        depends_on: "eval:doc.pos==1",
        mandatory_depends_on: "eval:doc.pos==1",
      },
      {
        label: 'Organization Name',
        fieldname: 'organization_name',
        fieldtype: 'Data',
        depends_on: "eval:doc.upi==1",
        mandatory_depends_on: "eval:doc.upi==1",
      },*/
      // total payable amount (action tab)
      {
        fieldname: "sb7",
        fieldtype: "Section Break",
        hidden: true,
      },
      {
        label: 'Total Payable Amount',
        fieldname: 'total_payable_amount',
        fieldtype: 'Float',
        read_only: 1,
      },
      {
        fieldname: "cb4",
        fieldtype: "Column Break",
      },
      //remark and attchment(action tab)
      {
        fieldname: "sb9",
        fieldtype: "Section Break",
        hidden: true,
      },
      {
        fieldname: "remarks",
        label: "Remarks",
        fieldtype: "Small Text",
        reqd: true,
      },
      {
        fieldname: "sb10",
        fieldtype: "Section Break",
        hidden: true,
      },
      {
        fieldname: "attachment_type",
        label: "Attachment",
        fieldtype: "Attach",
        reqd: true,
      },
      //action buttons (action tab)
      {
        fieldname: "sb11",
        fieldtype: "Section Break",
        hidden: true,
      },
      {
        fieldname: "workflow_action_buttons",
        fieldtype: "HTML",
      },
    ],
    size: "extra-large",
  });

  function updateTotalCharges() {
    const fields = [
       "reconnection_charges",  
       "other_charges",
    ];
  
    let sum = 0;
    fields.forEach((fieldname) => {
      const fieldValue = dialog.get_value(fieldname) || 0; 
      sum += fieldValue;
    });
  
    // Set the total charges field to the calculated sum
    dialog.set_value("total_charges", parseFloat(sum).toFixed(2)); 

    const fieldsToWatch = [
      "reconnection_charges",  
       "other_charges",
    ];

    fieldsToWatch.forEach((fieldname) => {
      dialog.fields_dict[fieldname].$input.on('change', function () {
        updateTotalCharges(); // Recalculate total when any field is updated
      });
    });
    
  }
  mode_of_payment_validation(frm, dialog);
  $(dialog.$wrapper).modal({
		backdrop: 'static',
		keyboard: true
	});
  $(dialog.$wrapper).on('hidden.bs.modal', function () {
    frappe.set_route('water-action-item'); 
  });
  dialog.show();
  updateTotalCharges();
  dialog.$wrapper.on("click", ".btn-group-custom .btn", function () {
    // Update button states
    dialog.$wrapper.find(".btn-group-custom .btn").removeClass("active");
    $(this).addClass("active");

    let target = $(this).data("target");
    let sections = [
      "sb1",
      "sb2",
      "sb3",
      "sb4",
      "sb5",
      "sb6",
      "sb7",
      "sb9",
      "sb10",
      "sb11"
    ];

    sections.forEach((section) => {
      if (target === "sb1") {
        // Show sb1 and hide the rest
        dialog.fields_dict[section].df.hidden = section !== "sb1";
      } else if (target === "sb2") {
        // Show sb2 and hide the rest
        dialog.fields_dict[section].df.hidden = section !== "sb2";
      } else if (target === "sb3") {
        // Show sb3 and hide sb1, sb2
        dialog.fields_dict[section].df.hidden =
          section === "sb1" || section === "sb2";
        if (frm.doc.workflow_state === "Document Verified") {
          populate_water_connection_details(frm, dialog);
          dialog.fields_dict["sb4"].df.hidden = false;
          dialog.fields_dict["sb5"].df.hidden = false;
        } else {
          dialog.fields_dict["sb4"].df.hidden = true;
          dialog.fields_dict["sb5"].df.hidden = true;
        }
        if (frm.doc.workflow_state === "Demand Generated") {
          dialog.fields_dict["sb6"].df.hidden = false;
          dialog.fields_dict["sb7"].df.hidden = false;
          dialog.fields_dict.total_payable_amount.set_value(frm.doc.reconnection_charges + frm.doc.other_charges);
          dialog.fields_dict.total_payable_amount.refresh();
        } else {
          dialog.fields_dict["sb6"].df.hidden = true;
          dialog.fields_dict["sb7"].df.hidden = true;
        }
    
        // Set cheque issue date enabled only for 90 days from the current date
        let today = new Date();
        let end_date = new Date(today);
        end_date.setDate(today.getDate() - 90); // 90 days ago
        var $input = $('input[data-fieldname="cheque_date"]'); 

        $input.datepicker('destroy'); 

        $input.datepicker({
            minDate: end_date,  
            maxDate: today      
        });

        dialog.fields_dict['cheque_number'].df.onchange = () => {
        //cheque number 12 max numeric digit validation
        const chequeNumber = dialog.get_value("cheque_number");
        if (chequeNumber && chequeNumber.trim() !== "") {
            const chequeNumberRegex = /^[0-9]{1,12}$/;

            if (!chequeNumberRegex.test(chequeNumber)) {
                frappe.msgprint(__('Cheque number should only contain numbers and be a maximum of 12 digits.'));
                dialog.set_value("cheque_number","");
            }
        }
      }

      }
      dialog.get_field(section).refresh();
    });
    if (target === "sb3") {
      generate_workflow_action_buttons(frm, dialog);
    }
  });
  // Initially show the active section
  dialog.$wrapper.find(".section.active").addClass("active");

  //dialog wrapper for Next button
  dialog.$wrapper.on("click", "#next-button", function () {
    // Get the currently active button (tab)
    const currentBtn = $(".btn-group-custom .btn.active");
    let currentTarget = currentBtn.data("target");
    const sections = ["sb1", "sb2", "sb3","sb4", "sb5", "sb6","sb7", "sb9","sb10","sb11"];

    // Get the index of the current target
    let currentIndex = sections.indexOf(currentTarget);

    // If there's a next tab in the array, go to the next one
    if (currentIndex !== -1 && currentIndex < sections.length - 1) {
        let nextTarget = sections[currentIndex + 1];

        // Update button states
        $(".btn-group-custom .btn").removeClass("active");
        $(`.btn-group-custom .btn[data-target="${nextTarget}"]`).addClass("active");

        // Show the next section and hide others
        dialog.$wrapper.find(".btn-group-custom .btn").each(function () {
            let target = $(this).data("target");
            dialog.fields_dict[target].df.hidden = target !== nextTarget;
            dialog.get_field(target).refresh();
        });

        // Apply the logic when target is "sb3"
        if (nextTarget === "sb3") {
            // Show sb3 and hide sb1, sb2
            sections.forEach((section) => {
                //dialog.fields_dict[section].df.hidden = section !== "sb3" && section !== "sb4" && section !== "sb5" && section !== "sb10";
                
           
            // Apply the workflow logic for sb4, sb5, sb10 based on workflow_state
            if (frm.doc.workflow_state === "Document Verified") {
              populate_water_connection_details(frm, dialog);
              dialog.fields_dict["sb4"].df.hidden = false;
              dialog.fields_dict["sb5"].df.hidden = false;
            } else {
              dialog.fields_dict["sb4"].df.hidden = true;
              dialog.fields_dict["sb5"].df.hidden = true;
            }
            if (frm.doc.workflow_state === "Demand Generated") {
              dialog.fields_dict["sb6"].df.hidden = false;
              dialog.fields_dict["sb7"].df.hidden = false;
              dialog.fields_dict.total_payable_amount.set_value(frm.doc.reconnection_charges + frm.doc.other_charges);
              dialog.fields_dict.total_payable_amount.refresh();
            } else {
              dialog.fields_dict["sb6"].df.hidden = true;
              dialog.fields_dict["sb7"].df.hidden = true;
            }


             // Set cheque issue date enabled only for 90 days from the current date
            let today = new Date();
            let end_date = new Date(today);
            end_date.setDate(today.getDate() - 90); // 90 days ago
            var $input = $('input[data-fieldname="cheque_date"]'); 

            $input.datepicker('destroy'); 

            $input.datepicker({
                minDate: end_date,  
                maxDate: today      
            });

            dialog.fields_dict['cheque_number'].df.onchange = () => {
            //cheque number 12 max numeric digit validation
            const chequeNumber = dialog.get_value("cheque_number");
            if (chequeNumber && chequeNumber.trim() !== "") {
                const chequeNumberRegex = /^[0-9]{1,12}$/;

                if (!chequeNumberRegex.test(chequeNumber)) {
                    frappe.msgprint(__('Cheque number should only contain numbers and be a maximum of 12 digits.'));
                    dialog.set_value("cheque_number","");
                }
            }
          }

          dialog.fields_dict["sb9"].df.hidden = false;
          dialog.fields_dict["sb10"].df.hidden = false;
          dialog.fields_dict["sb11"].df.hidden = false;

            // Refresh fields to reflect the visibility changes
            dialog.get_field("sb3").refresh();
            dialog.get_field("sb4").refresh();
            dialog.get_field("sb5").refresh();
            dialog.get_field("sb6").refresh();
            dialog.get_field("sb10").refresh();
            dialog.get_field("sb11").refresh();
            dialog.get_field("sb7").refresh();
            dialog.get_field("sb9").refresh();
           

            generate_workflow_action_buttons(frm, dialog);

            dialog.get_field(section).refresh();
          });
           
        }

    }
});


  const next_action_html = `
  <div class="row">
    <div class="col-md-12">
      <div class="row">
        <div class="col-12 d-flex justify-content-end">
          <button class="next-button" id="next-button">Next</button>

        </div>
        
      </div>
    </div>
  </div>

`;

  dialog.fields_dict.next_action_button.$wrapper.html(next_action_html);
  dialog.fields_dict.next_action_button2.$wrapper.html(next_action_html);

}

function populate_water_connection_details(frm, dialog) {
  // Prefilled data
  dialog.set_value("property_type", frm.doc.property_type);
  dialog.set_value("connection_type", frm.doc.connetion_type);
  dialog.set_value("water_usage_type", frm.doc.usage_type);
  dialog.set_value("water_usage_sub_type", frm.doc.usage_sub_type);
  dialog.set_value("billing_type", frm.doc.billing_type);
  dialog.set_value("connection_size", frm.doc.connection_size);
  dialog.set_value("rate", frm.doc.rate);
}

function mode_of_payment_validation(frm, dialog) {
  dialog.fields_dict['cash'].df.onchange = () => {
    if (dialog.get_value('cash')) {
      dialog.set_value('cheque', 0);
     // dialog.set_value('pos', 0);
     // dialog.set_value('upi', 0);
    }
  };

  dialog.fields_dict['cheque'].df.onchange = () => {
    if (dialog.get_value('cheque')) {
      dialog.set_value('cash', 0);
    //  dialog.set_value('pos', 0);
    //  dialog.set_value('upi', 0);
    }
  };

  /*dialog.fields_dict['pos'].df.onchange = () => {
    if (dialog.get_value('pos')) {
      dialog.set_value('cash', 0);
      dialog.set_value('cheque', 0);
      dialog.set_value('upi', 0);
    }
  };

  dialog.fields_dict['upi'].df.onchange = () => {
    if (dialog.get_value('upi')) {
      dialog.set_value('cash', 0);
      dialog.set_value('cheque', 0);
      dialog.set_value('pos', 0);
    }
  };*/
}

function generate_action_button_html(frm) {
  const status = get_current_status(frm);
  return `
		<style>
      .btn-group-custom .btn {
        border: 1px solid #164897;
        box-shadow: none !important;
      }

      .btn-group-custom .btn:first-child {
        border-top-left-radius: 10px;
        border-bottom-left-radius: 10px;
      }

      .btn-group-custom .btn:last-child {
        border-top-right-radius: 10px;
        border-bottom-right-radius: 10px;
      }

      .btn-group-custom .btn.active {
        background-color: #164897;
        color: white;
      }

      .btn-group-custom .btn:not(.active) {
        background-color: white;
        color: #164897;
      }

      .btn-group-custom .btn:hover {
        background-color: #164897;
        color: white;
      }

      .status-display {
        font-size: 16px;
        font-weight: bold;
        color: #000;
        margin-right: auto;
        display: flex;
        align-items: center;
      }

       /* Style for the Next button at the bottom-right */
      .next-button-container {
        display: flex;
        justify-content: flex-end;
        margin-top: 20px;
      }

      .next-button {
        border: 1px solid #164897;
        background-color: #164897;
        color: white;
        padding: 3px 10px;
        border-radius: 5px;
        cursor: pointer;
        font-size: 16px;
        margin-top: 20px;
      }

      .next-button:hover {
        background-color: #0d347d;
      }
    </style>

      <div class="d-flex justify-content-between">
        <div class="status-display">
          <span id="current_status">${status}</span>
        </div>
        <div class="btn-group btn-group-custom" role="group">
          <button type="button" class="btn active" data-target="sb1">Application Detail</button>
          <button type="button" class="btn" data-target="sb2">Workflow</button>
          <button type="button" class="btn" data-target="sb3">Action</button>
        </div>
      </div>
  `;
}

function get_current_status(frm) {
  let status = "";
  if (frm.doc.workflow_state === "Pending") {
    status = "Level-1 - Document Verification";
  } else if (frm.doc.workflow_state === "Document Verified") {
    status = "Level-2 - Demand Generation";
  } else if (frm.doc.workflow_state === "Demand Generated") {
    status = "Level-3 - Payment Collection";
  } else if (frm.doc.workflow_state === "Payment Collected") {
    status = "Level-4 - Final Approval";
  } else if (frm.doc.workflow_state === "Approved") {
    status = "Approved";
  } else if (frm.doc.workflow_state === "Returned") {
    status = "Returned";
  } else if (frm.doc.workflow_state === "Returned L2") {
    status = "Returned L2";
  }
  return status;
}

function generate_application_details_html(frm) {
  if(frm.doc.property || frm.doc.rental) {
    const application_details_html = `
			<div class="row">
				<div class="col-md-12">
					<div class="row">
            <div class="col-md-3">
							<label>Application Number</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.name || ""
      }" readonly>
						</div>
            <div class="col-md-3">
							<label>Applied By</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.applied_by || ""}" readonly>
						</div>
            <div class="col-md-3">
							<label>City / ULB Name</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.cityulb_name || ""
      }" readonly>
						</div>
					</div>
				</div>
			</div>
       <div class="row mt-3" >
				<div class="col-md-12">
					<div class="row">
          <div class="col-md-3">
							<label>Submitted Using</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.processed_by || ""
      }" readonly>
						</div>
					</div>
				</div>
			</div>
			<hr>
      
			<div class="row">
				<div class="col-md-12">
						<h5>Water Connection & Usage Details</h5>
					<div class="row">
						<div class="col-md-3">
							<label><span style="color:black;">Property Type : </span>${frm.doc.reconenction_property_name || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Connection Type : </span>${frm.doc.connetion_type || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Usage Type : </span>${frm.doc.usage_type || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Usage Sub Type : </span>${frm.doc.usage_sub_type || ""}</label>
						</div>
					</div>
					<div class="row mt-3">
						<div class="col-md-3">
							<label><span style="color:black;">Billing Type : </span>${frm.doc.billing_type || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Connection Size : </span>${frm.doc.connection_size || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Monthly Rate : </span>${frm.doc.rate || ""}</label>
						</div>
					</div>
					</div>
				</div>
        	<hr>
			<div class="row">
				<div class="col-md-12">
					<h5>Owner Details</h5>
					<table class="table table-bordered">
						<thead style="background-color: #eef2ff; color: #000000;">
							<tr>
								${frm.doc.applicant_details.some(row => row.applicant_name_english) ? 
                  `<th>Applicant Name</th>` : ``}
                ${frm.doc.applicant_details.some(row => row.applicant_name_hindi)? '<th>आवेदक का नाम</th>' : ''}		
                ${frm.doc.applicant_details.some(row => row.father_husband_name_english) ? 
                  `<th>Father Name</th>` : ``}
                ${frm.doc.applicant_details.some(row => row.father_husband_name_hindi)? '<th>पिता/पति का नाम</th>' : ''}		
                ${frm.doc.applicant_details.some(row => row.relation) ? 
                  `<th>Relation</th>` : ``}
                ${frm.doc.applicant_details.some(row => row.mobile_number) ? 
                  `<th>Mobile</th>` : ``}
                ${frm.doc.applicant_details.some(row => row.email_id) ? 
                  `<th>Email</th>` : ``}
                ${frm.doc.applicant_details.some(row => row.samagra_id) ? 
                  `<th>Samagra</th>` : ``}
                ${frm.doc.applicant_details.some(row => row.samagra_id) ? 
                  `<th>Aadhar</th>` : ``}
							</tr>
						</thead>
						<tbody>
							${generate_water_applicant_details_rows(frm)}
						</tbody>
					</table>
				</div>
			</div>

			<hr>
      	<div class="row">
				<div class="col-md-12">
					<h5>Connection Address</h5>
					<div class="row">

            <div class="col-md-12">
							
							<textarea style="background-color: #f3f3f3;" class="form-control" readonly rows="4" cols="50">
${connection_address(frm) || "N/A"}
</textarea>
						</div>

					
					</div>
				</div>
			</div>

			
			 ${frm.doc.same_as_connection_address==0 ? 
      `	
      <hr>
			<div class="row">
				<div class="col-md-12">
					<h5>Correspondence Address</h5>
					<div class="row">

            <div class="col-md-12">
						
							<textarea style="background-color: #f3f3f3;" class="form-control" readonly rows="4" cols="50">
${correspondence_address(frm) || "N/A"}
</textarea>
						</div>
					
					</div>
				</div>
			</div>
			` : ''}	
	`;
  return application_details_html;
  }
  if(!frm.doc.property && !frm.doc.rental) {
    const application_details_html = `
			<div class="row">
				<div class="col-md-12">
					<div class="row">
            <div class="col-md-3">
							<label>Application Number</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.name || ""
      }" readonly>
						</div>
            <div class="col-md-3">
							<label>Applied By</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.applied_by || ""}" readonly>
						</div>
            <div class="col-md-3">
							<label>City / ULB Name</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.cityulb_name || ""
      }" readonly>
						</div>
					</div>
				</div>
			</div>
       <div class="row mt-3" >
				<div class="col-md-12">
					<div class="row">
          <div class="col-md-3">
							<label>Submitted Using</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.processed_by || ""
      }" readonly>
						</div>
					</div>
				</div>
			</div>
			<hr>
      
			<div class="row">
				<div class="col-md-12">
						<h5>Water Connection & Usage Details</h5>
					<div class="row">
						<div class="col-md-3">
							<label><span style="color:black;">Connection Type : </span>${frm.doc.connetion_type || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Usage Type : </span>${frm.doc.usage_type || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Usage Sub Type : </span>${frm.doc.usage_sub_type || ""}</label>
						</div>
            <div class="col-md-3">
							<label><span style="color:black;">Billing Type : </span>${frm.doc.billing_type || ""}</label>
						</div>
					</div>
					<div class="row mt-3">
						<div class="col-md-3">
							<label><span style="color:black;">Connection Size : </span>${frm.doc.connection_size || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Monthly Rate : </span>${frm.doc.rate || ""}</label>
						</div>
					</div>
					</div>
				</div>
        	<hr>
			<div class="row">
				<div class="col-md-12">
					<h5>Owner Details</h5>
					<table class="table table-bordered">
						<thead style="background-color: #eef2ff; color: #000000;">
							<tr>
								${frm.doc.applicant_details.some(row => row.applicant_name_english) ? 
                  `<th>Applicant Name</th>` : ``}
                ${frm.doc.applicant_details.some(row => row.applicant_name_hindi)? '<th>आवेदक का नाम</th>' : ''}		
                ${frm.doc.applicant_details.some(row => row.father_husband_name_english) ? 
                  `<th>Father Name</th>` : ``}
                ${frm.doc.applicant_details.some(row => row.father_husband_name_hindi)? '<th>पिता/पति का नाम</th>' : ''}		
                ${frm.doc.applicant_details.some(row => row.relation) ? 
                  `<th>Relation</th>` : ``}
                ${frm.doc.applicant_details.some(row => row.mobile_number) ? 
                  `<th>Mobile</th>` : ``}
                ${frm.doc.applicant_details.some(row => row.email_id) ? 
                  `<th>Email</th>` : ``}
                ${frm.doc.applicant_details.some(row => row.samagra_id) ? 
                  `<th>Samagra</th>` : ``}
                ${frm.doc.applicant_details.some(row => row.samagra_id) ? 
                  `<th>Aadhar</th>` : ``}
							</tr>
						</thead>
						<tbody>
							${generate_water_applicant_details_rows(frm)}
						</tbody>
					</table>
				</div>
			</div>

			<hr>
      	<div class="row">
				<div class="col-md-12">
					<h5>Connection Address</h5>
					<div class="row">

            <div class="col-md-12">
							
							<textarea style="background-color: #f3f3f3;" class="form-control" readonly rows="4" cols="50">
${connection_address(frm) || "N/A"}
</textarea>
						</div>

					
					</div>
				</div>
			</div>

			
			 ${frm.doc.same_as_connection_address==0 ? 
      `	
      <hr>
			<div class="row">
				<div class="col-md-12">
					<h5>Correspondence Address</h5>
					<div class="row">

            <div class="col-md-12">
						
							<textarea style="background-color: #f3f3f3;" class="form-control" readonly rows="4" cols="50">
${correspondence_address(frm) || "N/A"}
</textarea>
						</div>
					
					</div>
				</div>
			</div>
			` : ''}	
	`;
  return application_details_html;
  }
  
 
}

function generate_water_applicant_details_rows(frm) {
  let html = "";
  
  // Loop through each applicant and build the table rows
  frm.doc.applicant_details.forEach((row) => {
    html += `<tr>`;

    // Render applicant name in English only if it exists
    if (row.applicant_name_english) {
      html += `<td>${row.applicant_name_english}</td>`;
    }

    // Render applicant name in Hindi only if the column is enabled and the value exists
    if (row.applicant_name_hindi) {
      html += `<td>${row.applicant_name_hindi}</td>`;
    }

    // Render father/husband name in English only if it exists
    if (row.father_husband_name_english) {
      html += `<td>${row.father_husband_name_english}</td>`;
    }

    // Render father/husband name in Hindi only if the column is enabled and the value exists
    if (row.father_husband_name_hindi) {
      html += `<td>${row.father_husband_name_hindi}</td>`;
    }

    // Render relation only if it exists
    if (row.relation) {
      html += `<td>${row.relation}</td>`;
    }

    // Render mobile number only if it exists
    if (row.mobile_number) {
      html += `<td>${row.mobile_number}</td>`;
    }

    // Render email ID only if it exists
    if (row.email_id) {
      html += `<td>${row.email_id}</td>`;
    }

    // Render samagra ID only if it exists
    if (row.samagra_id) {
      html += `<td>${row.samagra_id}</td>`;
    }

    // Render aadhar number only if it exists
    if (row.aadhar_number) {
      html += `<td>${row.aadhar_number}</td>`;
    }

    html += `</tr>`;
  });
  
  return html;
}

function generate_workflow_html(frm) {
  const workflow_html = `
			<div class="row">
				<div class="col-md-12">
					<div class="row">
            <div class="col-md-3">
							<label>Application Number</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.name || ""
      }" readonly>
						</div>
            <div class="col-md-3">
							<label>Applied By</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.applied_by || ""}" readonly>
						</div>
            <div class="col-md-3">
							<label>City / ULB Name</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.cityulb_name || ""
      }" readonly>
						</div>
					</div>
				</div>
			</div>
			<hr>
      <div class="row">
        <div class="col-md-12">
          <h5>Application Attachment</h5>
          <table class="table table-bordered">
            <thead style="background-color: #EEF2FF; color: #000000;">
              <tr>
                <th>Attachment Type</th>
                <th>Attachment</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              ${generate_attachment_rows(frm)}
            </tbody>
          </table>
        </div>
      </div>
        ${frm.doc.workflow_state === "Payment Collected"
      ? `
            <div class="row">
          <div class="col-md-12">
            <table class="table table-bordered">
              <colgroup>
                <col style="width: 35%;"> 
                <col style="width: 27%;"> 
              </colgroup>
            <tbody>
              <tr>
                <td>Payment Receipt</td>
                <td>
                  <a href="${generatePaymentReceiptLink(frm.doc)}" target="_blank" style="color:blue;">
                    View/Download
                  </a>
                </td>
                <td>
                  <a id="paymentReceiptBtn" href="#" target="_blank" style="color:blue;">
                    Share via Whatsapp
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

        `
      : ""
    }
      <hr>
			<div class="row">
				<div class="col-md-12">
					<h5>Workflow / Attachment </h5>
					<table class="table table-bordered">
						<thead style="background-color: #eef2ff; color: #000000;">
							<tr>
								<th>User ID / Name</th>
								<th>Remarks</th>
								<th>Submission Datetime</th>
								<th>Status</th>
								<th>Attachment</th>
							</tr>
						</thead>
						<tbody>
							${generate_workflow_rows(frm)}
						</tbody>
					</table>
				</div>
			</div>
	`;

  return workflow_html;
}



function generatePaymentReceiptLink(doc){
  return frappe.urllib.get_full_url(
    `/api/method/water_tax.water_tax.page.water_duplicate_rece.water_duplicate_rece.duplicate_receipt_pdf?document_ids=${encodeURIComponent(doc.name)}&receipt_type=Reconnection&office_copy=true`
  );
}

$(document).on("click", "#paymentReceiptBtn", function (e) {
    e.preventDefault();

    if (typeof cur_frm !== "undefined" && cur_frm.doc) {
        enp_integration.whatsapp.receipt_via_whatsapp(
            "ULB ERP",
            cur_frm.doc.doctype,
            cur_frm.doc.name,
            cur_frm.doc.doctype
        );
    } else {
        frappe.msgprint("Document information not found.");
    }
});

function generate_attachment_rows(frm) {
  let rows = "";
  const attachments = [
    {
      attachment_type: "Attach Electricity Bill",
      attachment: frm.doc.electricity_bill,
      description: frm.doc.electricity_bill_no ? "Electricity Bill No: " + frm.doc.electricity_bill_no : "",
    },
    {
      attachment_type: frm.doc.reason,
      attachment: frm.doc.slum_residence_proof || frm.doc.religious_establishment_certificate || frm.doc.possession_c,
      description: frm.doc.slum_no ? "Slum No: " + frm.doc.slum_no : "",
    },
  ];

  attachments.forEach((item) => {
    if (item.attachment) {
      var attachment_action_link = `<a href="${item.attachment}" target="_blank" style="color:blue;">View/Download</a>`;
      rows += `
        <tr>
          <td>${item.attachment_type || ""}</td>
          <td>${attachment_action_link}</td>
          <td>${item.description || ""}</td>
        </tr>
      `;
    }
  });

  return rows;
}

function correspondence_address(frm){
  let addressParts = [
    frm.doc.house_no_corres,
    frm.doc.ward_name_corres,
    frm.doc.zone_name_corres,
    frm.doc.colony_name_corres,
    frm.doc.building_name_corres,
    frm.doc.postal_code_corres,
    frm.doc.city_corres
  ];
  let address = addressParts
      .filter(part => part && part.trim() !== "")
      .join(", ");
  return address;
}

function connection_address(frm){
  let con_addressParts = [
    frm.doc.house_no,
    frm.doc.ward_name,
    frm.doc.zone_name,
    frm.doc.colony_name,
    frm.doc.building_name,
    frm.doc.postal_code,
    frm.doc.city
  ];
  let con_address = con_addressParts
      .filter(part => part && part.trim() !== "")
      .join(", ");
  return con_address;
}

function generate_workflow_rows(frm) {
  var approval_attachment = frm.doc.approval_attachment || [];
  var rows = "";
  approval_attachment.forEach(function (item) {
    var approval_attachment = item.attachment
      ? `<a href="${item.attachment}" target="_blank" style="color:blue;">View/Download</h5></a>`
      : "";
    rows += `
			<tr>
				<td>${item.action_by || ""}</td>
				<td>${item.remark || ""}</td>
				<td>${item.submittedcomment_datetime || ""}</td>
				<td>${item.status || ""}</td>
				<td>${approval_attachment || ""}</td>
			</tr>
		`;
  });
  return rows;
}

function generate_action_html(frm) {
  let action_flow_html = `
       <div class="row">
				<div class="col-md-12">
					<div class="row">
            <div class="col-md-3">
							<label>Application Number</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.name || ""
      }" readonly>
						</div>
            <div class="col-md-3">
							<label>Applied By</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.applied_by || ""}" readonly>
						</div>
            <div class="col-md-3">
							<label>City / ULB Name</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.cityulb_name || ""
      }" readonly>
						</div>
					</div>
				</div>
			</div>
    `;
  if (frm.doc.workflow_state === "Demand Generated") {
    //already created demand display in read only mode
    action_flow_html += new_connection_demand(frm);
    //calculate amount
    let total_charges = frm.doc.reconnection_charges +
      frm.doc.other_charges;
    frm.set_value("total_charges", total_charges);
  }
  else if (frm.doc.workflow_state === "Payment Collected") {
    action_flow_html += generate_final_approval(frm);
  }
  return action_flow_html;
}

function new_connection_demand(frm) {
  return ` 
    <div class="row">
        <div class="col-md-12">
        <hr>
            <h5>Charges</h5>
            <div class="row mt-3">
                <div class="col-md-3">
                    <label>Reconnection Charges</label>
                    <input style="background-color: #f3f3f3;" type="number" class="form-control" id="security_deposit" value="${frm.doc.reconnection_charges || 0
    }" readonly>
                </div>
                <div class="col-md-3">
                    <label>Other Charges</label>
                    <input style="background-color: #f3f3f3;" type="number" step="0.01" class="form-control" id="new_connection_charges" value="${frm.doc.other_charges || 0.0
    }" readonly>
                </div>
            </div>
        </div>
    </div>`;
}

function save_water_connection_details(frm, dialog) {
  // Fetch values from dialog fields
  const property_type = dialog.get_value("property_type");
  const connection_type = dialog.get_value("connection_type");
  const water_usage_type = dialog.get_value("water_usage_type");
  const water_usage_sub_type = dialog.get_value("water_usage_sub_type");
  const billing_type = dialog.get_value("billing_type");
  const connection_size = dialog.get_value("connection_size");
  const rate = dialog.get_value("rate");

  // Set values into frm.doc safely
  frm.set_value("property_type", property_type);
  frm.set_value("connetion_type", connection_type);
  frm.set_value("usage_type", water_usage_type);
  frm.set_value("usage_sub_type", water_usage_sub_type);
  frm.set_value("billing_type", billing_type);
  frm.set_value("connection_size", connection_size);
  frm.set_value("rate", rate);
  frm.dirty()
}

function save_demand_details(frm, dialog) {
  const reconnection_charges = dialog.get_value("reconnection_charges") || 0.00;
  const other_charges = dialog.get_value("other_charges") || 0.00;
  frm.set_value("reconnection_charges", reconnection_charges);
  frm.set_value("other_charges", other_charges);
  frm.set_value("total_charges", reconnection_charges+other_charges);
  // frm.dirty()
}

function save_payment_details(frm, dialog) {
  frm.set_value("cash", dialog.get_value("cash") || 0);
  frm.set_value("cheque", dialog.get_value("cheque") || 0);
  //frm.set_value("pos", dialog.get_value("pos") || 0);
  //frm.set_value("upi", dialog.get_value("upi") || 0);

  frm.set_value("cheque_date", dialog.get_value("cheque_date"))
  frm.set_value("cheque_number", dialog.get_value("cheque_number"))
  frm.set_value("cheque_drawer_name", dialog.get_value("cheque_drawer_name"))
  frm.set_value("cheque_bank_name", dialog.get_value("cheque_bank_name"))

  frm.set_value("pos_reference_number", dialog.get_value("pos_reference_number"))
  frm.set_value("edc_bank_name", dialog.get_value("edc_bank_name"))
  frm.set_value("bank_card_name", dialog.get_value("bank_card_name"))
  frm.set_value("card_last_four_digits", dialog.get_value("card_last_four_digits"))

  frm.set_value("epay_transaction_number", dialog.get_value("epay_transaction_number"))
  frm.set_value("epay_bank_name", dialog.get_value("epay_bank_name"))
  frm.set_value("epay_bank_date", dialog.get_value("epay_bank_date"))
  frm.set_value("organization_name", dialog.get_value("organization_name"))

  frm.set_value("billing_date", frappe.datetime.now_date());
  frm.set_value("payment_collected_by", frappe.session.user)
  frm.dirty()
}

function generate_final_approval(frm) {
  return `
      <div class="row">
        <div class="col-md-12">
        <hr>
          <h5>Final Approval</h5>
          <div class="row mt-3">
            <div class="col-md-3">
              <label>Reconnection Date</label>
              <input style="background-color: #f3f3f3;" type="date" class="form-control" value="${frappe.datetime.nowdate()
    }" readonly>
            </div>
          </div>
        </div>
      </div>
  `;
}

async function generate_workflow_action_buttons(frm, dialog) {
  try {
    let response = await frappe.call({
      method: "water_tax.utils.workflow.get_action",
      args: {
        doctype: frm.doc.doctype,
        docname: frm.doc.name,
      },
    });
    if (response.message.length > 0) {
      let buttons = frm.doc.workflow_state === "Demand Generated"
        ? `<button type="button" class="workflow-action-button btn btn-primary btn-md mr-2" data-action="Pay">Pay</button>`
        : "";

      response.message.forEach((action) => {
        if (frm.doc.workflow_state !== "Demand Generated" || action !== "Approve") {
          buttons += `<button type="button" class="workflow-action-button btn btn-primary btn-md mr-2" data-action="${action}">${action}</button>`;
        }
      });


      dialog.fields_dict.workflow_action_buttons.$wrapper.html(`
        <div class="row">
          <div class="col-md-12">
            <div class="row">
              <div class="col-12 d-flex justify-content-end">${buttons}</div>
            </div>
          </div>
        </div>
      `);

      // Unbind previous click handlers and bind a new one
      dialog.$wrapper.off("click", ".workflow-action-button").on("click", ".workflow-action-button", async function () {
        const action = $(this).data("action");

        // Common save function for document verfied state
        async function handle_save_if_document_verified() {
          if (frm.doc.workflow_state === "Document Verified") {
            save_demand_details(frm, dialog);
            save_water_connection_details(frm, dialog);
            if (cur_frm.is_dirty()) {
              await cur_frm.save();
            }
          }
        }
        // Common save function for Site verfied state
        async function handle_save_if_site_verified() {
          if (frm.doc.workflow_state === "Demand Generated") {
            save_payment_details(frm, dialog);
            if (cur_frm.is_dirty()) {
              await cur_frm.save();
            }
          }
        }
        try {

          if (action === "Pay") {
            frappe.confirm(
              "Do you want to mark this payment as collected?",
              async function () {
                await handle_save_if_site_verified();
                await update_workflow_status(frm, dialog, "Approve", "Water Reconnection Payment has been collected for your Application " + frm.doc.name);
                dialog.hide();

              let url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.page.water_duplicate_rece.water_duplicate_rece.duplicate_receipt_pdf");
              fetch(url, {
                  method: 'POST',
                  headers: {
                      'Content-Type': 'application/json',
                      'X-Frappe-CSRF-Token': frappe.csrf_token
                  },
                  body: JSON.stringify({
                      document_ids: frm.doc.name,
                      receipt_type:'Reconnection',
                      office_copy: true,
                  })
              })
              .then(response => response.blob())  
              .then(blob => {
                  let filename = "Reconnection-Payment-Receipt"; 
                  let file_name = `${filename}.pdf`;  
                  
                  let link = document.createElement('a');
                  link.href = window.URL.createObjectURL(blob);
                  link.download = file_name;  
                  link.click();  
              })
              .catch(error => {
                  console.error("Error generating PDF:", error);  
              });
              

                dialog.hide();
                setTimeout(function() {
                  window.location.href = '/app/water-charges';
                }, 2000);

              });
          } else if (action === "Reject") {
            const rejectDialog = new frappe.ui.Dialog({
              title: "Reason for Rejection",
              fields: [
                {
                  fieldname: "reason",
                  label: "Reason",
                  fieldtype: "Select",
                  reqd:1,
                  options: [
                    "",
                    "Improper Documents",
                    "Attachment Missed",
                    "Wrong Information",
                  ],
                },
              ],
              primary_action_label: "Submit",
              primary_action: async function () {
                frappe.confirm(
                  `Are you sure you want to reject this application ${frm.doc.name}?`,
                  async function () {
                    await update_workflow_status(frm, dialog, action, get_action_message(action, frm));
                    dialog.hide();
                    rejectDialog.hide();
                  }
                );
              },
            });
            rejectDialog.show();
          } else  if((frm.doc.workflow_state === "Payment Collected" && action === "Approve") && 
                        (frm.doc.cheque == 1 && frm.doc.cheque_approved == 0)) {
                        frappe.msgprint(__("The cheque has not been approved yet. Please note that it is still pending and requires further action."));
          }else{
            frappe.confirm(
              `Are you sure you want to ${action} this request`,
              async function () {
                await handle_save_if_document_verified();
                await update_workflow_status(frm, dialog, action, get_action_message(action, frm));
                dialog.hide();
              },
              function () {
                // Optional: Add a callback for the cancel action, if necessary.
                frappe.msgprint({
                  title: __("Action Cancelled"),
                  indicator: "orange",
                  message: __("The action has been cancelled."),
                });
              }
            );
          }
          
        } catch (error) {
          frappe.msgprint({ title: __("Error"), indicator: "red", message: __("An error occurred during the process. Please try again.") });
        }
      });
    }
  } catch (err) {
    frappe.msgprint({ title: __("Error"), indicator: "red", message: __("Unable to fetch actions. Please try again later.") });
  }
}

// Helper function to handle workflow status update
async function update_workflow_status(frm, dialog, action, message) {
  let result = await frappe.call({
    method: "water_tax.utils.workflow.update_document_status",
    args: {
      doctype: frm.doc.doctype,
      doc_name: frm.doc.name,
      action: action,
      attachment: dialog.get_field("attachment_type").get_value(),
      remarks: dialog.get_value("reason") ? (dialog.get_value("reason") + " - " + dialog.get_value("remarks")) : dialog.get_value("remarks")
    },
  });
  if (!result.exc) {
    frappe.msgprint({
      message: message,
      primary_action: {
        label: __('OK'),
        action: function () {
          window.location.href = '/app/water-charges';
        }
      }
    });
  }
}

// Function to generate a message based on the action
function get_action_message(action, frm) {
  let message = "";
  if (action === "Approve") {
    if (frm.doc.workflow_state === "Pending") {
      message = "Your Application " + frm.doc.name + " has been approved on level-1 and moved to level-2.";
    } else if (frm.doc.workflow_state === "Document Verified") {
      message = "A New Connection Demand has been generated for your Application " + frm.doc.name + ". Please clear your Demand Amount to proceed further.";
    } else if (frm.doc.workflow_state === "Demand Generated") {
      message = "Payment Collection has been successfully completed";
    } else if (frm.doc.workflow_state === "Returned") {
      message = "Your Application " + frm.doc.name + " has been approved and moved to level-2.";
    } else if (frm.doc.workflow_state === "Returned L2") {
      message = "A New Connection Demand has been generated for your Application " + frm.doc.name + ". Please clear your Demand Amount to proceed further.";
    }
  } else if (action === "Reject") {
    if (frm.doc.workflow_state === "Pending") {
      message = "Your Application " + frm.doc.name + " has been Rejected on document verification.";
    } else if (frm.doc.workflow_state === "Document Verified") {
      message = "Your Application " + frm.doc.name + " has been Rejected on Site verification.";
    } else {
      message = "Already Rejected";
    }
  } else if (action === "Return") {
    if (frm.doc.workflow_state === "Pending") {
      message = "Your application " + frm.doc.name + " has been returned due to issues in document verification. Please re-submit your application within 7 days to avoid rejection.";
    } else if (frm.doc.workflow_state === "Document Verified") {
      message = "Your application " + frm.doc.name + " has been returned due to issues in Site-verification. Please re-submit your application within 7 days to avoid rejection.";
    } else if (frm.doc.workflow_state === "Demand Generated") {
      message = "Your application " + frm.doc.name + " has been returned due to issues in Site-verification. Please re-submit your application within 7 days to avoid rejection.";
    } else {
      message = "Already Returned";
    }
  }
  return message;
}



frappe.ui.form.on("Water Applicant Details", {
  onload: function (frm) {
    
    frm.set_df_property('water_id', 'hidden', 0);

  },
})