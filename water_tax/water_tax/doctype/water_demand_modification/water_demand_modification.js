// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Demand Modification", {
    refresh(frm) {
        frm.set_df_property("table_gqil", "cannot_add_rows", true);
        if (frm.is_new()){
            frm.page.set_title("Demand Modification")
        }
        frm.disable_save()
        renderButtons(frm)
        
        let toggle_fields = ["ulb_code", "water_connection_id", "colony", "ward", "zone", "consumer_name", "address", "old_water_id"]
        toggle_fields.forEach((val, idx) => {
            if (frm.doc[val]) {
                frm.set_df_property(val, "read_only", 1)
            } else {
                frm.set_df_property(val, "read_only", 0)
            }
        })

    },
    add_demand(frm) {
        renderButtons(frm)
        if (frm.doc.add_demand) {
            frm.set_value("delete_demand", 0)
        }
        add_table_pagination(frm)
    },
    delete_demand(frm) {
        renderButtons(frm)
        if (frm.doc.delete_demand) {
            frm.set_value("add_demand", 0)
            frappe.call({
                method: "fetch_demand",
                doc: frm.doc,
                freeze: true,
                freeze_message: __("Loading Demands..."),
                callback: function (r) {
                    frm.refresh_fields()
                }
            })
        }
        delete_table_pagination(frm)
    }
});

frappe.ui.form.on("Demand List", {

    posting_date: (frm, cdt, cdn) => {
        let row = locals[cdt][cdn];
        row.year = ""
        row.month = ""
        posting_date = new Date(row.posting_date);
        today = new Date();
        if (posting_date > today) {
            row.powting_date = "";
            frm.refresh_field("table_qdxg");
            frappe.msgprint(__("Posting date cannot be greater than today"));
            return
        }
        if (row.posting_date) {
            let fiscal_year =  erpnext.utils.get_fiscal_year(row.posting_date);
            row.year = fiscal_year;
            if (fiscal_year){
                row.month = cstr(posting_date.getMonth(row.posting_date) + 1);
            }
        }
        frm.refresh_field("table_qdxg");
    },
    
    penality: (frm, cdt, cdn) => {
        let row = locals[cdt][cdn];
        row.total_amount = row.total_amount ? row.total_amount : 0
        row.penality = row.penality ? row.penality : 0
        row.fees_amount = row.fees_amount ? row.fees_amount : 0
		row.total_amount = row.fees_amount + row.penality;
        
        frm.refresh()
    },
    fees_amount: (frm, cdt, cdn) => {
        let row = locals[cdt][cdn];
        row.total_amount = row.total_amount ? row.total_amount : 0
        row.fees_amount = row.fees_amount ? row.fees_amount : 0
        row.penality = row.penality ? row.penality : 0
		row.total_amount = row.penality + row.fees_amount;
        frm.refresh()
    }
})

// render the buttons based on the state of add_demand and delete_demand
function renderButtons(frm) {
    let addDemandButton = frm.doc.add_demand ? 
        `<button class="btn btn-primary mt-2" id="add_demand_button">Add Demand</button>` : '';
    let deleteDemandButton = frm.doc.delete_demand ? 
        `<button class="btn btn-primary mt-2" id="delete_demand_button">Delete Demand</button>` : '';
    let backButton = (frm.doc.delete_demand || frm.doc.add_demand)? 
        `<button class="btn btn-danger mt-2" id="back_button">Back</button>` : '';

    frm.fields_dict.demand_button.$wrapper.html(`
        <div class="form-group text-right">
            ${addDemandButton}
            ${deleteDemandButton}
            ${backButton}
        </div>
    `);

    // Add click event listeners to buttons
    if (frm.doc.add_demand) {
        $('#add_demand_button').on('click', function() {
            add_demand_button(frm);
        });
    }

    if (frm.doc.delete_demand) {
        $('#delete_demand_button').on('click', function() {
            delete_demand_button(frm);
        });
    }
    if((frm.doc.delete_demand || frm.doc.add_demand)){
        $('#back_button').on('click', function() {
            back(frm);
        });
    }
}

// Functions for add, delete, and back actions
function add_demand_button(frm) {
    if (!frm.doc.table_qdxg || frm.doc.table_qdxg.length === 0) {
        frappe.msgprint(__("There is no data in the Add Demand table."));
        return;
    }

    frm.save().then(() => {
        if (!frm.doc.__islocal && !frm.is_new()){
            frappe.msgprint({
                title: __('Notification'),
                message: __("Demand added successfully"),
                primary_action: {
                    action(values) {
                        window.location.href = '/app/water-charges';
                    }
                }
            });
        }
    }).catch((error) => {
        frappe.msgprint({
            title: __('Error'),
            message: __("An error occurred while saving the form.")
        });
    });
}

function delete_demand_button(frm) {
    remark_space_contain(frm)

    if (!frm.doc.choose_file) {
        frappe.msgprint(__("Attach document to continue"));
        return;
    }

    if (frm.doc.delete_demand && frm.doc.table_gqil.length) {
        let dialog1 = frappe.msgprint({
            title: __('Notification'),
            message: __('Are you sure you want to delete these demands?'),
            primary_action: {
                action(values) {
                    cur_frm.save()
                    window.location.href = '/app/water-charges';
                }
            }
        });
    } else {
        frappe.msgprint(__("No outstanding demand to delete"));
    }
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
    cur_frm.fields_dict.table_qdxg.grid.grid_pagination.page_length = 10
    cur_frm.refresh_fields('table_qdxg')
}