// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Credit Modification", {
	refresh(frm) {
    frm.set_df_property("table_gqil", "cannot_add_rows", true);
    if (!frm.is_new()) {
        all_read_field(frm);
    } else {
        frm.page.set_title("Credit Modification");
    }
    frm.disable_save();
    renderButtons(frm)
    if (frm.is_new() && frm.doc.water_id) {
        frappe
        .call({
            method: "water_tax.api.water_connection.get_connections",
            args: {
                water_connection: frm.doc.water_id,
            },
        })
        .then((resp) => {
            if (resp.message) {
                resp?.message?.map((row) => {
                    frm.set_value({"ulb_code": row.ulb, "old_id": row.old_water_id, "consumer_name": row.details_of_applicant[0].applicant_name_english,
                      "zone":row.zone, "ward": row.ward, "colony": row.colony, "address": row.house_no_english});
                    
                      if (row.house_no_english)
                        frm.set_df_property("address", "read_only", 1);
                      if (row.details_of_applicant[0].applicant_name_english)
                        frm.set_df_property("consumer_name", "read_only", 1);
                      if (row.zone) frm.set_df_property("zone", "read_only", 1);
                      if (row.ward) frm.set_df_property("ward", "read_only", 1);
                      if (row.colony) frm.set_df_property("colony", "read_only", 1);
                      if (row.ulb)
                        frm.set_df_property("ulb_code", "read_only", 1);
                      if (row.name)
                        frm.set_df_property("water_id", "read_only", 1);

                    refresh_field([
                        "ulb_code",
                        "water_id",
                        "old_id",
                        "zone",
                        "ward",
                        "colony",
                        "consumer_name",
                        "address",
                    ]);
                });
            }
        });
    }
},
  add_credit: function(frm) {
    renderButtons(frm);
    if (frm.doc.add_credit) {
      frm.set_value('delete_credit', 0);
      if(!frm.doc.ulb_code && !frm.doc.water_id) {
        frappe.msgprint({
          title: __('Error'),
          message: __("Consumer details (ULB Code and Water ID) cannot be empty."),
          indicator: 'red'
        });          
        return;
      }
    }
    if (!frm.is_new()) {
      all_read_field(frm);
    }
    add_table_pagination(frm)
  },
  delete_credit: function(frm) {
    renderButtons(frm);
    if (frm.doc.delete_credit) {
          frm.set_value('add_credit', 0);
          frappe.call({
              method: "water_tax.water_tax.doctype.water_credit_modification.water_credit_modification.fetch_credits",
              args: {
                  filters: {
                      ulb: cur_frm.doc.ulb_code,
                      water_id: cur_frm.doc.water_id,
                  }
              },
              callback: function (r) {
                  cur_frm.set_value("table_gqil", []);
                  r.message.forEach((row) => {
                      cur_frm.add_child("table_gqil", row);
                  });
                  cur_frm.refresh_fields("table_gqil");
              },
          });
      if (!frm.doc.ulb_code && !frm.doc.water_id) {
        frappe.msgprint({
          title: __('Error'),
          message: __("Consumer details (ULB Code and Water ID) cannot be empty."),
          indicator: 'red'
        });          
        return;
      }
    }
    if (!frm.is_new()) {
      all_read_field(frm);
    }
    delete_table_pagination(frm)
  }
});

function delete_credits(frm) {
  remark_space_contain(frm)
  if (!frm.doc.choose_file) {
    frappe.throw(__('Please attach a file to continue.'));
  }
  if (frm.doc.delete_credit && frm.doc.table_gqil.length) {
    frappe.msgprint({
        title: __('Notification'),
        message: __('Are you sure you want to delete these credit?'),
        primary_action: {
            action(values) {
              cur_frm.save();
              window.location.href = '/app/water-charges';
            }
        }
    });
  } else {
      frappe.msgprint(__("No outstanding credit to delete"));
  }
}

// child table calculation
frappe.ui.form.on("Water Credit Modification Add Details", {
    credit_modification: (frm, cdt, cdn) => {
      child_calculation(frm, cdt, cdn);
    },
    lok_adalat_discount: (frm, cdt, cdn) => {
      child_calculation(frm, cdt, cdn);
    },
    rebate: (frm, cdt, cdn) => {
      child_calculation(frm, cdt, cdn);
    }
})


function child_calculation(frm, cdt, cdn) {
    let row = locals[cdt][cdn];
    row.amount = row.amount ? row.amount : 0;
    row.credit_modification = row.credit_modification ? row.credit_modification : 0;
    row.lok_adalat_discount = row.lok_adalat_discount ? row.lok_adalat_discount : 0;
    row.rebate = row.rebate ? row.rebate : 0;
    row.amount = row.credit_modification + row.lok_adalat_discount + row.rebate;
    frm.refresh();
}

function all_read_field(frm) {
    $.each(frm.meta.fields, function(index, field) {
            frm.set_df_property(field.fieldname, 'read_only', 1);
    });
}

// render the buttons based on the state of add_credit and delete_credit
function renderButtons(frm) {
  let addCreditButton = frm.doc.add_credit && frm.is_new() && frm.doc.ulb_code ? 
      `<button class="btn btn-primary mt-2" id="add_credit_button">Add</button>` : '';
  let deleteCreditButton = frm.doc.delete_credit && frm.is_new() && frm.doc.ulb_code ? 
      `<button class="btn btn-primary mt-2" id="delete_credit_button">Save</button>` : '';
  let backButton = (frm.doc.delete_credit || frm.doc.add_credit)?
      `<button class="btn btn-danger mt-2" id="back_button">Back</button>` : "";

  frm.fields_dict.credit_button.$wrapper.html(`
      <div class="form-group text-right">
          ${addCreditButton}
          ${deleteCreditButton}
          ${backButton}
      </div>
  `);

  // Add click event listeners to buttons
  if (frm.doc.add_credit) {
      $('#add_credit_button').on('click', function() {
        add_credit_button(frm);
      });
  }

  if (frm.doc.delete_credit) {
      $('#delete_credit_button').on('click', function() {
        delete_credit_button(frm);
      });
  }
  if (frm.doc.delete_credit || frm.doc.add_credit){
      $('#back_button').on('click', function() {
          back(frm);
      });
  }
}

// Functions for add, delete, and back actions
function add_credit_button(frm) {
  if (!frm.doc.table_eovo || frm.doc.table_eovo.length === 0) {
    frappe.msgprint(__("There is no data in the Add Credit table."));
    return;
  }
  if (frm.doc.ulb_code && frm.doc.water_id) {
    frm.save().then(() => {
      if (!frm.doc.__islocal && !frm.is_new()){
        frappe.msgprint({
          title: __('Notification'),
          message: __("Credit added successfully"),
          primary_action: {
            label: __('Go to Water Charges'),
            action(values) {
              window.location.href = '/app/water-charges';
            }
          }
        });
      }
    }).catch((err) => {
      frappe.msgprint({
        title: __('Error'),
        message: __("There was an error saving the form. Please try again."),
        indicator: 'red'
      });
      console.error("Error saving form:", err);
    });
  } else {
    frappe.msgprint({
      title: __('Error'),
      message: __("Consumer details (ULB Code and Water ID) cannot be empty."),
      indicator: 'red'
    });
  }
}

function delete_credit_button(frm) {
  delete_credits(frm);
}

function back(frm) {
  window.history.back();
}

// Check if the field is empty or contains only spaces
function remark_space_contain(frm) {
  const remark_space = frm.doc.remark;
  if (!remark_space || !remark_space.trim()) {
      frappe.throw(__('Remark field cannot be empty or contain only spaces.'));
      return;
  }
}

// Pagination for delete credit table
function delete_table_pagination(frm) {
  cur_frm.fields_dict.table_gqil.grid.grid_pagination.page_length = 10
  cur_frm.refresh_fields('table_gqil')
}

// Pagination for add credit table
function add_table_pagination(frm) {
  cur_frm.fields_dict.table_eovo.grid.grid_pagination.page_length = 10
  cur_frm.refresh_fields('table_eovo')
}

frappe.ui.form.on('Water Credit Modification Add Details', {
  receipt_date: function(frm, cdt, cdn) {
      let row = locals[cdt][cdn];
      if (row.receipt_date && frappe.datetime.get_diff(row.receipt_date, frappe.datetime.nowdate()) > 0) {
          frappe.msgprint(__('Receipt Date cannot be in the future.'));
          frappe.model.set_value(cdt, cdn, 'receipt_date', null);
      }
  }
});
