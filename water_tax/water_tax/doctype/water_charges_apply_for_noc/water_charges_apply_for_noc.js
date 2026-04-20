// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Charges Apply for NOC", {
  refresh(frm){
    if (!frm.doc.__islocal) {
      frm.set_df_property("preview_button", "hidden", 1);
    }
    frm.disable_save()
    if (frm.is_new()){
      frm.page.set_title("Apply for NOC")
    }
    if (frm.doc.water_connection) {
      frappe.call({
          method: "get_water_details",
          doc: frm.doc,
          freeze: true,
          freeze_message: __("Calculating Water Charges..."),
          callback: function (r) {
            frm.refresh_fields()
          },
      });
  }
  },
  onload_post_render: function (frm) {
    open_application_details_model(frm);
  },
  onload: function (frm) {
   

    // Render preview button and terms and conditions
    render_html_fields(frm);
},
  cash: function(frm) {
    if (frm.doc.cash) {
        frm.set_value('cheque', 0);
        handlePaymentMethodChange(frm, 'cash');
    }
  },

  cheque: function(frm) {
    if (frm.doc.cheque) {
        frm.set_value('cash', 0);
        handlePaymentMethodChange(frm, 'cheque');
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
});

function render_html_fields(frm) {
  var ispay = false;

  var pay_due_html = `
  <div style="text-align: left;">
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
          let payment_methods_selected = frm.doc.cash || frm.doc.cheque;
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
          else if (frm.doc.cheque == 1) {
            if (!frm.doc.cheque_issue_date || !frm.doc.cheque_number || 
                !frm.doc.account_holder_name || !frm.doc.bank_name ||
                /^\s/.test(frm.doc.cheque_issue_date) || /^\s/.test(frm.doc.cheque_number) || 
                /^\s/.test(frm.doc.account_holder_name) || /^\s/.test(frm.doc.bank_name)) {
                frappe.msgprint({
                    title: __("Cheque Details"),
                    indicator: "red",
                    message: __("Please fill in all the mandatory details to proceed with the cheque payment. "),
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
      if (!document.getElementById("terms-checkbox").checked) {
        frappe.msgprint({
          title: __("Missing"),
          indicator: "red",
          message: __("Please agree to the terms and conditions"),
        });
        return;
      }
      else if(!frm.doc.attach_receipt) {
        frappe.msgprint({
          title: __("Attachment"),
          indicator: "red", 
          message: __("Kindly attach the receipt."),
        });
        return;
      }
      else if(frm.doc.total_dues>0) {
        frappe.msgprint({
          title: __("Payment Dues"),
          indicator: "red",
          message: __("Kindly settle the dues to proceed with the NOC application."),
        });
        return;
      }
      else{
        render_preview_popup(frm);
      }
    });

  //terms and codition
  var htmlTermElement = frm.get_field("html_term");
  if (htmlTermElement) {
    htmlTermElement.html(`
        <p>
            <input type="checkbox" id="terms-checkbox" style="margin-right: 10px;"${frm.is_new()==1 ? '' : 'checked disabled'}>
            I agree to the <a href="javascript:void(0);" onclick="window.showDialog()" style="color: blue; text-decoration: underline;">terms and conditions</a> of eNagarpalika.
          </p>
      `);
    document
      .getElementById("terms-checkbox")
      .addEventListener("change", function () {
        frm.termsChecked = this.checked;
      });

    document
      .getElementById("terms-link")
      .addEventListener("click", function () {
        window.showDialog();
      });
  }
}

//render preview popup
let render_preview_popup = function (frm) {
  let d = new frappe.ui.Dialog({
    title: "Preview",

    fields: [
      {
        label: "Water Connection ID",
        fieldname: "water_connection",
        fieldtype: "HTML",
        options: render_water_connection_id(frm),
      },
      {
        label: "Owner Details",
        fieldname: "owner_details",
        fieldtype: "HTML",
        options: render_owner_details(frm),
      },
      {
        label: "Dues Details",
        fieldname: "dues_details",
        fieldtype: "HTML",
        options: render_water_noc(frm),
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
      frm.save().then(() => {
        d.hide();
        frappe.msgprint({
          title: "Application Submitted",
          indicator: "green",
          message: `Your application has been successfully submitted. <br><br><strong>Application Number: ${frm.doc.name}</strong>`,
        });
        frappe.set_route("/app/water-charges");
      });
    },
  });
   d.$wrapper.find(".modal-footer").css({
    display: "flex",
    "justify-content": "center",
  });
  d.show();
};

let render_water_connection_id = (frm) => {
  // Map over owner_details to get water_connection_id values and join them into a string
  return `
    <div class="frappe-control">
      <div class="form-section">
        <h5 class="form-section-heading">Water Connection ID: ${frm.doc.water_connection || ""}</h5>
      </div>
    </div>`;
};

let render_owner_details = (frm) => {
  return `<div class="frappe-control">
    <div class="form-section">
      <h5 class="form-section-heading">${
        frm.doc.property ? "Applied By: Property ID" : ""
      }</h5>
      <h5 class="form-section-heading">Owner Details</h5>
      <div class="row">
        ${render_details_fields(frm, "ulb", "ULB Code")}
        ${render_details_fields(
          frm,
          "water_connection",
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
  let field_value = frm.doc[field_name] || '';
  if (field_value) {
  return `<div class="col-md-3 mb-3">
    <label class="control-label">${label}</label>
    <input type="text" class="form-control" readonly value="${frm.doc[field_name]}"/>
  </div>`;
  }
  return '';
};
let render_water_noc = (frm) => {
  return `<div class="frappe-control">
    <div class="form-section">
      <h5 class="form-section-heading">Dues Details</h5>
      <div class="row">
        ${render_noc_fields(frm, "total_dues", "Total Dues")}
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

let render_noc_fields = (frm, field_name, label) => {
  return `<div class="col-md-3 mb-3">
    <label class="control-label">${label}</label>
    <input type="text" class="form-control" readonly value="${frm.doc[field_name]}"/>
  </div>`;
};

let render_attachment_fields = (frm, field_name, label) => {
  let field_value = frm.doc[field_name] || '';
  if (field_value) {
    return `<div class="col-md-3 mb-3">
      <label class="control-label">${label}</label>
      <input type="text" class="form-control" readonly value="${field_value}"/>
    </div>`;
  }
  return ''; // Return an empty string if there's no value
};


//approval flow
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
            "water_tax.water_tax.doctype.water_charges_apply_for_noc.water_charges_apply_for_noc.save_approval_attachments",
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

// Ensure the custom event to handle the workflow action completion is bound properly
$(document).on("workflow-action-completed", function (event) {
  if (cur_frm) {
    frappe.validated = true;
    cur_frm.save(); // Trigger save to continue the workflow action
  }
});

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
let search_water_connections = (frm) => {
  frappe.call({
      method: "get_water_details_pay",
      doc: frm.doc,
      freeze: true,
      freeze_message: __("Calculating Water Charges..."),
      callback: function(r){
          let url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.doctype.water_charges_apply_for_noc.water_charges_apply_for_noc.duplicate_receipt_pdf");
	        param = {receipt_name: r.message.water_tax_cash_desk, office_copy: true, }
         
          fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Frappe-CSRF-Token': frappe.csrf_token
            },
            body: JSON.stringify(param)
        })
            .then(response => {
                if (!response.ok) {
                    return response.json().then(data => {
                        throw new Error(data.message || "Data Not Found.");
                    });
                }
                return response.blob();
            })
            .then(blob => {
                let file_name = `payment_receipt.pdf`;
                let link = document.createElement('a');
                link.href = window.URL.createObjectURL(blob);
                link.download = file_name;
                link.click();
            })
            .catch(error => {
                frappe.msgprint({
                    message: error.message || "An error occurred while generating the PDF.",
                    indicator: "red"
                });
                console.error("Error generating PDF:", error);
            });
          frm.refresh_fields()
      }
  })
}
function get_current_status(frm) {
  let status = "";
  if (frm.doc.workflow_state === "Payment Collected") {
    status = "Payment Approval";
  }
  else if (frm.doc.workflow_state === "Payment Approval") {
    status = "Final Approval";
  }
  else if (frm.doc.workflow_state === "Approved") {
    status = "Approved";
  }
  return status;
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
function generate_application_details_html(frm) {
  const rentalIdHtml = frm.doc.rental_id
    ? `
      <div class="col-md-3">
        <label>Rental ID</label>
        <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.rental_id}" readonly>
      </div>
    `
    : '';

  const propertyIdHtml = frm.doc.property_id
    ? `
      <div class="col-md-3">
        <label>Property ID</label>
        <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.property_id}" readonly>
      </div>
    `
    : '';

  const application_details_html = `
    <div class="row">
      <div class="col-md-12">
        <div class="row">
          <div class="col-md-3">
            <label>Application Number</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.name || ''}" readonly>
          </div>
          <div class="col-md-3">
            <label>City / ULB Name</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb || ''}" readonly>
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
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb || ''}" readonly>
          </div>
          <div class="col-md-3">
            <label>Water Connection ID<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.water_connection || ''}" readonly>
          </div>
          <div class="col-md-3">
            <label>Old Water ID</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.old_water_id || ''}" readonly>
          </div>
          ${propertyIdHtml}
          ${rentalIdHtml}
        </div>
        <div class="row mt-3">
          <div class="col-md-3">
            <label>Consumer Name<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.consumer_name || ''}" readonly>
          </div>
          <div class="col-md-3">
            <label>Address<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.address || ''}" readonly>
          </div>
          <div class="col-md-3">
            <label>Ward<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ward || ''}" readonly>
          </div>
          <div class="col-md-3">
            <label>Meter Number</label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.meter_number || ''}" readonly>
          </div>
        </div>
        <div class="row mt-3">
          <div class="col-md-3">
            <label>Zone<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.zone || ''}" readonly>
          </div>
          <div class="col-md-3">
            <label>Colony<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.colony_name || ''}" readonly>
          </div>
          <div class="col-md-3">
            <label>Connection Type<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_type || ''}" readonly>
          </div>
          <div class="col-md-3">
            <label>Connection Usage Type<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_usage_type || ''}" readonly>
          </div>
          
        </div>
        <div class="row mt-3">
          <div class="col-md-3">
            <label>Connection Usage Sub Type<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_usage_sub_type || ''}" readonly>
          </div>
          <div class="col-md-3">
            <label>Connection Size<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.connection_size || ''}" readonly>
          </div>
          <div class="col-md-3">
            <label>Samagra ID<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.samagra_id || ''}" readonly>
          </div>
          <div class="col-md-3">
            <label>Aadhar Number<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.adhaar_number || ''}" readonly>
          </div>
          
        </div>
          <div class="row mt-3">
          <div class="col-md-3">
            <label>Mobile Number<span style="color: red;">*</span></label>
            <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.mobile_number || ''}" readonly>
          </div>
        </div>
      </div>
    </div>
  `;

  return application_details_html;
}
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
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb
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
                <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb || ""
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
  return actionflowHtml;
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
        async function handle_save_if_document_verified() {
          if (frm.doc.workflow_state === "Document Verified") {
            save_payment_details(frm, dialog);
            if (cur_frm.is_dirty()) {
              await cur_frm.save();
            }
          }
        }

        try {
          if (action === "Reject") {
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
          } else {

            if((frm.doc.cheque==1 && frm.doc.cheque_approved==1) || frm.doc.cash==1 || (frm.doc.cash==0 && frm.doc.cheque==0)) {

            frappe.confirm(
              `Are you sure you want to ${action} this request`,
              async function () {
                // await handle_save_if_pending();
                await update_workflow_status(frm, dialog, action, get_action_message(action, frm));
                await handle_save_if_document_verified();
                dialog.hide();
                if (frm.doc.workflow_state === "Payment Approval") {
                  water_tax.save_certificate_details(frm).then((r) => {
                    cur_dialog.hide()
                    frm.reload_doc()
                  }); 
                }
              },
              function () {
                frappe.msgprint({
                  title: __("Action Cancelled"),
                  indicator: "orange",
                  message: __("The action has been cancelled."),
                });
              }
            );

          }else{
            frappe.msgprint(__("The cheque has not been approved yet. Please note that it is still pending and requires further action."));
          }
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
          if (frm.doc.workflow_state === "Approved") {
              dialog.hide();  // Close the dialog if the state is "Payment Collected"

          } else {
              // Redirect to water-charges page
              window.location.href = '/app/water-charges';
          }
      }
  });
  dialog.show();
  }
}
function get_action_message(action, frm) {
  let message = "";
  if (action === "Forward") {
    if (frm.doc.workflow_state === "Payment Collected") {
      message = "Your Application " + frm.doc.name + " Payment Collection has been approved";
    }
  } 
  else if (action === "Approve") {
    if (frm.doc.workflow_state === "Payment Approval") {
      message = "Your Application " + frm.doc.name + " for NOC of " + frm.doc.water_connection + " (Water ID) has been approved."
    } else {
      message = "Already Approved";
    }
  } 
  else if (action === "Reject") {
    if (frm.doc.workflow_state === "Payment Verification") {
      message = "Your Application " + frm.doc.name + " has been Rejected on document verification.";
    } else {
      message = "Already Rejected";
    }
  } 
  
  return message;
}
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
        options:generate_action_button_html(frm)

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
      },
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
      },
      {
        fieldname: 'cb_mode_payment2',
        fieldtype: 'Column Break'
      },
      {
        label: 'POS',
        fieldname: 'pos',
        fieldtype: 'Check',
        default: frm.doc.pos ? 1 : 0
      },
      {
        label: 'Account Holder Name',
        fieldname: 'cheque_drawer_name',
        fieldtype: 'Data',
        depends_on: "eval:doc.cheque==1",
        mandatory_depends_on: "eval:doc.cheque==1",
      },
      {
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
      },
      {
        fieldname: 'cb_mode_payment3',
        fieldtype: 'Column Break'
      },
      {
        label: 'UPI',
        fieldname: 'upi',
        fieldtype: 'Check',
        default: frm.doc.upi ? 1 : 0
      },
      {
        label: 'Bank Name',
        fieldname: 'cheque_bank_name',
        fieldtype: 'Data',
        depends_on: "eval:doc.cheque==1",
        mandatory_depends_on: "eval:doc.cheque==1",
      },
      {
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
      },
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
  dialog.show();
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
      }
      dialog.get_field(section).refresh();
    });
    if (target === 'sb3') {
      generate_workflow_action_buttons(frm, dialog)
    }
  });

  // Initially show the active section
  dialog.$wrapper.find('.section.active').addClass('active');
}
