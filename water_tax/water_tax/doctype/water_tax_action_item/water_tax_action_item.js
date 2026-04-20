// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Tax Action Item", {
    refresh(frm) {
        frm.disable_save();
        cur_frm.$wrapper
            .find('button[data-fieldname="search"]')
            .addClass("btn-primary");
        cur_frm.$wrapper
            .find('button[data-fieldname="clear"]')
            .addClass("btn-danger");
    
        var html_buttons = frm.get_field('action_html_buttons'); 
        if (html_buttons) {

            html_buttons.html(`
                <div style="margin-top: 10px;">
                    <button id="approve_btn" style="margin-right: 10px; background-color: #164897; color: white; padding: 8px 30px; font-size: 16px; border-radius: 8px; border: none;">Approve</button>
                    <button id="return_btn" style="margin-right: 10px; border: 2px solid #32CD32; color: #32CD32; background-color: white; padding: 8px 30px; font-size: 16px; border-radius: 8px;">Return</button>
                    <button id="reject_btn" style="border: 2px solid red; color: red; background-color: white; padding: 8px 30px; font-size: 16px; border-radius: 8px;">Reject</button>
                </div>
            `);
    

            $('#approve_btn').on('click', function() {
                frappe.call({
                    method: "water_tax.water_tax.doctype.water_action_item.water_action_item.workflow_approval",
                    args: {
                        data:frm.doc,
                        action: "Approve"
                    },
                    callback: function(r) {
                        if(r.message) {
                            frappe.msgprint("Document Approved");
                            frm.reload_doc();
                        }
                    }
                });
            });
    
            $('#return_btn').on('click', function() {
                frappe.call({
                    method: "water_tax.water_tax.doctype.water_action_item.water_action_item.workflow_approval",
                    args: {
                        data:frm.doc,
                        action: "Return"
                    },
                    callback: function(r) {
                        if(r.message) {
                            frappe.msgprint("Document Returned");
                            frm.reload_doc();  
                        }
                    }
                });
            });
    

            $('#reject_btn').on('click', function() {
                frappe.call({
                    method: "water_tax.water_tax.doctype.water_action_item.water_action_item.workflow_approval",
                    args: {
                        data:frm.doc,
                        action: "Reject"
                    },
                    callback: function(r) {
                        if(r.message) {
                            frappe.msgprint("Document Rejected");
                            frm.reload_doc();  
                        }
                    }
                });
            });
        }
    },
    setup: frm => {
        frm.set_query('application_type', () => {
            return {
                filters: {
                    name: ["in", ["Water Connection", "Water Reconnection", "Water Disconnection"]]
                }
            }
        })

        frm.set_query('status', () => {
            return {
                query: 'water_tax.water_tax.doctype.water_action_item.water_action_item.get_status',
                filters: {
                    application_type: frm.doc.application_type
                }
            }
        })
        
    },


    search: (frm) => {
        get_details_from_application(frm);
    },

    clear: (frm) => {

        clear_search_fields(frm)
    }
});



function get_details_from_application(frm) {
    frappe
        .call({
            method: "water_tax.water_tax.doctype.water_action_item.water_action_item.get_details",
            args: {
                application_type: frm.doc.application_type,
                status: frm.doc.status,
                application_number: frm.doc.application_number,
                zone: frm.doc.zone,
                ward: frm.doc.ward,
                colony: frm.doc.colony,
                mobile_number: frm.doc.mobile_number,
                ulb: frm.doc.ulb
            },
        })
        .then((resp) => {
            if (resp.message !== false) {
                console.log(resp.message)
                

                resp?.message?.map((row) => {

                    frm.add_child("applications", {
                        app_type: row.doctype,
                        status: row.workflow_state,
                        app_no: row.name,
                        zone: row.zone,
                        colony: row.colony,
                        ward: row.ward,
                        mobile_no: row.mobile_number,
                        created_on: row.creation,
                        applied_by:row.applied_by,
                        approved_on:"",
                        approved_by:""
                    }
                );
       
                });
                refresh_field("applications");
            }
        });

}

frappe.ui.form.on("Water Action Applicants", {
    form_render: (frm, cdt, cdn) => {
        cur_frm.$wrapper
          .find('a[id="water-action-item-application_detail_tab-tab"]')
          .click();
        setTimeout(() => {
        var d = locals[cdt][cdn];
        fetch_details(frm,d.app_type,d.app_no);
      
          $(document)
            .find('div[id="body"]')
            .children('div[id="freeze"]')
            .removeClass("in");
        }, 500);
      }
  });



function fetch_details(frm,type,number) {
    frm.clear_table("table_wnox");
    frappe.model.with_doc(type, number, function() {
        var tabletransfer = frappe.model.get_doc(type, number);
        var htmlTermElement = frm.get_field('status_html'); 
        var workflow_html = frm.get_field("workflow_html");
        var action_html = frm.get_field("action_html")
        if (htmlTermElement) {
            let levelText = '';
    switch (tabletransfer.workflow_state) {
        case 'Document Verification':
            levelText = 'Level 1 -';
            break;
        case 'Site Verification':
            levelText = 'Level 2 -';
            break;
        case 'Payment Verification':
            levelText = 'Level 3 -';
            break;
        case 'Reviewed':
            levelText = 'Level 4 -';
            break;
        case 'Approved':
                levelText = 'Level 5 -';
                break;
        default:
            levelText = 'Unknown Level';
            break;
    }

    htmlTermElement.html(`
        <p style="color: #000; text-decoration: underline;">
             <strong>${levelText}${tabletransfer.workflow_state}</strong> 
        </p>
    `);
        }


        if (workflow_html) {
            let levelText = '';
    switch (tabletransfer.workflow_state) {
        case 'Document Verification':
            levelText = 'Level 1 -';
            break;
        case 'Site Verification':
            levelText = 'Level 2 -';
            break;
        case 'Payment Verification':
            levelText = 'Level 3 -';
            break;
        case 'Reviewed':
            levelText = 'Level 4 -';
            break;
        case 'Approved':
                levelText = 'Level 5 -';
                break;
        default:
            levelText = 'Unknown Level';
            break;
    }

    workflow_html.html(`
        <p style="color: #000; text-decoration: underline;">
             <strong>${levelText}${tabletransfer.workflow_state}</strong> 
        </p>
    `);
        }

        if (action_html) {
            let levelText = '';
    switch (tabletransfer.workflow_state) {
        case 'Document Verification':
            levelText = 'Level 1 -';
            break;
        case 'Site Verification':
            levelText = 'Level 2 -';
            break;
        case 'Payment Verification':
            levelText = 'Level 3 -';
            break;
        case 'Reviewed':
            levelText = 'Level 4 -';
            break;
        case 'Approved':
                levelText = 'Level 5 -';
                break;
        default:
            levelText = 'Unknown Level';
            break;
    }

    action_html.html(`
        <p style="color: #000; text-decoration: underline;">
             <strong>${levelText}${tabletransfer.workflow_state}</strong> 
        </p>
    `);
        }



        frm.set_value("cityulb", tabletransfer.cityulb_name);
        frm.set_value("application_number1", number);
        frm.set_value("reason", tabletransfer.reason);
        frm.set_value("remark", tabletransfer.remarks);
        frm.set_value("house_no", tabletransfer.house_no_english);
        frm.set_value("locality", tabletransfer.locality_english);
        frm.set_value("zone1", tabletransfer.zone);
        frm.set_value("ward1", tabletransfer.ward);
        frm.set_value("colony1", tabletransfer.colony);
        frm.set_value("city", tabletransfer.city);
        frm.set_value("postal_code", tabletransfer.postal_code);


        frm.set_value("cor_house_no", tabletransfer.house_no_english_corres);
        frm.set_value("cor_locality", tabletransfer.locality_english_corres);
        frm.set_value("cor_zone", tabletransfer.zone_corres);
        frm.set_value("cor_ward", tabletransfer.ward_corres);
        frm.set_value("cor_colony", tabletransfer.colony_corres);
        frm.set_value("cor_city", tabletransfer.city_corres);
        frm.set_value("cor_postal_code", tabletransfer.postal_code_corres);

        frm.set_value("property_type", tabletransfer.property_type);
        frm.set_value("connection_type", tabletransfer.connection_type);
        frm.set_value("water_usage_type", tabletransfer.water_usage_type);
        frm.set_value("water_usage_sub_type", tabletransfer.water_usage_sub_type);
        frm.set_value("billing_type", tabletransfer.billing_type);
        frm.set_value("connection_size", tabletransfer.connection_size);
        frm.set_value("rate", tabletransfer.rate);


        frm.set_value("workflow_cityulb", tabletransfer.cityulb_name);
        frm.set_value("workflow_application_number", number);
        frm.set_value("applied_by", tabletransfer.applied_by);

        frm.set_value("cityulb_action", tabletransfer.cityulb_name);
        frm.set_value("application_number_action", number);
        frm.set_value("applied_by_action", tabletransfer.applied_by);


        if (tabletransfer && tabletransfer.details_of_applicant) {
            $.each(tabletransfer.details_of_applicant, function(index, row) {
                var details = frm.add_child("table_wnox");
                details.applicant_name_english = row.applicant_name_english;
                details.applicant_name_hindi = row.applicant_name_hindi;
                details.father_husband_name_english = row.father_husband_name_english;
                details.father_husband_name_hindi = row.father_husband_name_hindi;
                details.mobile_number =row.mobile_no;
                details.email_id =row.email_id;
                details.samagra_id =row.samagra_id;
                details.aadhar_number =row.aadhar_number;
            });
            frm.refresh_field('table_wnox');
        } else {
            console.error("No details_of_applicant found in the document");
        }




        if (tabletransfer && tabletransfer.approval_attachment) {
            $.each(tabletransfer.approval_attachment, function(index, row) {
                if (row.verification_type == "Document Verification"){

                var details = frm.add_child("document_verification");
                details.action_by = row.action_by;
                details.remark = row.remark;
                details.submittedcomment_datetime = row.submittedcomment_datetime;
                details.father_husband_name_hindi = row.father_husband_name_hindi;
                details.verification_type =row.verification_type;
                details.status =row.status;
                details.attachment = row.attachment;

                }

                if (row.verification_type == "Site Verification"){

                    var details = frm.add_child("site_verification");
                    details.action_by = row.action_by;
                    details.remark = row.remark;
                    details.submittedcomment_datetime = row.submittedcomment_datetime;
                    details.father_husband_name_hindi = row.father_husband_name_hindi;
                    details.verification_type =row.verification_type;
                    details.status =row.status;
                    details.attachment = row.attachment;
    
                    }

                    if (row.verification_type == "Payment Verification"){

                        var details = frm.add_child("payment_received");
                        details.action_by = row.action_by;
                        details.remark = row.remark;
                        details.submittedcomment_datetime = row.submittedcomment_datetime;
                        details.father_husband_name_hindi = row.father_husband_name_hindi;
                        details.verification_type =row.verification_type;
                        details.status =row.status;
                        details.attachment = row.attachment;
        
                        }

                    if (row.verification_type == "Reviewed" ){

                        var details = frm.add_child("final_approved");
                        details.action_by = row.action_by;
                        details.remark = row.remark;
                        details.submittedcomment_datetime = row.submittedcomment_datetime;
                        details.father_husband_name_hindi = row.father_husband_name_hindi;
                        details.verification_type =row.verification_type;
                        details.status =row.status;
                        details.attachment = row.attachment;
        
                        }
            
            });
            frm.refresh_field('document_verification');
             frm.refresh_field('site_verification');
             frm.refresh_field('payment_received');
             frm.refresh_field('final_approved');


        } else {
            console.error("No details_of_applicant found in the document");
        }
    });
  }


function clear_search_fields(frm) {
    const fields = [
      "application_type",
      "status",
      "application_number",
      "zone",
      "ward",
      "colony",
      "mobile_number",
      "from_date",
      "to_date"
    ];
    fields.forEach((field) => frm.set_value(field, ""));
    refresh_field(fields);
  }

  