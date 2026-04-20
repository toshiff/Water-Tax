
frappe.ui.form.on("Update Consumer Details", {
    onload: function (frm) {
        render_html_fields(frm);
        frm.get_field("details_of_applicant").grid.cannot_add_rows = true;
    },
    refresh(frm) {
        frm.disable_save();
        if (frm.is_new()) {
            frm.page.set_title("Update Consumer Details")
            if (frm.doc.water_connection) {
                get_water_connection_details(frm)
            }
        }
        if (!frm.doc.__islocal) {
            frm.set_df_property("update_button", "hidden", 1);
        }
        set_ward_filter(frm);
        set_zone_filter(frm);
        set_colony_filter(frm);
        set_pincode_filter(frm);

        set_usage_type_filter(frm);
        set_usage_sub_type_filter(frm);
        set_billing_type_filter(frm);
        set_connection_size_filter(frm);
       
    },
    same_as_connection_address: (frm) => {
        if (frm.doc.same_as_connection_address) {
            const field_maps = {
                house_no_english_corres: "house_no_english",
                house_no_hindi_corres: "house_no_hindi",
                locality_english_corres: "locality_english",
                locality_hindi_corres: "locality_hindi",
                ward_corres: "ward",
                colony_corres: "colony",
                zone_corres: "zone",
                city_corres: "city",
                postal_code_corres: "postal_code",
            };

            for (const [key, value] of Object.entries(field_maps)) {
                frm.set_value(key, frm.doc[value]);
                refresh_field(key);
            }
            frm.set_df_property("colony_corres", "hidden", 1);
            frm.set_df_property("colony_corres_name", "hidden", 0);


        } else {
            [
                "house_no_english_corres",
                "house_no_hindi_corres",
                "locality_english_corres",
                "locality_hindi_corres",
                "ward_corres",
                "colony_corres",
                "zone_corres",
                "city_corres",
                "postal_code_corres",
            ].forEach((field) => {
                frm.set_value(field, "");
                refresh_field(field);
            });
            frm.set_df_property("colony_corres", "hidden", 0);
            frm.set_df_property("colony_corres_name", "hidden", 1);
        }
    },
    property_type: async (frm) => {
      let rate = await get_tax_related_data();
      frm.set_value("rate", rate);
      refresh_field("rate");
    },
    connection_type: async (frm) => {
      let rate = await get_tax_related_data();
      frm.set_value("rate", rate);
      refresh_field("rate");
    },
    water_usage_type: async (frm) => {
      let rate = await get_tax_related_data();
      frm.set_value("rate", rate);
      refresh_field("rate");
  
      const fieldsToClear = [
        "connection_type",
        "billing_type",
        "connection_size",
        "water_usage_sub_type"
      ];
  
      if (!frm.doc.water_usage_type) {
        fieldsToClear.forEach(field => frm.set_value(field, ''));
        frm.refresh_fields(fieldsToClear);
      }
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
    water_usage_sub_type: async (frm) => {
      let rate = await get_tax_related_data();
      frm.set_value("rate", rate);
      refresh_field("rate");
    },

    
});

async function get_tax_related_data() {
  if (
    !(
      cur_frm.doc.ulb &&
      cur_frm.doc.connection_type &&
      cur_frm.doc.water_usage_sub_type &&
      cur_frm.doc.connection_size &&
      cur_frm.doc.billing_type &&
      cur_frm.doc.water_usage_type
    )
  )
    return;

  let resp = await frappe.call({
    method: "water_tax.api.tax_calculation.get_charges_data",
    args: {
      ulb: cur_frm.doc.ulb,
      connection_type: cur_frm.doc.connection_type,
      water_usage_type: cur_frm.doc.water_usage_type,
      water_usage_sub_type: cur_frm.doc.water_usage_sub_type,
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


function set_usage_type_filter(frm) {
    frm.set_query("water_usage_type", (doc) => {
        return {
            query: "water_tax.query.get_usage_type",
            filters: {
                ulb: frm.doc.ulb,
                property_type: frm.doc.property_type,
            },
        };
    });
}

function set_usage_sub_type_filter(frm) {
    frm.set_query("water_usage_sub_type", (doc) => {
        return {
            query: "water_tax.query.get_usage_sub_type",
            filters: {
                ulb: frm.doc.ulb,
                connection_type: frm.doc.connection_type,
                water_usage_type: frm.doc.water_usage_type,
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
                connection_type: frm.doc.connection_type,
                usage_sub_type: frm.doc.water_usage_sub_type,
                water_usage_type: frm.doc.water_usage_type,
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
                connection_type: frm.doc.connection_type,
                usage_sub_type: frm.doc.water_usage_sub_type,
                billing_type: frm.doc.billing_type,
                water_usage_type: frm.doc.water_usage_type,
            },
        };
    });
}

//address details ward filter
function set_ward_filter(frm) {
    frm.set_query("ward", function (doc) {
      if (!frm.doc.ulb) {
        frappe.msgprint(__("Please select ULB first."), __("Warning"));
        return {
          filters: [],
        };
      }
      return {
        query: "property_tax.controllers.queries.get_ward_filter",
        filters: {
          ulb_city_code: frm.doc.ulb
        },
      };
    });
  
    frm.set_query("ward_corres", function (doc) {
      if (!frm.doc.ulb) {
        frappe.msgprint(__("Please select ULB first."), __("Warning"));
        return {
          filters: [],
        };
      }
      return {
        query: "property_tax.controllers.queries.get_ward_filter",
        filters: {
          ulb_city_code: frm.doc.ulb
        },
      };
    });
  }
  
  function set_zone_filter(frm) {
    frm.set_query("zone", function (doc) {
      if (!frm.doc.ward) {
        frappe.msgprint(__("Please select Ward first."), __("Warning"));
        return {
          filters: [],
        };
      }
      return {
        query: "property_tax.controllers.queries.get_zone_filter",
        filters: {
          ulb_city_code: frm.doc.ulb
        },
      };
    });
  
    frm.set_query("zone_corres", function (doc) {
      if (!frm.doc.ward_corres) {
        frappe.msgprint(__("Please select Ward first."), __("Warning"));
        return {
          filters: [],
        };
      }
      return {
        query: "property_tax.controllers.queries.get_zone_filter",
        filters: {
          ulb_city_code: frm.doc.ulb
        },
      };
    });
  }
  
  //address details colony filter
  function set_colony_filter(frm) {
    frm.set_query("colony", function (doc) {
      if (!frm.doc.zone) {
        frappe.msgprint(__("Please select Zone first."), __("Warning"));
        return {
          filters: [],
        };
      }
      return {
        query: "property_tax.controllers.queries.get_colony_filter",
        filters: {
          ulb_city_code: frm.doc.ulb,
          ward: frm.doc.ward
        },
      };
    });
  
    frm.set_query("colony_corres", function (doc) {
      if (!frm.doc.zone_corres) {
        frappe.msgprint(__("Please select Zone first."), __("Warning"));
        return {
          filters: [],
        };
      }
      return {
        query: "property_tax.controllers.queries.get_colony_filter",
        filters: {
          ulb_city_code: frm.doc.ulb,
          ward: frm.doc.ward_corres
        },
      };
    });
  }
  
  //address details pincode filter
  function set_pincode_filter(frm) {
    frm.set_query("postal_code", function (doc) {
      if (!frm.doc.ward) {
        frappe.msgprint(__("Please select Ward first."), __("Warning"));
        return {
          filters: [],
        };
      }
      return {
        query: "water_tax.query.get_pincode_filter",
        filters: {
          ulb: frm.doc.ulb,
          ward: frm.doc.ward,
          zone: frm.doc.zone,
          colony: frm.doc.colony,
        },
      };
    });
  
    frm.set_query("postal_code_corres", function (doc) {
      if (!frm.doc.ward) {
        frappe.msgprint(__("Please select Ward first."), __("Warning"));
        return {
          filters: [],
        };
      }
      return {
        query: "water_tax.query.get_pincode_filter",
        filters: {
          ulb: frm.doc.ulb,
          ward: frm.doc.ward_corres,
          zone: frm.doc.zone_corres,
          colony: frm.doc.colony_corres,
        },
      };
    });
  }






function get_water_connection_details(frm) {
    frappe
        .call({
            method: "get_water_details",
            doc: frm.doc,
            freeze: true,
            freeze_message: __("Searching..."),
            callback: () => {
                frm.refresh_fields()
            }
        })
}
function render_html_fields(frm) {
    var update_button_html = `
    <div style="text-align: center;">
      <button type="button" class="btn btn-primary update-btn" style="
        width: 120px;
        height: 34.64px;
        border-radius: 4px;
      ">Update</button>
    </div>`;
    frm.fields_dict.update_button.$wrapper.html(update_button_html);
    frm.fields_dict.update_button.$wrapper
        .find(".update-btn")
        .on("click", function () {
            if (!document.getElementById("terms-checkbox").checked) {
                frappe.msgprint({
                    title: __('Missing Fields'),
                    indicator: "red",
                    message: __("Please Agree Terms and Conditions"),
                });
                return;
            }
            else {
                frappe.confirm('Do you want to update the changes in connection details ?',
                    () => {
                        update_consumer_details(frm);
                    }, () => {
                        frappe.show_alert({
                            message: __('Updation is cancelled!'),
                            indicator: 'red'
                        }, 5);
                    })

            }
        });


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
            frm.call({
                method: "confirm",
                doc: frm.doc,
                callback: function (r) {
                }
            })
            let meta = frappe.get_meta(frm.doc.doctype);
            let missingFields = [];
            var allFieldsValid = true;

            meta.fields.forEach((value) => {
                if (!["Section Break", "Column Break"].includes(value.fieldtype)) {
                    if (value.reqd && value.hidden == 0 && !frm.doc[value.fieldname]) {
                        allFieldsValid = false;
                        missingFields.push(value.label);
                    }
                    if ((value.fieldtype == "Table" || value.fieldtype == "Table MultiSelect") && value.reqd && value.hidden == 0) {
                        let child_table_data = frm.doc[value.fieldname] || [];
                        if (child_table_data.length === 0) {
                            allFieldsValid = false;
                            missingFields.push(value.label);
                        } else {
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

function update_consumer_details(frm) {
    frappe.call({
        method: "update_water_consumer_details",
        doc: frm.doc,
        callback: function (r) {
            if (r.message) {
                frappe.msgprint({
                    title: "Application Submitted",
                    indicator: "green",
                    message: `Details update completed for Water Connection ID ${frm.doc.water_connection}`,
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
}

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


