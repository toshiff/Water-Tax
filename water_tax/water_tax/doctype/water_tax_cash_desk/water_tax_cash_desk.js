// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.ui.form.on("Water Tax Cash Desk", {
    onload(frm) {
        if (frm.doc.is_garbage === 1) {
            frm.set_intro(__('This Water Connection consists of garbage data!'), 'red');
        }
    },
    refresh(frm) {

        if (!frm.is_new()) {
            frm.set_df_property("pay", "hidden", 1)
            frm.disable_form();
        }
        frm.page.set_title("Cash Desk")
        frm.disable_save()

        // setup the form buttons
        add_buttons_at_top(frm)
        set_buttons_css(frm, "pay", "btn-primary", "btn-default")
        set_buttons_css(frm, "update_property_id", "btn-primary", "btn-default")
        set_buttons_css(frm, "update_via_samagra", "btn-primary", "btn-default")
        set_buttons_css(frm, "update_mobile_number", "btn-primary", "btn-default")
        
        // set_query_for_property_id()
        if (frm.doc.water_connection && frm.is_new()) {
            search_water_connections(frm)
        }

        hide_pay_and_payment_method_section(frm);

        //set cheque issue date enable only for 90 days from the current date
        let today = new Date();
        if (today) {
            var end_date = new Date(today);
            end_date.setDate(end_date.getDate() - 90);

            var $input = $('input[data-fieldname="cheque_issue_date"]');
            $input.datepicker('destroy');
            $input.datepicker({
                minDate: end_date,
                maxDate: today
            });
        }
        enp_integration.payment.upi_payment_confirmation(frm);
    },
    update_property_id: async frm => {
        // Call server-side function to fetch details and send OTP
        if (!frm.doc.property_id) { 
            frappe.msgprint(__('Please enter Property ID to update KYC details.'));
            return;
        }
        show_update_dialog_for_property_kyc(frm)
    },

    update_via_samagra: async frm => {
        if (!frm.doc.samgra) {
            frappe.msgprint(__('Please enter Samagra ID to update KYC details.'));
            return;
        }
        show_update_dialog_for_samagra_kyc(frm)

    },

    update_mobile_number: frm => {
        show_update_dialog_for_mobile_number(frm)
    },

    property_id: frm => {
        if (frm.doc.property_id && frm.fields_dict['property_id'].input) {
            frm.fields_dict['property_id'].input.onblur = () => {
                water_id_kyc_through_property_id(frm)
            }
        }
    },

    advance: frm => {
        calculate_rebate_amount(frm)
    },

    cash: frm => {
        if (frm.doc.cash) {
            ["upi", "cheque", "pos", "other"].forEach(field => {
                frm.set_value(field, 0)
                refresh_field(field)
            })
        }
    },
    upi: frm => {
        if (frm.doc.upi) {
            ["cash", "cheque", "pos", "other"].forEach(field => {
                frm.set_value(field, 0)
                refresh_field(field)
            })
            enp_integration.payment.upi_popup(frm.doc.mobile_number, frm.doc.total_payable)

        }
    },
    pos: frm => {
        if (frm.doc.pos) {
            ["upi", "cheque", "cash", "other"].forEach(field => {
                frm.set_value(field, 0)
                refresh_field(field)
            })
        }
    },
    cheque: frm => {
        if (frm.doc.cheque) {
            ["upi", "pos", "cash", "other"].forEach(field => {
                frm.set_value(field, 0)
                refresh_field(field)
            })
            frm.set_value("cheque_status", "Pending")
            ["cheque_issue_date", "cheque_number", "account_holder_name", "bank_name"].forEach(field => {
                frm.set_df_property(field, "reqd", 1)
            })
        }
    },
    other: frm => {
        if (frm.doc.other) {
            ["upi", "cheque", "cash", "pos"].forEach(field => {
                frm.set_value(field, 0)
                refresh_field(field)
            })
        }
    },
    cheque_number: frm => {
        const cheque_number = frm.doc.cheque_number;
        if (cheque_number && cheque_number.trim() !== "") {
            const cheque_number_regex = /^[0-9]{1,12}$/;

            if (!cheque_number_regex.test(cheque_number)) {
                frappe.msgprint(__('Cheque number should only contain numbers and be a maximum of 12 digits.'));
                frm.set_value("cheque_number", "");
                frappe.validated = false; // Prevent the form from being submitted
            }
        }
    },
    pay: frm => {
        if (!frm.doc.cash && !frm.doc.cheque && !frm.doc.upi && !frm.doc.pos && !frm.doc.other) {
            frappe.msgprint(__('Please select one payment method for pay.'));
            return;
        }
        if (frm.doc.rebate_found && !frm.doc.rebate_amount) {
            get_rebate_confirmation(frm)
        } else {
            _pay(frm)
        }
    },

    calculate_annual_rebate: frm => {
        let yearly_rebate_amount = frm.doc.__onload.yearly_rebate_amount || 0
        let threshold_amt = frm.doc.year_bill_amount
        if (frm.doc.adv_paid > 0) {
            threshold_amt = frm.doc.year_bill_amount - frm.doc.adv_paid
            // handle negative case
            threshold_amt = threshold_amt > 0 ? threshold_amt : 0
        }
        if (frm.doc.rebate_found && yearly_rebate_amount && threshold_amt > 0) {
            frm.set_value("advance", threshold_amt)
        }
    },

    calculate_half_year_rebate: frm => {
        let half_yearly_rebate_amount = frm.doc.__onload.half_yearly_rebate_amount || 0
        let threshold_amt = frm.doc.half_year_bill_amount
        if (frm.doc.adv_paid > 0) {
            threshold_amt = frm.doc.half_year_bill_amount - frm.doc.adv_paid
            // handle negative case
            threshold_amt = threshold_amt > 0 ? threshold_amt : 0
        }
        if (frm.doc.rebate_found && half_yearly_rebate_amount && threshold_amt > 0) {
            frm.set_value("advance", threshold_amt)
        }
    },

    partial_payment: frm => {
        frm.set_value("katta_posting", 0)
        frm.set_value("advance", 0)
        frm.set_df_property("calculate_lok_adalat_discount", "hidden", 1)
        if (frm.doc.partial_payment) {
            frm.set_value("advance_payment", 0)
            if (frm.doc.__onload.lok_adalat_found) {
                cur_frm.trigger("clear_lok_adalat");
                frm.set_df_property("clear_lok_adalat", "hidden", 1)
            }
        } else {
            if (frm.doc.__onload.lok_adalat_found) {
                frm.set_df_property("calculate_lok_adalat_discount", "hidden", 0)
            }
        }
        search_water_connections(frm)
    },
    katta_posting: frm => {
        if (frm.doc.katta_posting) {
            frm.set_value("katta_collection_user", frappe.session.user)
        } else {
            frm.set_value("katta_collection_user", "")
        }
    },
    payment_received: frm => {
        frappe.call({
            method: "calculate_total_payable_for_partial_payment",
            doc: frm.doc,
            freeze: true,
            freeze_message: __("Setting Partial Payment..."),
            callback: function (r) {
                frm.refresh_fields()
            }
        })
    },

    advance_payment: frm => {
        frm.set_value("katta_posting", 0)
        frm.set_value("advance", 0)
        if (frm.doc.advance_payment) {
            frm.set_value("partial_payment", 0)
            fields = ["fees_amount", "penalty", "charges", "fees_amount_arrear", "penalty_arrear",
                "total_payable", "total_current_amount", "total_current_amount_arrear", "total_settled_amount",
                "total_current_dues", "monthly_bill_amount", "half_year_bill_amount", "year_bill_amount",
                "dues_plus_advance", "total_payable_advance", "rebate_amount"]

            fields.forEach(field => {
                frm.set_df_property(field, "read_only", 1)
                frm.set_value(field, 0)
            })
        } else {
            search_water_connections(frm)
        }
    },
    calculate_lok_adalat_discount: frm => {
        frappe.call({
            method: "get_lok_adalat_data",
            doc: frm.doc,
            freeze: true,
            freeze_message: __("Calulating Lok Adalat..."),
            callback: function (r) {
                if (r.message.lok_adalat_found) {
                    cur_frm.fields_dict.lok_adalat_discount_section.df.hidden = 0
                    frm.set_df_property("clear_lok_adalat", "hidden", 0)
                    frm.refresh_fields()
                }
            }

        });
    },

    clear_lok_adalat: frm => {
        frappe.call({
            method: "reset_lok_adalat",
            doc: frm.doc,
            freeze: true,
            freeze_message: __("Reverting Lok Adalat..."),
            callback: function (r) {
                frm.fields_dict.lok_adalat_discount_section.df.hidden = 1
                frm.refresh_fields()
            }
        })
    },

    get_payment_confirmation(frm) {
        let d = new frappe.ui.Dialog({
            title: "Payment Successful",
            static: true,
            fields: [
                {
                    fieldtype: 'HTML',
                    options: `
                        <div style="text-align: center;">
                            <button class="btn btn-primary" id="receipt-via-whatsapp" style="margin: 5px;">${__('Receipt via Whatsapp')}</button>
                            <button class="btn btn-primary" id="receipt-in-english" style="margin: 5px;">${__('English Receipt')}</button>
                            <button class="btn btn-primary" id="receipt-in-hindi" style="margin: 5px;">${__('Hindi Receipt')}</button>
                            <button class="btn btn-danger" id="close-receipt-wcd" style="margin: 5px;">${__('Close')}</button>
                        </div>
                    `
                }
            ]
        });
        d.$wrapper.find('#receipt-via-whatsapp').on('click', function () {
            enp_integration.whatsapp.receipt_via_whatsapp("ULB ERP", cur_frm.doc.doctype, cur_frm.doc.name, cur_frm.doc.doctype)
            d.hide();
        });

        d.$wrapper.find('#receipt-in-english').on('click', function () {
            show_water_charges_receipt(frm, lang = "en")
            d.hide();
        });

        d.$wrapper.find('#receipt-in-hindi').on('click', function () {
            show_water_charges_receipt(frm, lang = "hi")
            d.hide();
        });
        d.$wrapper.find('#close-receipt-wcd').on('click', function () {
            frappe.set_route('app/water-cash-desk-sear');
            receipt_dialog.hide();
        });
        d.show();
    }
});

let search_water_connections = (frm) => {
    frappe.call({
        method: "get_water_details",
        doc: frm.doc,
        freeze: true,
        freeze_message: __("Calculating Water Charges..."),
        callback: function (r) {
            if (!frm.doc.rebate_found) {
                frm.set_df_property('section_break_zhms', "hidden", 1)
                frm.set_df_property('section_break_pmtn', "hidden", 1)
            } else {
                if (frm.doc.__onload.half_yearly_rebate_amount) {
                    let msg = frm.doc.__onload.half_yearly_rebate_confirmation_msg
                    frm.fields_dict["half_year_bill_amount"].set_description(msg)
                    set_buttons_css(frm, "calculate_half_year_rebate", "btn-primary", "btn-default")
                }

                if (frm.doc.__onload.yearly_rebate_amount) {
                    let msg = frm.doc.__onload.yearly_rebate_confirmation_msg
                    frm.fields_dict["year_bill_amount"].set_description(msg)
                    set_buttons_css(frm, "calculate_annual_rebate", "btn-primary", "btn-default",)
                }
                change_discription_color()
            }

            // Make property id Editable
            if (!frm.doc.property_id && frm.is_new) {
                frm.set_df_property("property_id", "read_only", 0)
            }
            if (frm.doc.__onload.lok_adalat_found) {
                frm.set_df_property("section_break_uqir", "hidden", 0)
            }

            if (frm.doc.show_other_payments) {
                var other_methods = frm.doc.__onload.other_payment_details || [];
                frm.set_query('other_payment_type', () =>  {
                    return {
                        filters: {
                            name: ['in',
                                other_methods.map(d => d.payment_method)
                            ],
                        }
                    };
                });
            }
            frm.refresh_fields()
        }
    })
}

let change_discription_color = () => {
    $('.help-box').addClass('force-blue');
    $('.force-blue').attr('style', 'color: #164897 !important');
}

let calculate_rebate_amount = (frm) => {
    frappe.call({
        method: "apply_rebate",
        doc: frm.doc,
        freeze: true,
        freeze_message: __("Calculating Rebate Amount..."),
        callback: function (r) {
            set_buttons_css(frm, "calculate_half_year_rebate", "btn-primary", "btn-default")
            cur_frm.set_df_property("calculate_half_year_rebate", "label", "Calculate Half Year Rebate")
            set_buttons_css(frm, "calculate_annual_rebate", "btn-primary", "btn-default",)
            cur_frm.set_df_property("calculate_annual_rebate", "label", "Calculate Annual Rebate")
            frm.fields_dict["advance"].set_description("")
            if (frm.doc.rebate_type == "Half Yearly") {
                let msg = frm.doc.__onload.half_yearly_rebate_confirmation_msg
                frm.fields_dict["advance"].set_description(msg)
                set_buttons_css(frm, "calculate_half_year_rebate", "btn-default", "btn-primary")
                cur_frm.set_df_property("calculate_half_year_rebate", "label", "Half Year Rebate Applied")
            }

            if (frm.doc.rebate_type == "Yearly") {
                let msg = frm.doc.__onload.yearly_rebate_confirmation_msg
                frm.fields_dict["advance"].set_description(msg)
                set_buttons_css(frm, "calculate_annual_rebate", "btn-default", "btn-primary")
                cur_frm.set_df_property("calculate_annual_rebate", "label", "Annual Rebate Applied")
            }

            change_discription_color()
            cur_frm.refresh_fields()
        }
    })
}

let add_buttons_at_top = (frm) => {
    // Check if the buttons have already been added
    if (frm.fields_dict.buttons.$wrapper.find('.month_button-btn').length === 0) {

        const buttonConfig = [
            {
                class: 'month_button-btn',
                text: 'Month Wise Ledger',
                onClick: () => hindi_english_dialog(frm, 'posting_date')

            },
            {
                class: 'year_button-btn',
                text: 'Year Wise Ledger',
                onClick: () => hindi_english_dialog(frm, 'assessment_year')
            },
            {
                class: 'duplicate_button-btn',
                text: 'Duplicate Receipt',
                onClick: () => payment_receipt_dialog(frm)
            },
            {
                class: 'bill_button-btn_173',
                text: 'Bill 173',
                onClick: () => hindi_english_dialog(frm, '173')
            },
            {
                class: 'bill_button-btn_174',
                text: 'Bill 174',
                onClick: () => hindi_english_dialog(frm, '174')
            }
        ];

        const buttonsHtml = buttonConfig.map(({ class: btnClass, text }) => `
         <button type="button" class="btn ${btnClass}" 
                style="display: flex; align-items: center; justify-content: center; gap: 4px; width: 160px; padding: 6px; height: 30px; 
                       background-color: transparent; color: darkblue; border: 1px solid darkblue; font-weight: 400; font-size: 14px; text-align: center; white-space: nowrap; 
                       transition: all 0.3s ease;" 
                onmouseover="this.style.backgroundColor='#e6f0ff';" 
                onmouseout="this.style.backgroundColor='transparent';">
            <i class="fa fa-download" aria-hidden="true" style="font-size: 14px;"></i> ${text}
        </button>`).join('');
        frm.fields_dict.buttons.$wrapper.append(`
        <div style="display: flex; justify-content: flex-end; width: 100%; gap: 10px; padding-right: 0;">
          ${buttonsHtml}
        </div>
      `);

        // Attach event listeners to the buttons
        buttonConfig.forEach(({ class: btnClass, onClick }) => {
            frm.fields_dict.buttons.$wrapper.find(`.${btnClass}`).on('click', onClick);
        });
    }
}

let set_buttons_css = (frm, button_name, add_class, remove_class) => {
    cur_frm.$wrapper
        .find('button[data-fieldname="' + button_name + '"]')
        .removeClass(remove_class)
        .addClass(add_class);
}

function hindi_english_dialog(frm, report_based_on) {
    let receipt_dialog = new frappe.ui.Dialog({
        title: __('Print Options'),
        static: true,
        fields: [
            {
                fieldtype: 'HTML',
                options: `
					<div style="text-align: center;">
						<button class="btn btn-primary" id="in-english-lang" style="margin: 5px;">${__('Print In English')}</button>
						<button class="btn btn-primary" id="in-hindi-lang" style="margin: 5px;">${__('Print In Hindi')}</button>
						<button class="btn btn-danger" id="close-lang-dialog" style="margin: 5px;">${__('Close')}</button>
					</div>
				`
            }
        ],
        secondary_action_label: __("Cancel"),
        secondary_action: function () {
            receipt_dialog.hide()
        }
    });

    receipt_dialog.$wrapper.find('#in-english-lang').on('click', function () {
        if (report_based_on === '173' || report_based_on === '174') {
            show_water_charges_bill(frm, 'en', report_based_on);
            receipt_dialog.hide();
        }

        else {
            get_ledger(frm, report_based_on)
            receipt_dialog.hide();
        }

    });

    receipt_dialog.$wrapper.find('#in-hindi-lang').on('click', function () {
        if (report_based_on === '173' || report_based_on === '174') {
            show_water_charges_bill(frm, 'hi', report_based_on);
            receipt_dialog.hide();
        }
        else {
            get_ledger(frm, report_based_on, 'hi')
            receipt_dialog.hide();
        }

    });

    receipt_dialog.$wrapper.find('#close-lang-dialog').on('click', function () {
        frappe.set_route('app/water-cash-desk-sear');
        receipt_dialog.hide();
    });

    receipt_dialog.show();
}

function payment_receipt_dialog(frm) {
    frappe.call({
        method: "water_tax.water_tax.doctype.water_tax_cash_desk.water_tax_cash_desk.fetch_payment_receipt_data",
        args: {
            water_connection: frm.doc.water_connection
        },
        callback: function (response) {
            if (response.message.success) {
                let data = response.message.data;
                fetch('/assets/water_tax/water_cashdeskdialoghtml/watercashdesk_receiptdialog.html')
                    .then(response => response.text())
                    .then(htmlTemplate => {
                        let tableRows = data.map((item, idx) => `
                            <tr>
                                <td>
                                    <input type="radio" class="select-row" name="transaction"
                                        data-receipt='${idx}'>
                                </td>
                                <td>${item.name}</td>
                                <td>${item.water_connection}</td>
                                <td>${item.formatted_date}</td>
                                <td>${parseFloat(item.amount).toFixed(2)}</td>
                            </tr>
                        `).join('');

                        htmlTemplate = htmlTemplate.replace('<!-- Rows will be inserted dynamically here -->', tableRows);

                        let receipt_dialog = new frappe.ui.Dialog({
                            title: __('Water Payment Receipt'),
                            static: true,
                            fields: [
                                {
                                    fieldtype: 'HTML',
                                    options: htmlTemplate
                                }
                            ]
                        });

                        function getSelectedRow() {
                            let selected = receipt_dialog.$wrapper.find('.select-row:checked');
                            if (selected.length === 0) {
                                return null;
                            }
                            idx = selected.attr('data-receipt')
                            return data[idx]
                        }

                        receipt_dialog.$wrapper.find('.receipt_via_whatsapp').on('click', function () {
                            let selectedData = getSelectedRow();
                            if (!selectedData) {
                                frappe.msgprint(__('Please select one transaction before downloading.'));
                                return;
                            }
                            enp_integration.whatsapp.receipt_via_whatsapp("ULB ERP", cur_frm.doc.doctype, selectedData.name, cur_frm.doc.doctype)
                        });

                        receipt_dialog.$wrapper.find('.download_english').on('click', function (e) {
                            let selectedData = getSelectedRow();
                            if (!selectedData) {
                                frappe.msgprint(__('Please select one transaction before downloading.'));
                                return;
                            }
                            show_water_charges_receipt(frm, 'en', selectedData);
                        });

                        receipt_dialog.$wrapper.find('.download_hindi').on('click', function () {
                            let selectedData = getSelectedRow();
                            if (!selectedData) {
                                frappe.msgprint(__('Please select one transaction before downloading.'));
                                return;
                            }
                            show_water_charges_receipt(frm, 'hi', selectedData);
                        });

                        receipt_dialog.$wrapper.find('.cancel').on('click', function () {
                            receipt_dialog.hide();
                        });

                        receipt_dialog.show();
                    });
            } else {
                frappe.msgprint(response.message.message);
            }
        }
    });
}
let show_water_charges_receipt = (frm, lang, name) => {
    if (!lang) { lang = null }
    let url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.doctype.water_tax_cash_desk.water_tax_cash_desk.duplicate_receipt_pdf");
    param = { doc: frm.doc, language: lang, office_copy: true, }
    if (name) { param["receipt_name"] = name }
    get_pdf(param, url, "payment-receipt")
}

function get_ledger(frm, report_based_on, lang) {
    if (!lang) { lang = null }
    let url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.doctype.water_tax_cash_desk.water_tax_cash_desk.generate_summary_ledger_pdf");
    param = { doc: frm.doc, report_based_on, language: lang }
    filename = report_based_on === 'assessment_year' ? "year-wise-ledger" : "month-wise-ledger";
    get_pdf(param, url, filename)
}

let show_water_charges_bill = (frm, lang, bill_format) => {
    if (!lang) { lang = null }
    let url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.doctype.water_tax_cash_desk.water_tax_cash_desk.billgenerate_receipt_pdf");
    param = { doc: frm.doc, language: lang, bill_format: bill_format }
    get_pdf(param, url, "bill")
}

// Generate pdf for all formats
function get_pdf(param, url, filename) {
    frappe.dom.freeze(__("Generating PDF, please wait..."));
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
            let file_name = `${filename}.pdf`;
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
        })
        .finally(() => {
            // Remove the freeze message
            frappe.dom.unfreeze();
        });
}

function get_rebate_confirmation(frm) {
    let d = new frappe.ui.Dialog({
        title: "Payment Confirmation",
        static: true,
        fields: [

            {
                fieldtype: 'HTML',
                options: `
                    <div style="text-align: center;">
                        <p style='color: #164897;'>You will receive rebate on advance payment. Are you sure you want to proceed without getting any rebate?</p>
                    </div>
                `
            },
            {
                fieldtype: 'HTML',
                options: `
                    <div style="text-align: center;">
                        <button class="btn btn-primary" id="close" style="margin: 5px;">${__('Close')}</button>
                        <button class="btn btn-primary" id="continue-payment" style="margin: 5px;">${__('Pay')}</button>
                    </div>
                `
            }
        ]
    });
    d.$wrapper.find('#close').on('click', function () {
        d.hide();
    });

    d.$wrapper.find('#continue-payment').on('click', function () {
        _pay(frm)
        d.hide();
    });
    d.show();

}

function _pay(frm) {
    frm.save().then((r) => {
        if (cur_frm.doc.__islocal) {
            frappe.msgprint(_("Payment Collection not completed"))
        } else {
            frappe.call({
                method: "collect_water_charges",
                doc: frm.doc,
                freeze: true,
                callback: function (r) {
                    if (r.exc) {
                        frappe.msgprint(_("Payment Collection not completed"))
                    } else {
                        frm.reload_doc() // beacsuse It had been dbset
                        if (frm.doc.payment_status == "Completed") {
                            frm.trigger("get_payment_confirmation")
                        }
                    }
                }
            })
        }

    }).catch((error) => { });
}

function hide_pay_and_payment_method_section(frm) {
    if (frm.doc.is_garbage == 1) {
        frm.set_df_property("payment_method_section", "hidden", true);
        frm.refresh_field("payment_method_section");
        frm.set_df_property("pay", "hidden", true);
        frm.refresh_field("pay");
    }
}

// ------------------------------------------------------------------------------------------------------
//-----------------------------------------------Property ID KYC-----------------------------------------

let water_id_kyc_through_property_id = (frm) => {
    frappe.call({
        method: "water_id_kyc_through_property_id",
        doc: frm.doc,
        freeze: true,
        freeze_message: __("Validating via Property..."),
        callback: function (r) {
            frm.fields_dict['property_id'].input.onblur = undefined
        }
    });
}

let get_details_for_property_kyc = (frm) => {
    messages = []
    let kyc_data = frm.doc.__onload.water_kyc_data

    water_property_kyc_message = {}
    if (kyc_data.consumer_name.msg) {
        water_property_kyc_message.consumer_errormsg = kyc_data.consumer_name.msg
    }
    if (kyc_data.ward.msg) {
        water_property_kyc_message.ward_errormsg = kyc_data.ward.msg
    }
    messages.push(water_property_kyc_message)
    return messages

}

let show_update_dialog_for_property_kyc = async (frm) => {

    return new Promise((resolve) => {
        if (frm.doc.property_id && frm.doc.__onload.water_kyc_data) {
            messages = get_details_for_property_kyc(frm)
            let kyc_data = frm.doc.__onload.water_kyc_data
            let enable_update = kyc_data.consumer_name.verified && kyc_data.ward.verified

            let fields_dict = [
                {
                    fieldtype: 'HTML',
                    fieldname: 'message_list',
                    label: 'Messages',
                    reqd: 1
                },
                {
                    fieldtype: 'HTML',
                    fieldname: 'confirmation',
                    label: 'Confirmation',
                    reqd: 1
                },
                {
                    fieldtype: "Section Break",
                    fieldname: "section_1",
                },
                {
                    fieldtype: "Column Break",
                    fieldname: "column_break_1"
                },]

            if (enable_update) {
                fields_dict.push({
                    fieldtype: 'Button',
                    fieldname: 'confirm_button',
                    label: 'Update Property ID',
                    primary: true,
                    click: function () {
                        update_property_id(frm)
                        frm.set_df_property("property_id", "read_only", 1)
                        dialog.hide()
                        resolve("Done")
                    }
                },)
            }

            fields_dict = fields_dict.concat([{
                fieldtype: "Column Break",
                fieldname: "column_break_2"
            },
            {
                fieldtype: 'Button',
                fieldname: 'confirm_button',
                label: 'Discard',
                secondary: true,
                click: function () {
                    dialog.hide()
                    resolve("Discarded")
                }
            }])

            let dialog = new frappe.ui.Dialog({
                title: __('Update Property ID'),
                fields: fields_dict,
                static: true,
            });
            let messageHtml = '<ul>';
            messages.forEach(group => {
                for (let key in group) {
                    messageHtml += `<li>${group[key]}</li>`;
                }
            });
            messageHtml += '</ul>';
            dialog.fields_dict['message_list'].html(messageHtml);

            let confirmation = "<div class='mb-3'><strong class='text-danger'>"
            if (enable_update) {
                confirmation += __("Are you sure you want to update Property in Water Connection?")
            } else {
                confirmation += __("Mismatch found can't update Property in Water Connection.")
            }

            confirmation += "</strong></div>"
            dialog.fields_dict['confirmation'].html(confirmation)

            dialog.show();
        }
    });

};

let update_property_id = (frm) => {
    frappe.call({
        method: "update_property_id",
        doc: frm.doc,
        freeze: true,
        freeze_message: __("Upating water Ward and Zone..."),
        callback: () => {
            frm.refresh_fields()
            frappe.msgprint(__("Property ID updated successfully!"));
        }
    })
}

// ------------------------------------------------------------------------------------------
// --------------------------------------Samagra ID KYC -------------------------------------

let show_update_dialog_for_samagra_kyc = async (frm) => {
    water_tax.update_via_samagra_dialog(frm)
};

let show_update_dialog_for_mobile_number = async (frm) => { 
    water_tax.update_mobile_no_dialog(frm)
}

