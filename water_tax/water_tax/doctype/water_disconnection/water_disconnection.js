// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Disconnection", {
  onload(frm) {
    //render preview button and terms and condition
    render_html_fields(frm);
  },
  onload_post_render: function (frm) {
    //render approval dialog
    open_application_details_model(frm);
  },
  refresh(frm) {
    frm.disable_save();
    if (frm.is_new()) {
      frm.page.set_title("Apply for Disconnection")
      if (frm.doc.water_connection_id) {
        get_water_connection_details(frm)
      }
    }
    if (!frm.doc.__islocal) {
      frm.set_df_property("preview_button", "hidden", 1);
    }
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
  },
  due_cash: function(frm) {
    if (frm.doc.due_cash) {
        frm.set_value('due_cheque', 0);
    }
  },

  due_cheque: function(frm) {
    if (frm.doc.due_cheque) {
        frm.set_value('due_cash', 0);
    }
  },
});


function render_html_fields(frm) {
  var ispay = false;
  //pay dues button
  var pay_due_html = `
  <div style="text-align: left; margin-top: 1.2rem;">
    <button type="button" class="btn btn-primary pay_dues-btn" style="
      width: 120px;
      height: 34.64px;
      border-radius: 4px;
    ">Pay Dues</button>
  </div>`;
  frm.fields_dict.pay_dues_html.$wrapper.html(pay_due_html);
  $('.pay_dues-btn').on('click', function () {
    const confirmationDialog = new frappe.ui.Dialog({
        title: 'Confirm Payment',
        fields: [
            {
                fieldname: 'confirmation_message',
                fieldtype: 'HTML',
                options: `
                    <div style="text-align: center; font-size: 21px; color: var(--primary); margin-bottom: 20px;">
                        Do you want to Confirm Payment?
                    </div>
                `
            }
        ]
    });
    const customButtonsHTML = `
        <div style="display: flex; justify-content: center; gap: 20px; margin-top: 20px;">
            <button class="btn btn-secondary btn-no" style="width: 177px; height: 40px;">No</button>
            <button class="btn btn-primary btn-yes" style="width: 177px; height: 40px;">Yes</button>
        </div>
    `;
    confirmationDialog.$wrapper.find('.modal-body').append(customButtonsHTML);

    confirmationDialog.$wrapper.find('.btn-no').on('click', function () {
        confirmationDialog.hide();
    });

    confirmationDialog.$wrapper.find('.btn-yes').on('click', function () {
        if (ispay) {
            return;
        }
        let payment_methods_selected = frm.doc.due_cash || frm.doc.due_cheque;
        if (!payment_methods_selected) {
            frappe.msgprint({
                title: __('Validation Error'),
                message: __('Please select at least one payment method (Cash, Cheque).'),
                indicator: 'red'
            });
            confirmationDialog.hide();
            ispay = false;
            return;
        }
        else if (frm.doc.due_cheque == 1) {
          if (!frm.doc.due_cheque_issue_date || !frm.doc.due_cheque_number || 
              !frm.doc.due_account_holder_name || !frm.doc.due_bank_name) {
              frappe.msgprint({
                  title: __("Cheque Details"),
                  indicator: "red",
                  message: __("Please fill in all the mandatory details to proceed with the cheque payment."),
              });
              confirmationDialog.hide();
              frappe.validated = false;
              return;
          }
      }
        ispay = true;
        search_water_connections(frm);
        ispay = false;
        confirmationDialog.hide();
        
    });
    confirmationDialog.show();
});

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
      else if(frm.doc.total_due > 0 && frm.doc.disconnection_type == "Permanent") {
        frappe.msgprint({
          title: __("Payment Dues"),
          indicator: "red",
          message: __("Kindly settle the dues to proceed water disconnection."),
        });
        return;
      }
      else if(frm.doc.total_due > 0 && frm.doc.disconnection_type == "Temporary") {
        frappe.confirm(
          `Are you sure you want to disconnect this application without paying the dues?`,
          function () {
            render_preview_popup(frm);
          }
        );
      }
      else {
        render_preview_popup(frm);
      }
    });

  //terms and codition
  var htmlTermElement = frm.get_field("html_term");
  if (htmlTermElement) {
    var isNewForm = frm.is_new(); //form is new so default it will unchecked otherwise checked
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
      } else {
        frm.termsChecked = this.checked;
      }
    });
  }
}

function get_water_connection_details(frm) {
  frappe
    .call({
      method: "water_tax.api.water_connection.get_connections",
      args: {
        water_connection: frm.doc.water_connection_id,
      },
    })
    .then((resp) => {
      if (resp.message) {
        resp?.message?.map((row) => {
          row?.details_of_applicant?.map((item) => {
            frm.set_value("consumer_name", item.applicant_name_english);
            frm.set_value("samagra_id", water_tax.mask_data(item.samagra_id));
            frm.set_value("adhaar_number", water_tax.mask_data(item.aadhar_number));
            frm.set_value("mobile_number", item.mobile_number);
            frm.set_value("email_id", item.email_id);
          });
          frm.set_value("ulb", row.ulb);
          frm.set_value("old_water_id", row.old_water_id);
          frm.set_value("address", row.house_no_english + "-" + row.locality_english);
          frm.set_value("zone", row.zone);
          frm.set_value("ward", row.ward);
          frm.set_value("colony", row.colony);

          frm.set_value("property_id", row.property);
          frm.set_value("connection_type", row.connection_type);
          frm.set_value("billing_type", row.billing_type);
          frm.set_value("connection_usage_type", row.water_usage_type);
          frm.set_value("connection_usage_sub_type", row.water_usage_sub_type);
          frm.set_value("connection_size", row.connection_size);

          if (row.ulb)
            frm.set_df_property("ulb", "read_only", 1);

          frm.refresh_field([
            "consumer_name",
            "address",
            "zone",
            "ward",
            "colony",
            "ulb",
            "connection_type",
            "billing_type",
            "connection_usage_type",
            "connection_usage_sub_type",
            "connection_size",
            "samagra_id",
            "adhaar_number",
            "email_id",
            "mobile_number",
          ]);
          calculate_total_dues(frm)
        });
      }
    });
}

function calculate_total_dues(frm) {
  frappe.call({
    method: "tax_amount",
    doc: frm.doc,
  }).then(resp => {
      frm.refresh_fields()
  })
}

//render preview popup
let render_preview_popup = function (frm) {
  let d = new frappe.ui.Dialog({
    title: "Preview",

    fields: [
      {
        label: "Water Connection ID",
        fieldname: "water_connection_id",
        fieldtype: "HTML",
        options: render_water_disconnection_id(frm),
      },
      {
        label: "Owner Details",
        fieldname: "owner_details",
        fieldtype: "HTML",
        options: render_owner_details(frm),
      },
      {
        label: "Disconnection Details",
        fieldname: "disconnection_details",
        fieldtype: "HTML",
        options: render_water_disconnection_details(frm),
      },
      {
        label: "Dues Detail",
        fieldname: "dues_detail",
        fieldtype: "HTML",
        options: render_water_dues_details(frm),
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
        "Are you sure you want to submit this application?", 
        function () {
          frm.call({
            method: "save_water_disconnection",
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
          frappe.msgprint({
            title: __("Action Cancelled"),
            indicator: "orange",
            message: __("The submission has been cancelled."),
          });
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

let render_water_disconnection_id = (frm) => {
  return `
    <div class="frappe-control">
      <div class="form-section">
        <h5 class="form-section-heading">Water Connection ID: ${frm.doc.water_connection_id || ""}</h5>
      </div>
    </div>`;
};

let render_owner_details = (frm) => {
  return `<div class="frappe-control">
    <div class="form-section">
      <h5 style="form-section-heading"> ${frm.doc.property_id ? "Applied By: Property ID" : ""}
      <h5 style="form-section-heading"> ${frm.doc.rental_id ? "Applied By: Rental ID" : ""}
      <h5 style="form-section-heading"> ${!frm.doc.property_id && !frm.doc.rental_id ? "Applied By: Without Property ID/Rental ID" : ""}
      <h5 class="form-section-heading">Owner Details</h5>
      <div class="row">
        ${render_details_fields(frm, "ulb", "ULB Code")}
        ${render_details_fields(
      frm,
      "water_connection_id",
      "Water Connection ID"
    )}
        ${render_details_fields(frm, "property_id", "Property ID")}
        ${render_details_fields(frm, "old_water_id", "Old Water ID")}
      </div>
      <div class="row">
        ${render_details_fields(frm, "consumer_name", "Consumer Name")}
        ${render_details_fields(frm, "address", "Address")}
        ${render_details_fields(frm, "zone", "Zone")}
        ${render_details_fields(frm, "ward", "Ward")}
      </div>
      <div class="row">
        ${render_details_fields(frm, "colony", "Colony")}
        ${render_details_fields(frm, "connection_type", "Connection Type")}
        ${render_details_fields(
      frm,
      "connection_usage_type",
      "Connection Usage Type"
    )}
        ${render_details_fields(
      frm,
      "connection_usage_sub_type",
      "Connection Usage Sub Type"
    )}
      </div>
      <div class="row">
        ${render_details_fields(frm, "connection_size", "Connection Size")}
        ${render_details_fields(frm, "samagra_id", "Samagra ID")}
        ${render_details_fields(frm, "adhaar_number", "Aadhar Number")}
        ${render_details_fields(frm, "email_id", "Email ID")}
      </div>
      <div class="row">
        ${render_details_fields(frm, "mobile_number", "Mobile Number")}
      </div>
    </div>
  </div>`;
};

let render_details_fields = (frm, field_name, label) => {
  return `<div class="col-md-3 mb-3">
    <label class="control-label">${label}</label>
    <input type="text" class="form-control" readonly value="${frm.doc[field_name] || ""}"/>
  </div>`;
};

let render_water_disconnection_details = (frm) => {
  console.log("I am Here")
  return `<div class="frappe-control">
    <div class="form-section">
      <h5 class="form-section-heading">Disconnection Detail and Charges</h5>
      <div class="row">
        ${render_disconnection_fields(
          frm,
          "disconnection_type",
          "Disconnection Type"
        )}
      </div>
    </div>
  </div>`;
};

let render_water_dues_details = (frm) => {
  return `<div class="frappe-control">
    <div class="form-section">
      <h5 class="form-section-heading">Dues Details</h5>
      <div class="row">
        <div class="col-md-3 mb-3">
          <label class="control-label">Total Dues</label>
          <input type="text" class="form-control" readonly value="${frm.doc.total_due || 0.00}"/>
        </div>
      </div>
    </div>
  </div>`;
};

let render_attachment = (frm) => {
  return `<div class="frappe-control">
    <div class="form-section">
      <h5 class="form-section-heading">Attachment</h5>
      <div class="row">
        ${render_attachment_fields(frm, "attach_receipt", "Attach Receipt")}
        ${render_attachment_fields(frm, "receipt_description", "Description")}
        ${render_attachment_fields(frm, "other", "Other")}
        ${render_attachment_fields(frm, "other_description", "Description")}
      </div>
    </div>
  </div>`;
};

let render_disconnection_fields = (frm, field_name, label) => {
  return `<div class="col-md-3 mb-3">
    <label class="control-label">${label}</label>
    <input type="text" class="form-control" readonly value="${frm.doc[field_name] || ""}"/>
  </div>`;
};

let render_attachment_fields = (frm, field_name, label) => {
  
  return frm.doc[field_name] ? `
    <div class="col-md-3 mb-3">
        <label class="control-label">Other Description</label>
        <input type="text" class="form-control" readonly value="${frm.doc[field_name]}" />
    </div>` : "";

};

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
            "water_tax.water_tax.doctype.water_disconnection.water_disconnection.save_approval_attachments",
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
  if (frm.doc.__islocal) {
    return;
  }
  let dialog = new frappe.ui.Dialog({
    title: "Action Item Details",
    static: true,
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
      //charges (action tab)
      {
        fieldname: "sb4",
        label: "Charges",
        fieldtype: "Section Break",
        hidden: true,
      },
      {
        fieldname: "disconnection_charges",
        label: "Disconnection Charges",
        fieldtype: "Float",
      },

      {
        fieldname: "total_charges",
        label: "Total Charges",
        fieldtype: "Float",
        read_only:1,
      },

      {
        fieldname: "cb1",
        fieldtype: "Column Break",
      },
      {
        fieldname: "other_charges",
        label: "Other Charges",
        fieldtype: "Float",
      },


      // Mode of Payment (action tab)
      {
        fieldname: 'sb5',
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
      //total payable amount (action tab)
      {
        fieldname: "sb6",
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
        fieldname: "cb2",
        fieldtype: "Column Break",
      },
      //attchment and remark section(action tab)
      {
        fieldname: 'sb8',
        fieldtype: 'Section Break',
        hidden: true
      },
      {
        fieldname: 'remarks',
        label: 'Remarks',
        fieldtype: 'Small Text',
        reqd: true
      },
      {
        fieldname: 'sb9',
        fieldtype: 'Section Break',
        hidden: true
      },
      {
        fieldname: 'attachment_type',
        label: 'Attachment',
        fieldtype: 'Attach',
        reqd: true,
      },
      //action buttons (action tab)
      {
        fieldname: 'sb10',
        fieldtype: 'Section Break',
        hidden: true
      },
      {
        fieldname: 'workflow_action_buttons',
        fieldtype: 'HTML',
      },
    ],
    size: "extra-large",
  });

  function updateTotalCharges() {
    const fields = [
       "disconnection_charges",  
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
      "disconnection_charges",  
       "other_charges",
    ];

    fieldsToWatch.forEach((fieldname) => {
      dialog.fields_dict[fieldname].$input.on('change', function () {
        updateTotalCharges(); // Recalculate total when any field is updated
      });
    });
    
  }



  mode_of_payment_validation(frm, dialog);
  dialog.show();
  updateTotalCharges();


  dialog.$wrapper.on('click', '.btn-group-custom .btn', function () {
    dialog.$wrapper.find('.btn-group-custom .btn').removeClass('active');
    $(this).addClass('active');

    let target = $(this).data('target');
    let sections = ['sb1', 'sb2', 'sb3', 'sb4', 'sb5', 'sb6', 'sb8', 'sb9', 'sb10'];

    sections.forEach(section => {
      if (target === 'sb1') {
        // Show sb1 and hide the rest
        dialog.fields_dict[section].df.hidden = (section !== 'sb1');
      } else if (target === 'sb2') {
        // Show sb2 and hide the rest
        dialog.fields_dict[section].df.hidden = (section !== 'sb2');
      } else if (target === 'sb3') {
        // Show sb3 and hide sb1, sb2
        dialog.fields_dict[section].df.hidden = (section === 'sb1' || section === 'sb2');
        if (frm.doc.workflow_state === "Pending") {
          dialog.fields_dict["sb4"].df.hidden = false;
        } else {
          dialog.fields_dict["sb4"].df.hidden = true;
        }
        if (frm.doc.workflow_state === "Document Verified") {
          dialog.fields_dict["sb5"].df.hidden = false;
          dialog.fields_dict["sb6"].df.hidden = false;
          dialog.fields_dict.total_payable_amount.set_value(frm.doc.disconnection_charges + frm.doc.other_charges);
          dialog.fields_dict.total_payable_amount.refresh();
        } else {
          dialog.fields_dict["sb5"].df.hidden = true;
          dialog.fields_dict["sb6"].df.hidden = true;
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
    if (target === 'sb3' || frm.doc.workflow_state == "Approved") {
      generate_workflow_action_buttons(frm, dialog)
    }
  });

  // Initially show the active section
  dialog.$wrapper.find('.section.active').addClass('active');



   //dialog wrapper for Next button
   dialog.$wrapper.on("click", "#next-button", function () {
    // Get the currently active button (tab)
    const currentBtn = $(".btn-group-custom .btn.active");
    let currentTarget = currentBtn.data("target");
    const sections = ['sb1', 'sb2', 'sb3', 'sb4', 'sb5', 'sb6', 'sb8', 'sb9', 'sb10'];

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
             
            // Show sb3 and hide sb1, sb2
            dialog.fields_dict[section].df.hidden = (section === 'sb1' || section === 'sb2');
            if (frm.doc.workflow_state === "Pending") {
              dialog.fields_dict["sb4"].df.hidden = false;
            } else {
              dialog.fields_dict["sb4"].df.hidden = true;
            }    
           
            // Apply the workflow logic for sb4, sb5, sb10 based on workflow_state
            if (frm.doc.workflow_state === "Document Verified") {
                dialog.fields_dict["sb5"].df.hidden = false;
                dialog.fields_dict["sb6"].df.hidden = false;
                dialog.fields_dict.total_payable_amount.set_value(frm.doc.disconnection_charges + frm.doc.other_charges);
                dialog.fields_dict.total_payable_amount.refresh();
            }  else {
                dialog.fields_dict["sb5"].df.hidden = true;
                dialog.fields_dict["sb6"].df.hidden = true;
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

             
              dialog.fields_dict["sb8"].df.hidden = false;
              dialog.fields_dict["sb9"].df.hidden = false;
              dialog.fields_dict["sb10"].df.hidden = false;
    
              // Refresh fields to reflect the visibility changes
              dialog.get_field("sb3").refresh();
              dialog.get_field("sb4").refresh();
              dialog.get_field("sb6").refresh();
              dialog.get_field("sb5").refresh();
              dialog.get_field("sb10").refresh();
              dialog.get_field("sb8").refresh();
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

function mode_of_payment_validation(frm, dialog) {
  dialog.fields_dict['cash'].df.onchange = () => {
    if (dialog.get_value('cash')) {
      dialog.set_value('cheque', 0);
      //dialog.set_value('pos', 0);
      //dialog.set_value('upi', 0);
    }
  };

  dialog.fields_dict['cheque'].df.onchange = () => {
    if (dialog.get_value('cheque')) {
      dialog.set_value('cash', 0);
      //dialog.set_value('pos', 0);
      //dialog.set_value('upi', 0);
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
    status = "Level-1 - Demand Generation";
  }
  else if (frm.doc.workflow_state === "Document Verified") {
    status = "Level-2 - Payment Collection";
  }
  else if (frm.doc.workflow_state === "Payment Collected") {
    status = "Level-3 - Final Approval";
  }
  else if (frm.doc.workflow_state === "Approved") {
    status = "Approved";
  }
  return status;
}

function generate_application_details_html(frm) {
  if(frm.doc.property_id) {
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
							<label>City / ULB Name</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb_name || ""
    }" readonly>
						</div>
            <div class="col-md-3">
							<label>Applied By</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.applied_by || ""
    }" readonly>
						</div>
					</div>
				</div>
			</div>
      <hr>
			<div class="row">
				<div class="col-md-12">
					<h5 class="mb-3">Details Of Applicant</h5>
					<div class="row">
						<div class="col-md-3">
							<label>ULB Code<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb || ""
    }" readonly>
						</div>
						<div class="col-md-3">
							<label>Water Connection ID<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.water_connection_id || ""
    }" readonly>
						</div>
						<div class="col-md-3">
							<label>Property ID</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.property_id || ""
    }" readonly>
						</div>
						<div class="col-md-3">
							<label>Old Water ID</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.old_water_id || ""
    }" readonly>
						</div>
					</div>
					<div class="row mt-3">
						<div class="col-md-3">
							<label>Consumer Name<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.consumer_name || ""
    }" readonly>
						</div>
						<div class="col-md-3">
							<label>Address<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.address || ""
    }" readonly>
						</div>
            <div class="col-md-3">
							<label>Ward<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ward || ""
    }" readonly>
						</div>
            <div class="col-md-3">
							<label>Meter Number</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.meter_number || ""
    }" readonly>
						</div>
            
					</div>
          <div class="row mt-3">
						<div class="col-md-3">
							<label>Zone<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.zone || ""
    }" readonly>
						</div>
						<div class="col-md-3">
							<label>Colony<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.colony_name || ""
    }" readonly>
						</div>
						<div class="col-md-3">
							<label>Connection Type<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_type || ""
    }" readonly>
						</div>
            <div class="col-md-3">
							<label>Connection Usage Type<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_usage_type || ""
    }" readonly>
						</div>
					</div>
          <div class="row mt-3">
						<div class="col-md-3">
							<label>Connection Usage Sub Type<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_usage_sub_type || ""
    }" readonly>
						</div>
						<div class="col-md-3">
							<label>Connection Size<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_size || ""
    }" readonly>
						</div>
						<div class="col-md-3">
							<label>Samagra ID</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.samagra_id || ""
    }" readonly>
						</div>
            <div class="col-md-3">
							<label>Adhaar Number</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.adhaar_number || ""
    }" readonly>
						</div>
					</div>
          <div class="row mt-3">
						<div class="col-md-3">
							<label>Email ID</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.email_id || ""
    }" readonly>
						</div>
						<div class="col-md-3">
							<label>Mobile Number</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.mobile_number || ""
    }" readonly>
						</div>
					</div>
				</div>
			</div>
      <hr>
      <div class="row">
				<div class="col-md-12">
					<h5 class="mb-3">Disconnection Detail</h5>
					<div class="row">
						<div class="col-md-3">
							<label>Disconnection Type<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.disconnection_type || ""
    }" readonly>
						</div>
					</div>
				</div>
			</div>
      <hr>
      <div class="row">
				<div class="col-md-12">
					<h5 class="mb-3">Dues Detail</h5>
					<div class="row">
						<div class="col-md-3">
							<label>Total Dues<span style="color: red;">*</span></label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.total_due || 0.0
    }" readonly>
						</div>
					</div>
				</div>
			</div>
	`;
  return application_details_html;

  }else if (frm.doc.rental_id) {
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
            <label>City / ULB Name</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb_name || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Applied By</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.applied_by || ""
    }" readonly>
          </div>
        </div>
      </div>
    </div>
    <hr>
    <div class="row">
      <div class="col-md-12">
        <h5 class="mb-3">Details Of Applicant</h5>
        <div class="row">
          <div class="col-md-3">
            <label>ULB Code<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Water Connection ID<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.water_connection_id || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Old Water ID</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.old_water_id || ""
  }" readonly>
          </div>
           <div class="col-md-3">
            <label>Meter Number</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.meter_number || ""
  }" readonly>
          </div>
        </div>
        <div class="row mt-3">
          <div class="col-md-3">
            <label>Rental ID</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.rental_id || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Consumer Name<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.consumer_name || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Address<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.address || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Ward<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ward || ""
  }" readonly>
          </div>
          
        </div>
        <div class="row mt-3">
          <div class="col-md-3">
            <label>Zone<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.zone || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Colony<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.colony_name || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Connection Type<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_type || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Connection Usage Type<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_usage_type || ""
  }" readonly>
          </div>
        </div>
        <div class="row mt-3">
          <div class="col-md-3">
            <label>Connection Usage Sub Type<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_usage_sub_type || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Connection Size<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_size || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Samagra ID</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.samagra_id || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Adhaar Number</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.adhaar_number || ""
  }" readonly>
          </div>
        </div>
        <div class="row mt-3">
          <div class="col-md-3">
            <label>Email ID</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.email_id || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Mobile Number</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.mobile_number || ""
  }" readonly>
          </div>
        </div>
      </div>
    </div>
    <hr>
    <div class="row">
      <div class="col-md-12">
        <h5 class="mb-3">Disconnection Detail</h5>
        <div class="row">
          <div class="col-md-3">
            <label>Disconnection Type<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.disconnection_type || ""
  }" readonly>
          </div>
        </div>
      </div>
    </div>
    <hr>
    <div class="row">
      <div class="col-md-12">
        <h5 class="mb-3">Dues Detail</h5>
        <div class="row">
          <div class="col-md-3">
            <label>Total Dues<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.total_due || 0.0
  }" readonly>
          </div>
        </div>
      </div>
    </div>
`;
return application_details_html;
  }else {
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
            <label>City / ULB Name</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb_name || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Applied By</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.applied_by || ""
    }" readonly>
          </div>
        </div>
      </div>
    </div>
    <hr>
    <div class="row">
      <div class="col-md-12">
        <h5 class="mb-3">Details Of Applicant</h5>
        <div class="row">
          <div class="col-md-3">
            <label>ULB Code<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Water Connection ID<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.water_connection_id || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Old Water ID</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.old_water_id || ""
  }" readonly>
          </div>
           <div class="col-md-3">
            <label>Meter Number</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.meter_number || ""
  }" readonly>
          </div>
        </div>
        <div class="row mt-3">
          <div class="col-md-3">
            <label>Consumer Name<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.consumer_name || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Address<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.address || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Ward<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ward || ""
  }" readonly>
          </div>
           <div class="col-md-3">
            <label>Email ID</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.email_id || ""
  }" readonly>
          </div>
          
        </div>
        <div class="row mt-3">
          <div class="col-md-3">
            <label>Zone<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.zone || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Colony<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.colony_name || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Connection Type<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_type || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Connection Usage Type<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_usage_type || ""
  }" readonly>
          </div>
        </div>
        <div class="row mt-3">
          <div class="col-md-3">
            <label>Connection Usage Sub Type<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_usage_sub_type || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Connection Size<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_size || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Samagra ID</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.samagra_id || ""
  }" readonly>
          </div>
          <div class="col-md-3">
            <label>Adhaar Number</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.adhaar_number || ""
  }" readonly>
          </div>
        </div>
        <div class="row mt-3">
          <div class="col-md-3">
            <label>Mobile Number</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.mobile_number || ""
  }" readonly>
          </div>
        </div>
      </div>
    </div>
    <hr>
    <div class="row">
      <div class="col-md-12">
        <h5 class="mb-3">Disconnection Detail</h5>
        <div class="row">
          <div class="col-md-3">
            <label>Disconnection Type<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.disconnection_type || ""
  }" readonly>
          </div>
        </div>
      </div>
    </div>
    <hr>
    <div class="row">
      <div class="col-md-12">
        <h5 class="mb-3">Dues Detail</h5>
        <div class="row">
          <div class="col-md-3">
            <label>Total Dues<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.total_due || 0.0
  }" readonly>
          </div>
        </div>
      </div>
    </div>
`;
return application_details_html;
  }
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
							<label>City / ULB Name</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb_name || ""
    }" readonly>
						</div>
						<div class="col-md-3">
							<label>Applied By</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.applied_by || ""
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
              ${generate_attchments_rows(frm)}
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

function generatePaymentReceiptLink(doc) {
  return frappe.urllib.get_full_url(
    `/api/method/water_tax.water_tax.page.water_duplicate_rece.water_duplicate_rece.duplicate_receipt_pdf?document_ids=${encodeURIComponent(doc.name)}&receipt_type=Disconnection&office_copy=true`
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

function generate_attchments_rows(frm) {
  var rows = "";
  var attachments = [
    {
      attachment_type: "Attach Receipt",
      attachment: frm.doc.attach_receipt,
      description: frm.doc.receipt_description,
    },
    {
      attachment_type: "Other",
      attachment: frm.doc.other,
      description: frm.doc.other_description,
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

function generate_workflow_rows(frm) {
  var approval_attachment = frm.doc.approval_attachment || [];
  var rows = "";
  approval_attachment.forEach(function (item) {
    var approval_attachment = item.attachment
      ? `<a href="${item.attachment}" target="_blank" style="color:blue">View/Download</h5></a>`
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
  let actionflowHtml = `
        <div class="row mb-3">
          <div class="col-md-12">
            <div class="row">
              <div class="col-md-3">
                <label>Application Number</label>
                <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.name || ""
    }" readonly>
              </div>
              <div class="col-md-3">
                <label>City / ULB Name</label>
                <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb_name || ""
    }" readonly>
              </div>
              <div class="col-md-3">
                <label>Applied By</label>
                <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.applied_by || ""
    }" readonly>
              </div>
            </div>
          </div>
        </div>
    `;
  if (frm.doc.workflow_state === "Document Verified") {
    actionflowHtml += disconnection_charges(frm);

    let total_charges =
      frm.doc.disconnection_charges +
      frm.doc.other_charges;

    frm.set_value("total_charges", total_charges);

    actionflowHtml += charges_calculation(frm, frm.doc.total_charges);
  }
  else if (frm.doc.workflow_state === "Payment Collected") {
    actionflowHtml += generate_final_approval(frm);
  }
  return actionflowHtml;
}

function disconnection_charges(frm) {
  return ` 
    <div class="row">
        <div class="col-md-12">
        <hr>
            <h5>Charges</h5>
            <div class="row mt-3">
                <div class="col-md-3">
                    <label>Disconnection Charges</label>
                    <input style="background-color: #f3f3f3;" type="number" class="form-control" id="security_deposit" value="${frm.doc.disconnection_charges || 0.0
    }" readonly>
                </div>
                <div class="col-md-3">
                    <label>Other Charges</label>
                    <input style="background-color: #f3f3f3;" type="number" step="0.01" class="form-control" id="new_connection_charges" value="${frm.doc.other_charges || 0.0
    }" readonly>
                </div>
            </div>
        </div>
    </div>
<hr>`;
}


function charges_calculation(frm, total_charges) {
  return `<div class="row mt-3">
                <div class="col-md-6">
                    <label>Total Charges</label>
                    <input style="background-color: #f3f3f3;" type="text" class="form-control" id="totalPayableAmount" value="${total_charges}" readonly>
                </div>
            </div>`;
}

function save_charges_details(frm, dialog) {
  const disconnection_charges = dialog.get_value("disconnection_charges") || 0.00;
  const other_charges = dialog.get_value("other_charges") || 0.00;
  frm.set_value("disconnection_charges", disconnection_charges);
  frm.set_value("other_charges", other_charges);
  frm.set_value("total_charges",disconnection_charges+other_charges);
  frm.dirty()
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
              <label>Disconnection Date</label>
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
      args: { doctype: frm.doc.doctype, docname: frm.doc.name },
    });

    if (response.message.length > 0 || frm.doc.workflow_state === "Approved") {
      let buttons = frm.doc.workflow_state === "Document Verified"
        ? `<button type="button" class="workflow-action-button btn btn-primary btn-md mr-2" data-action="Pay">Pay</button>`
        : "";

      response.message.forEach((action) => {
        if (frm.doc.workflow_state !== "Document Verified" || action !== "Approve") {
          buttons += `<button type="button" class="workflow-action-button btn btn-primary btn-md mr-2" data-action="${action}">${action}</button>`;
        }
      });

      if(frm.doc.workflow_state === "Approved") {
        var label = ""
        if (frm.doc.is_digitally_signed == 1 && frm.doc.esigned_cerificate_url){
          label = "Signed"
        }
        buttons += `<button type="button" class="go-to-water-charges btn btn-primary btn-md mr-2" data-action="preview">Back</button>`
        buttons += `<button type="button" class="certificate-preview btn btn-primary btn-md mr-2" data-action="preview">View ${label} Certificate</button>`;
        if (frm.doc.is_digitally_signed != 1) {
          buttons += `<button type="button" class="certificate-e-sign btn btn-primary btn-md mr-2" data-action="e-sign">Add E-Sign</button>`;
        }
      }

      dialog.fields_dict.workflow_action_buttons.$wrapper.html(`
        <div class="row">
          <div class="col-md-12">
            <div class="row">
              <div class="col-12 d-flex justify-content-end">${buttons}</div>
            </div>
          </div>
        </div>
      `);

      dialog.$wrapper.on("click", ".go-to-water-charges", () => {
        window.location.href = '/app/water-charges';
      });

      dialog.$wrapper.on("click", ".certificate-preview", () => {
        water_tax.get_and_save_certificate(frm)
      });

      dialog.$wrapper.on("click", ".certificate-e-sign", () => {
        if(frm.doc.certificate_url) {
          water_tax.sign_certificate_via_emudra(frm.doc.name, frm.doc.doctype, frm.doc.ulb).then((esigned_certificate) => {
            cur_dialog.hide()
            frm.reload_doc()
          })
        } else {
          water_tax.get_and_save_certificate(frm).then(() => {
            water_tax.sign_certificate_via_emudra(frm.doc.name, frm.doc.doctype, frm.doc.ulb).then((esigned_certificate) => {
              cur_dialog.hide()
              frm.reload_doc()
            })
          })
        }
      });

      // Unbind previous click handlers and bind a new one
      dialog.$wrapper.off("click", ".workflow-action-button").on("click", ".workflow-action-button", async function () {
        const action = $(this).data("action");

        // Common save function for pending state
        async function handle_save_if_pending() {
          if (frm.doc.workflow_state === "Pending") {
            save_charges_details(frm, dialog);
            if (cur_frm.is_dirty()) {
              await cur_frm.save();
            }
          }
        }

        // Common save function for Document Verified state
        async function handle_save_if_document_verified() {
          if (frm.doc.workflow_state === "Document Verified" && action === "Pay") {
            // Save payment details if the action is Pay
            save_payment_details(frm, dialog);
            if (cur_frm.is_dirty()) {
              await cur_frm.save();
            }
          }
        }

        try {
          if (action === "Pay") {
            frappe.confirm("Do you want to mark this payment as collected?", async function () {
              await handle_save_if_document_verified();
              await update_workflow_status(frm, dialog, "Approve", "Water Disconnection Payment has been collected for your Application " + frm.doc.name);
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
                      receipt_type:'Disconnection',
                      office_copy: true,
                  })
              })
              .then(response => response.blob())  
              .then(blob => {
                  let filename = "Disconnection-Payment-Receipt"; 
                  let file_name = `${filename}.pdf`;  
                  
                  let link = document.createElement('a');
                  link.href = window.URL.createObjectURL(blob);
                  link.download = file_name;  
                  link.click();  
              })
              .catch(error => {
                  console.error("Error generating PDF:", error);  
              });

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
          } else  if(((frm.doc.workflow_state === "Pending")) && 
          (frm.doc.due_cheque == 1 && frm.doc.cheque_approved_for_clear_dues == 0)) {
              frappe.msgprint(__("The cheque has not been approved yet. Please note that it is still pending and requires further action."));
          }else  if((frm.doc.workflow_state === "Payment Collected" && action === "Approve") && 
              (frm.doc.cheque == 1 && frm.doc.cheque_approved == 0)) {
                  frappe.msgprint(__("The cheque has not been approved yet. Please note that it is still pending and requires further action."));
          }else {

            frappe.confirm(
              `Are you sure you want to ${action} this request`,
              async function () {
                await handle_save_if_pending();
                await update_workflow_status(frm, dialog, action, get_action_message(action, frm));
                await handle_save_if_document_verified();
                dialog.hide();

                if (frm.doc.workflow_state === "Payment Collected") {
                  water_tax.save_certificate_details(frm).then((r) => {
                    cur_dialog.hide()
                    frm.reload_doc()
                  }); 
                }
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
    let dialog = new frappe.ui.Dialog({
      title: __('Action Completed'),
      fields: [
          {
              fieldtype: 'HTML',
              label: '',
              fieldname: 'message',
              options: message,  // Pass the message here
          }
      ],
      primary_action_label: __('OK'),
      primary_action: function() {
          // Check workflow state
          if (frm.doc.workflow_state === "Payment Collected") {
              dialog.hide();  // Close the dialog if the state is "Payment Collected"

          } else {
              // Redirect to water-charges page
              window.location.href = '/app/water-charges';
          }
      }
  });
  
  // Show the dialog
  dialog.show();
  }
}


// Function to generate a message based on the action
function get_action_message(action, frm) {
  let message = "";
  if (action === "Approve") {
    if (frm.doc.workflow_state === "Pending") {
      message = "Your Application " + frm.doc.name + " has been approved on level-1 and moved to level-2.";
    } else if (frm.doc.workflow_state === "Document Verified") {
      message = "Payment Collection has been successfully completed";
    } else if (frm.doc.workflow_state === "Returned") {
      message = "Your Application " + frm.doc.name + " has been approved on level-1 and moved to level-2.";
    } else if (frm.doc.workflow_state === "Payment Collected") {
      message = "Your Application " + frm.doc.name + " for Disconnection of " + frm.doc.water_connection_id + " (Water ID) has been approved."
    }
  } else if (action === "Reject") {
    if (frm.doc.workflow_state === "Pending") {
      message = "Your Application " + frm.doc.name + " has been Rejected on document verification.";
    } else {
      message = "Already Rejected";
    }
  } else if (action === "Return") {
    if (frm.doc.workflow_state === "Pending") {
      message = "Your application " + frm.doc.name + " has been returned due to some issues in your application. Please re-submit your application within 7 days to avoid rejection.";
    } else if (frm.doc.workflow_state === "Document Verified") {
      message = "Your application " + frm.doc.name + " has been returned due to issues in Site-verification. Please re-submit your application within 7 days to avoid rejection.";
    }
    else {
      mssg = "Already Returned";
    }
  }
  return message;
}

let search_water_connections = (frm) => {
  frappe.call({
      method: "get_water_details_pay",
      doc: frm.doc,
      freeze: true,
      freeze_message: __("Calculating Water Charges..."),
  }).then((r)=> {
    frm.refresh_fields();
    download_due_payment_certificate(frm);
  })
}

function download_due_payment_certificate(frm) {
  let url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.page.water_duplicate_rece.water_duplicate_rece.duplicate_receipt_pdf");
  fetch(url, {
      method: 'POST',
      headers: {
          'Content-Type': 'application/json',
          'X-Frappe-CSRF-Token': frappe.csrf_token
      },
      body: JSON.stringify({
          document_ids: frm.doc.ref_doc,
          receipt_type:'Cashdesk',
          office_copy: true,
      })
  })
  .then(response => response.blob())  
  .then(blob => {
      let filename = "Disconnection-Payment-Due-Receipt"; 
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