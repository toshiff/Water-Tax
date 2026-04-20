frappe.provide('water_tax');


water_tax.show_confirmation_dialog = function(title, message, action_label, callback) {
    let dialog = new frappe.ui.Dialog({
        title: __(title),
        static: true,
        fields: [{
            fieldtype: 'HTML',
            options: __(message)
        }],
        primary_action_label: __(action_label),
        primary_action: function () {
            callback();
            dialog.hide();
        },
        secondary_action_label: __("Close"),
        secondary_action: function () {
            dialog.hide();
        }
    });
    dialog.show();
}

water_tax.save_and_call = function(frm, method, args = {}) {
    return frm.save().then(function () {
        return frm.call({
            method: method,
            doc: frm.doc,
            args: args
        });
    });
}

water_tax.show_completion_dialog = function(title, message, action_label, callback) {
    let dialog = new frappe.ui.Dialog({
        title: __(title),
        static: true,
        fields: [{
            fieldtype: 'HTML',
            options: __(message)
        }],
        primary_action_label: __(action_label),
        primary_action: function () {
            callback();
            dialog.hide();
        }
    });
    dialog.show();
}

water_tax.disable_form = function(frm) {
    if(!frm.doc.__islocal){
        frm.disable_form();
    }
}

water_tax.mask_data = (s) => {
    if (s) {
        if (typeof s !== "string") {
            s = String(s);
        }
        if (s.length <= 4) {
            return s;
        }
        return "*".repeat(s.length - 4) + s.slice(-4);
    }
    return s;
}


water_tax.set_default_ulb = function (page, ulb_field_name) {
    frappe.call({
        method: "water_tax.utils.get_user_ulb_permissions",
        args: { user: frappe.session.user },
        callback: (r) => {
            if (r.message?.ulb_list?.length) {
                page[ulb_field_name].set_value(r.message.ulb_list[0]);
            }
        },
    });
};

water_tax.update_mobile_no_dialog = (frm) => {
    const dialog = new frappe.ui.Dialog({
        title: __('Enter Mobile No and OTP'),
        static: true,
        fields: [
            {
                label: __('New Mobile No'),
                fieldname: 'mobile_no',
                fieldtype: 'Data',
                reqd: 1,
                onchange: function() {
                    dialog.fields_dict.msgbtn.$wrapper.empty();
                }
            },
            {
                fieldname: 'msgbtn',
                fieldtype: 'HTML'
            },
            {
                label: __('OTP'),
                fieldname: 'otp',
                fieldtype: 'Data',
                hidden: 1
            },
            {
                fieldname: 'error_message',
                fieldtype: 'HTML',
                options: '',
                hidden: 1
            }
        ],
        primary_action_label: __('Submit'),
        primary_action: async function(values) {
            dialog.set_message(__('Sending OTP....'));
            if (!dialog.fields_dict.otp.df.hidden) {
                await verify_otp_and_update_mobile(frm, values.otp, values.mobile_no, dialog);
            } else {
                await validate_mobile_no(frm, values.mobile_no, dialog);
            }
            dialog.clear_message();
        },
        secondary_action_label: __("Discard"),
        secondary_action: function() {
            dialog.hide();
        }
    });
    dialog.show();
}

water_tax.update_via_samagra_dialog = (frm) => {
    if (frm.doc.samagra_unmasked || frm.doc.samgra) {
        new Promise((resolve, reject) => { 
            frappe.call({
            method: 'enp_integration.samagra.get_details',
            async: true,
            args: {
                samagra_no: frm.doc.samagra_unmasked || frm.doc.samgra,
            },
            callback: function (r) {
                if (r.message) {
                    // Open OTP dialog for the first time
                    resolve(r.message)
                }
            }
        });
        }).then((samagra_details) => open_otp_dialog(samagra_details.mobileNumber))
    }
}

function open_otp_dialog(mobile_number) {
    frappe.prompt({
        label: 'Enter OTP',
        fieldname: 'otp',
        fieldtype: 'Data',
        reqd: 1
    }, function (otp_values) {
        // Call server-side function to verify OTP
        frappe.call({
            method: 'enp_integration.controllers.otp.validate_otp',
            args: {
                purpose: "Samagra",
                otp: otp_values.otp,
                mobile: mobile_number
            },
            callback: function (response) {
                if (response.message) {
                    // Successful OTP verification, add owner details
                    frm.set_value("samgra", r.message.MemberID)
                    frm.set_value("email_id", r.message.emailAddress)
                    frm.set_value("aadhar", r.message.aadhaarId)
                    frm.set_value("mobile_number", r.message.mobileNumber)
                    frm.refresh_field(["samgra", "mobile_number", "email_id", "aadhar"])
                    update_details_from_samagra(frm)

                } else {
                    // OTP is invalid, notify user and re-open OTP dialog
                    frappe.msgprint(__('Invalid OTP, please try again.'));
                    open_otp_dialog();
                }
            }
        });
    }, 'OTP Verification');
}

let update_details_from_samagra = (frm) => {
    frappe.call({
        method: "update_data_via_smagara",
        doc: frm.doc,
        freeze: true,
        freeze_message: __("Updating Water Connection Detials...")
    })
}

let verify_otp_and_update_mobile = async (frm, otp, mobile_number, dialog) => {
    frappe.call({
        method: 'enp_integration.controllers.otp.validate_otp',
        args: {
            purpose: "Update Mobile No",
            otp: otp,
            mobile: mobile_number
        },
        callback: function(r) {
            if (r.message) {
                // OTP verified, update mobile no in cash desk
                if (frm.doc.water_connection_id != "") {
                    frappe.call({
                        method: "update_mobile_number",
                        doc: frm.doc,
                        args: {
                            mobile_number: mobile_number
                        },
                        freeze: true,
                        freeze_message: __("Updating Mobile No..."),
                        callback: function(r) {
                            cur_frm.refresh_field("mobile_number");
                            dialog.hide();
                        },
                        error: function(error) {
                            frappe.msgprint({
                                title: __('Error'),
                                indicator: 'red',
                                message: __("Failed to update Mobile No! Please try again.")
                            });
                            dialog.hide();
                        }
                    });

                   }
            } else {
                // OTP failed, show error message in the dialog
                dialog.fields_dict.error_message.$wrapper.html(`<div class="alert alert-danger" role="alert">Invalid OTP, please try again.</div>`);
                dialog.fields_dict.error_message.df.hidden = 0;
                dialog.fields_dict.error_message.refresh();
            }
        }
    });
}

let  validate_mobile_no = async (frm, mobile_no, dialog) => {
    if (mobile_no) {
        const mobilePattern = /^[0-9]{10}$/;
        if (!mobilePattern.test(mobile_no)) {
            dialog.fields_dict.msgbtn.$wrapper.empty();
            dialog.fields_dict.msgbtn.$wrapper.html(`<div class="alert alert-danger" role="alert">Invalid mobile number. Please provide a valid mobile number.</div>`);
            dialog.fields_dict.otp.df.hidden = 1;
            dialog.fields_dict.otp.refresh();
            dialog.fields_dict.mobile_no.refresh();
        } else {
            try{
                await frappe.call({
                method: 'enp_integration.controllers.otp.generate_otp',
                args: {
                    purpose: "Update Mobile No",
                    mobile: mobile_no
                },
                callback: function(r) {
                    if (r.message) {
                        dialog.fields_dict.msgbtn.$wrapper.empty();
                        dialog.fields_dict.otp.df.hidden = 0;
                        dialog.fields_dict.otp.df.reqd = 1;
                        dialog.fields_dict.mobile_no.df.read_only = 1;
                        dialog.fields_dict.otp.refresh();
                        dialog.fields_dict.mobile_no.refresh();
                        dialog.fields_dict.error_message.$wrapper.empty(); // Clear any error messages
                        dialog.fields_dict.error_message.df.hidden = 1;
                        dialog.fields_dict.error_message.refresh();
                    }
                },
                error: function(error) {
                    // Handle server-side error
                    dialog.fields_dict.msgbtn.$wrapper.empty();
                    dialog.fields_dict.msgbtn.$wrapper.html(`<div class="alert alert-danger" role="alert">${error}</div>`);
                    dialog.fields_dict.otp.df.hidden = 1;
                    dialog.fields_dict.otp.refresh();
                    dialog.fields_dict.mobile_no.refresh();
                }
                
            });
            } catch (err) {
                // Handle unexpected errors in the frappe.call itself
                dialog.fields_dict.msgbtn.$wrapper.empty();
                dialog.fields_dict.msgbtn.$wrapper.html(`<div class="alert alert-danger" role="alert">Unexpected error occurred. Please try again.</div>`);
                dialog.fields_dict.otp.df.hidden = 1;
                dialog.fields_dict.otp.refresh();
                dialog.fields_dict.mobile_no.refresh();
            }
        }
    }
}

water_tax.save_certificate_details = (frm) => {
    reference_document = frm.doc.name
    reference_document_type = frm.doc.doctype
    document_ids = frm.doc.name
    doctype =  frm.doc.doctype

    // pass document id and doctype based on certificates
    if (frm.doc.doctype != "Water Connection") {
        document_ids = frm.doc.doctype == "Water Disconnection" ? frm.doc.water_connection_id : frm.doc.water_connection
        doctype = 'Water'
    }
    return new Promise((resolve) => {
        frappe.call({
        method: "water_tax.water_tax.page.certificate_download.certificate_download.download_custom_pdf",
        args: { document_ids, doctype, reference_document, reference_document_type},
        }).then(r => {
            frappe.show_alert(__("Certificate Generated"))              
            resolve(r.message)
        });
    });
}

water_tax.get_and_save_certificate = (frm, download=true) => {
    return new Promise((resolve, reject) => {
        if (frm.doc.is_digitally_signed !== 1) {
            if(frm.doc.certificate_url){
                if(download) {
                    window.open(frm.doc.certificate_url, '_blank');
                }
                resolve(frm.doc.certificate_url)
            } else {
                water_tax.save_certificate_details(frm).then((certificate_url)=> {
                        if (!certificate_url) {
                            reject("Certificate URL not returned after save.");
                            return;
                        }

                        frm.doc.certificate_url = certificate_url;

                        if(download) {
                            window.open(certificate_url, '_blank');
                        }
                        resolve(certificate_url)
                    })
                    .catch((err) => {
                        console.error("Certificate save failed:", err);
                        reject(err);
                    });
            }
        } else if (frm.doc.is_digitally_signed === 1) {
            if (frm.doc.esigned_cerificate_url) {
                if (download) {
                    window.open(frm.doc.esigned_cerificate_url, '_blank');
                }
                resolve(frm.doc.esigned_cerificate_url);
            } else {
                reject("eSigned certificate URL not found.");
            }
        }
    });
};

water_tax.sign_certificate_via_emudra = (docname, doctype, ulb) => {
    return new Promise((resolve) => {
        frappe.call({
            method: 'water_tax.water_tax.page.water_action_item.water_action_item.sign_document_digitally',
            args: {docname, doctype, ulb},
            callback: (r) => {
                if (r.message) {
                    enp_integration.emudra.emudra_status_check(r.message[1], r.message[0])
                    .then((res) => {
                        if (res.status == "Completed") {
                                frappe.call({
                                method: 'water_tax.water_tax.page.water_action_item.water_action_item.update_digital_sign',
                                args: {
                                    docname: r.message[1], doctype, ulb,
                                    e_sign_url : res.file_url,
                                }
                            }).then((r) => {
                                resolve(r.message)
                            })
                        }
                    })
                }
            }
        });
    });
}
