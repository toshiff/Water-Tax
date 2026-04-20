// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt
frappe.ui.form.on("Water Connection", {

  onload_post_render: function (frm) {

    togglePaymentMethodDetails(frm);
    $(document).on('change', 'input[name="payment_method"]', function() {
      togglePaymentMethodDetails(frm);
    });

    if (!frm.is_new()) {
      open_application_details_model(frm);
    }
  },

  after_save: async function(frm) {
    try {
      if (frm.doc.property != undefined || frm.doc.rental != undefined) {
        await frm.trigger("hide_n_show_child_table_fields");
      }
      if (frm.doc.property == undefined || frm.doc.search_by == "Without Property ID/Rental ID") {
        await frm.trigger("hide_n_show_child_without_propertyrental_table_fields");
      }
    } catch (error) {
      console.error("Error in before_load trigger:", error);
    }
  },
  
  hide_n_show_child_table_fields(frm) {
    setReadOnlyFields(frm, true);
  },

  hide_n_show_child_without_propertyrental_table_fields(frm) {
    setReadOnlyFields(frm, false);
  },

  before_load: async function(frm) {
    try {  
      if (frm.doc.property != undefined || frm.doc.rental != undefined) {
        await frm.trigger("hide_n_show_child_table_fields");
      }
      if (frm.doc.property == undefined || frm.doc.search_by == "Without Property ID/Rental ID") {
        await frm.trigger("hide_n_show_child_without_propertyrental_table_fields");
      }
    } catch (error) {
      console.error("Error in before_load trigger:", error);
    }
  },
  


  onload: function (frm) {
    frm.set_df_property("colony_name_corres", "hidden", 1);
    if (frm.doc.details_of_applicant.length === 1) {
      frm.doc.details_of_applicant[0].__checked = true;
      frm.refresh_field('details_of_applicant');
    }
    if (frm.doc.property || frm.doc.rental) {
      $('.btn.btn-xs.btn-danger.grid-remove-rows').hide();
      frm.set_df_property("details_of_applicant", "cannot_add_rows", true);
      frm.set_df_property("details_of_applicant", "cannot_delete_rows", true);
    }
    if (!frm.doc.rental && !frm.doc.property) {
      frm.set_df_property('reason', 'reqd', 1);
      //frm.set_df_property('details_property_type', 'reqd', 1);
      frm.set_df_property('property_type', 'reqd', 0);
      frm.trigger('reason');
    }
  },
  
  reason: function(frm) {
    //frm.toggle_reqd('remarks', frm.doc.reason === 'Other');   
    if (frm.doc.reason === 'Religious Institution') {
      frm.set_value('details_property_type', '2');
      frm.fields_dict.details_property_type.get_query = function(doc) {
          return {
              filters: [
                  ["name", "=", "2"] 
              ]
          };
      };
    } 
    else if (frm.doc.reason === 'Government Quarter') {
      frm.set_value('details_property_type', '1');

      frm.fields_dict.details_property_type.get_query = function(doc) {
        return {
            filters: [
                ["name", "=", "1"] 
            ]
        };
      };
    }
    else if (frm.doc.reason === "Slum area's property") {
      frm.set_value('details_property_type', '1');
      frm.fields_dict.details_property_type.get_query = function(doc) {
        return {
            filters: [
                ["name", "=", "1"] 
            ]
        };
      };
    }

  frm.refresh_field('details_property_type');   
},

  samagra: function (frm) {
    // Open Samagra ID dialog
    frappe.prompt({
      label: 'Samagra ID',
      fieldname: 'samagra_id',
      fieldtype: 'Data',
      reqd: 1
    }, function (values) {
      // Call server-side function to fetch details and send OTP
      frappe.call({
        method: 'enp_integration.samagra.get_details',
        args: {
          samagra_no: values.samagra_id
        },
        callback: function (r) {
          if (r.message) {
            // Function to open OTP dialog
            function openOtpDialog() {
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
                    mobile: r.message.mobileNumber
                  },
                  callback: function (response) {
                    if (response.message) {
                      // Successful OTP verification, add owner details
                      cur_frm.clear_table("details_of_applicant");
                      cur_frm.refresh_fields();
                      let owner_row = frm.add_child("details_of_applicant");
                      frappe.model.set_value(owner_row.doctype, owner_row.name, {
                        "applicant_name_english": r.message.Name,
                        "applicant_name_hindi": r.message.NameHi,
                        "email_id": r.message.emailAddress,
                        "mobile_number": r.message.mobileNumber,
                        "father_husband_name_english": r.message.fatherName,
                        "aadhar_number": r.message.aadhaarId,
                        "samagra_id": r.message.MemberID,
                      });
                      frm.refresh_field("details_of_applicant");
                    } else {
                      // OTP is invalid, notify user and re-open OTP dialog
                      frappe.msgprint(__('Invalid OTP, please try again.'));
                      openOtpDialog();
                    }
                  }
                });
              }, 'OTP Verification');
            }

            // Open OTP dialog for the first time
            openOtpDialog();
          }
        }
      });
    }, 'Enter Samagra ID');
  },
  before_workflow_action: async function (frm) {
    frappe.validated = false;
    try {
      await show_approval_modal(frm);
      frappe.validated = true;
    } catch (error) {
      console.error("Error during modal activity:", error);
      frappe.msgprint(__("Failed to save attachments and remarks."));
    }
  },
  
  validate(frm) {
    if (frm.is_new()) {
      if (frm.doc.property || frm.doc.rental) {
        const checked_rows = frm.doc.details_of_applicant.filter(row => row.__checked);
        if (checked_rows.length === 0) {
          frappe.msgprint(__('Please select at least one Owner in "Details of Applicant".'), __('Validation'));
          frappe.validated = false;
        } else {
          frm.doc.details_of_applicant = checked_rows;
          frm.refresh_field('details_of_applicant');
        }
      }
    }
    const allowedExtensions = ['jpg', 'png', 'svg', 'pdf'];
    const maxSize = 10 * 1024 * 1024; // 10 MB in bytes

    const fileFields = [
      frm.doc.other
    ];

    fileFields.forEach((fileField) => {
      if (fileField) {
        const fileName = fileField.name || fileField;
        const fileExtension = fileName.split('.').pop().toLowerCase();

        if (!allowedExtensions.includes(fileExtension)) {
          frappe.msgprint(__('Invalid file format: {0}. Supported formats are: {1}', [fileExtension, allowedExtensions.join(', ')]));
          frappe.validated = false;
          return;
        }

        if (fileField.size > maxSize) {
          frappe.msgprint(__('File size must be less than 10 MB.'));
          frappe.validated = false;
          return;
        }
      }
    });

    if (frm.doc.postal_code && (!/^\d{6}$/.test(frm.doc.postal_code))) {
      frappe.msgprint(__('Please enter a valid 6-digit postal-code.'));
      frappe.validated = false;
    }

    if (frm.doc.postal_code_corres && (!/^\d{6}$/.test(frm.doc.postal_code_corres))) {
      frappe.msgprint(__('Please enter a valid 6-digit postal-code.'));
      frappe.validated = false;
    }

    if (frm.doc.details_of_applicant) {
      frm.doc.details_of_applicant.forEach(child => {
        if (child.mobile_number && (!/^\d{10}$/.test(child.mobile_number))) {
          frappe.throw(__('Invalid mobile number: {0}', [child.mobile_number]));
          frappe.validated = false;
        }
      });
    }

    frappe.call({
      method: 'frappe.client.get_value',
      args: {
      'doctype': 'Water ULB Mapping',
      'filters': {'name': frm.doc.ulb},
      'fieldname': [
      'billing_period'
      ]
      },
      callback: function(r) {
      if (!r.exc) {
        frm.set_value("billing_cycle",r.message.billing_period);
        frm.refresh_fields("billing_cycle");
      }
      }
     });


  },
  other(frm) {
    const allowedExtensions = ['jpg', 'png', 'svg', 'pdf'];
    const fileField = frm.doc.other;
    const maxSize = 10 * 1024 * 1024; // 10 MB in bytes

    if (fileField) {
      const fileExtension = fileField.split('.').pop().toLowerCase();
      if (!allowedExtensions.includes(fileExtension) && fileField) {
        frappe.msgprint(__('Invalid file format: {0}. Supported formats are: {1}', [fileExtension, allowedExtensions.join(', ')]));
        frappe.validated = false;
      }
    }

    if (fileField && fileField.size > maxSize) {
      frappe.msgprint(__('File size must be less than 10 MB.'));
      frappe.validated = false;
    }
  },
  postal_code(frm) {
    if (frm.doc.postal_code && (!/^\d{6}$/.test(frm.doc.postal_code))) {
      frappe.msgprint(__('Please enter a valid 6-digit postal-code.'));
    }
  },
  postal_code_corres(frm) {
    if (frm.doc.postal_code_corres && (!/^\d{6}$/.test(frm.doc.postal_code_corres))) {
      frappe.msgprint(__('Please enter a valid 6-digit postal-code.'));
    }
  },
  refresh(frm) {
   
    if (frm.doc.details_of_applicant.length === 1) {
      frm.doc.details_of_applicant[0].__checked = true;
      frm.refresh_field('details_of_applicant');
    }
    if (frm.doc.property || frm.doc.rental) {
      frm.set_df_property("details_of_applicant", "cannot_add_rows", true);
      frm.set_df_property("details_of_applicant", "cannot_delete_rows", true);
    }
      // Handle row click for checkbox selection
      frm.fields_dict.details_of_applicant.grid.wrapper.on('click', '.grid-row', function () {
        let $row = $(this);
        let rowIndex = $row.data('idx');
      
        frm.doc.details_of_applicant.forEach(row => {
          row.__checked = row.idx === rowIndex;
        });
      
        frm.refresh_field('details_of_applicant');
      });

      // Button selection logic
      window.selectButton = function (selectedId) {
        const buttons = document.querySelectorAll('.button-group button');
        buttons.forEach(button => {
          if (button.id === selectedId) {
            button.classList.remove('btn-default');
            button.classList.add('btn-primary');
            frm.set_value('selected_button', selectedId);
          } else {
            button.classList.remove('btn-primary');
            button.classList.add('btn-default');
          }
        });
      };
    
    $(frm.fields_dict['samagra'].wrapper).find('button').css({
      'background-color': '#164897',
      'color': 'white'
  });
  $(frm.fields_dict['aadhar'].wrapper).find('button').css({
    'background-color': '#164897',
    'color': 'white'
  });
    if (frm.is_new()) {
      frm.page.set_title("New Connection Form")
      if(!frm.doc.property && !frm.doc.rental) {
        cur_frm.fields_dict['details_of_applicant'].grid.wrapper.find('.grid-add-row').hide();
        cur_frm.fields_dict['details_of_applicant'].grid.wrapper.find('.grid-remove-rows').hide();
      }
    }
    frm.disable_save();

    cur_frm.cscript.water_usage_type = function () {
      if (frm.doc.connection_size) {
        cur_frm.set_value("property_type", "");
        cur_frm.set_value("connection_type", "");
        cur_frm.set_value("billing_type", "");
        cur_frm.set_value("connection_size", "");
        cur_frm.set_value("water_usage_sub_type", "");
      }
    }

    if (frm.doc.property) {
      frm.set_value("search_by", "Property ID");
      frm.refresh_field("search_by");
      frm.set_value("search_by2", "Property ID");
      frm.refresh_field("search_by2");
      frm.set_value("search_by3", "Property ID");
      frm.refresh_field("search_by3");
    } else if (frm.doc.rental) {
      frm.set_value("search_by", "Rental ID");
      frm.refresh_field("search_by");
      frm.set_value("search_by2", "Rental ID");
      frm.refresh_field("search_by2");
      frm.set_value("search_by3", "Rental ID");
      frm.refresh_field("search_by3");
    } else {
      frm.set_value("search_by", "Without Property ID/Rental ID");
      frm.refresh_field("search_by");
      frm.set_value("search_by2", "Without Property ID/Rental ID");
      frm.refresh_field("search_by2");
      frm.set_value("search_by3", "Without Property ID/Rental ID");
      frm.refresh_field("search_by3");
    }

    //Diffrent address details field filter
    set_ward_filter(frm);
    set_zone_filter(frm);
    set_colony_filter(frm);
    set_pincode_filter(frm);
    //set_connection_type_filter(frm);
    set_property_type_filter(frm);
    if(!frm.doc.property && !frm.doc.rental) {
      set_usage_type_filter2(frm);
    }else{
      set_usage_type_filter(frm);
    }
     
    set_usage_sub_type_filter(frm);
    set_billing_type_filter(frm);
    set_connection_size_filter(frm);

    cur_frm.$wrapper
      .find('button[data-fieldname="preview"]')
      .addClass("btn-primary");

    cur_frm.$wrapper.find('button[data-fieldname="preview"]').css({
      display: "block",
      margin: "0 auto",
    });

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

      var termsLink = document.getElementById("terms-link");
      if (termsLink) {
        termsLink.addEventListener("click", function () {
          window.showDialog();
        });
      }
    }


    if (frm.is_new() && frm.doc.property) {
      frm.set_df_property("section_break_eocm", "hidden", 1);
      frm.set_df_property("section_break_ysye", "hidden", 1);
      frm.set_df_property("property_type_name", "hidden", 1);

      frappe
        .call({
          method: "water_tax.api.property.get_property_details",
          args: {
            property_id: frm.doc.property,
          },
        })
        .then((resp) => {
          frm.doc.details_of_applicant = [];
          if (resp.message) {
            resp?.message?.map((row) => {
              if (row.colony) frm.set_df_property("colony", "hidden", 1);
              if (row.colony) frm.set_df_property("colony_name", "hidden", 0);
              if (!row.colony) frm.set_df_property("colony", "hidden", 0);
              if (!row.colony) frm.set_df_property("colony_name", "hidden", 1);

              row?.property_owner_details?.map((item) => {
                frm.add_child("details_of_applicant", {
                  applicant_name_hindi: item.owner_name_in_hindi,
                  applicant_name_english: item.owner_name,
                  father_husband_name_english:
                    item.father_husband_name_in_english,
                  father_husband_name_hindi: item.father_husband_name_in_hindi,
                  relation: item.relation,
                  mobile_number: item.mobile_no,
                  email_id: item.email_id,
                  samagra_id: item.samagarh_id,
                  aadhar_number: item.aadhar,
                });

                if (
                  item.owner_name_in_hindi &&
                  item.owner_name &&
                  item.father_husband_name_in_english &&
                  item.father_husband_name_in_hindi &&
                  item.mobile_no &&
                  item.email_id &&
                  item.samagarh_id &&
                  item.aadhar
                ) {
                }
              });
              refresh_field("details_of_applicant");
              frm.set_value("house_no_english", row.house_no);
              frm.set_value("locality_english", row.locality);
              frm.set_value("zone", row.zone);
              frm.set_value("ward", row.ward_no);
              frm.set_value("colony", row.colony);
              frm.set_value("city", row.city);
              frm.set_value("postal_code", row.postal_code);
              frm.set_value("ulb", row.ulb_city_code);


              // if (frm.doc.house_no_english)
              //   frm.set_df_property("house_no_english", "read_only", 1);
              // if (frm.doc.locality_english)
              //   frm.set_df_property("locality_english", "read_only", 1);
              if (frm.doc.zone) frm.set_df_property("zone", "read_only", 1);
              if (frm.doc.ward) frm.set_df_property("ward", "read_only", 1);
              if (frm.doc.colony) frm.set_df_property("colony", "read_only", 1);
              if (frm.doc.city) frm.set_df_property("city", "read_only", 1);
              if (frm.doc.postal_code)
                frm.set_df_property("postal_code", "read_only", 1);
              if (frm.doc.ulb_city_code)
                frm.set_df_property("ulb_city_code", "read_only", 1);

              let usage_type_from_property = [];
              if (row.property_details && row.property_details.length) {
                row.property_details.map((ele) => {
                  usage_type_from_property.push(ele.usage_type);
                });
              }
              usage_type_from_property = [...new Set(usage_type_from_property)];

              if (usage_type_from_property.length > 0) {
                frm.set_query("property_type", () => {
                  return {
                    filters: {
                      name: ["in", usage_type_from_property],
                    },
                  };
                });
              }

              if (usage_type_from_property.length === 1) {
                frm.set_value("property_type", usage_type_from_property[0]);
              }

              refresh_field([
                "house_no_english",
                "locality_english",
                "zone",
                "ward",
                "colony",
                "city",
                "postal_code",
                "ulb",
                "ulb_name",
              ]);
            });
          }
        });
    }
    else if (frm.is_new() && frm.doc.rental) {
      frm.set_df_property("section_break_eocm", "hidden", 1);
      frm.set_df_property("section_break_ysye", "hidden", 1);
      frm.set_value("property_type","2");
      frm.set_df_property("property_type", "hidden", 1);
      frm.set_df_property("property_type_name", "read_only", 1);
      
      frappe.call({
        method: "water_tax.api.property.get_rental_details",
        args: {
          rental_id: frm.doc.rental,
        },
      }).then((resp) => {
        frm.doc.details_of_applicant = [];
        if (resp.message) {
          resp.message.forEach((row) => {
            if (row.shop_colony) frm.set_df_property("colony", "hidden", 1);
            if (row.shop_colony) frm.set_df_property("colony_name", "hidden", 0);
            if (!row.shop_colony) frm.set_df_property("colony", "hidden", 0);
            if (!row.shop_colony) frm.set_df_property("colony_name", "hidden", 1);
            frm.add_child("details_of_applicant", {
              applicant_name_english: row.name1,
              father_husband_name_english: row.father_name,
              relation: row.relation,
              mobile_number: row.mobile_number,
              email_id: row.email_id,
              samagra_id: row.samagra_id,
              aadhar_number: row.aadhar_number,
            });

            // Set fields as read-only if values exist
            if (
              row.name1 &&
              row.father_name &&
              row.mobile_number &&
              row.email_id &&
              row.samagra_id &&
              row.aadhar_number
            ) {
              //frm.set_df_property("details_of_applicant", "read_only", 1);
            }
            frm.fields_dict['house_no_english'].df.label = 'Shop No.';
            // Set other property fields
            frm.set_value("house_no_english", row.shop_no);
            frm.set_value("locality_english", row.shop_locality);
            frm.set_value("zone", row.shop_zone);
            frm.set_value("ward", row.shop_ward);
            frm.set_value("colony", row.shop_colony);
            frm.set_value("city", row.shop_city);
            frm.set_value("postal_code", row.shop_postal_code);
            frm.set_value("ulb", row.ulb);

            if (frm.doc.house_no_english) frm.set_df_property("house_no_english", "read_only", 1);
            if (frm.doc.locality_english) frm.set_df_property("locality_english", "read_only", 1);
            if (frm.doc.zone) frm.set_df_property("zone", "read_only", 1);
            if (frm.doc.ward) frm.set_df_property("ward", "read_only", 1);
            if (frm.doc.colony) frm.set_df_property("colony", "read_only", 1);
            if (frm.doc.city) frm.set_df_property("city", "read_only", 1);
            if (frm.doc.postal_code) frm.set_df_property("postal_code", "read_only", 1);
            if (frm.doc.ulb) frm.set_df_property("ulb", "read_only", 1);
          });


          refresh_field("details_of_applicant");
          refresh_field([
            "house_no_english",
            "locality_english",
            "zone",
            "ward",
            "colony",
            "city",
            "postal_code",
            "ulb",
            "ulb_name",
          ]);
        }
      });
    } else if (frm.is_new() && !frm.doc.rental && !frm.doc.property) {
      frm.set_df_property("colony", "hidden", 0);
      frm.set_df_property("colony_name", "hidden", 1);
      frm.set_df_property("property_type_name", "hidden", 1);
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
      "property_type",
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
  same_as_connection_address: (frm) => {
    if (frm.doc.same_as_connection_address) {
      const fields = [
        'house_no_english_corres',
        'locality_english_corres',
        'zone_corres',
        'ward_corres',
        'colony_corres',
        'city_corres',
        'postal_code_corres',
        'colony_name1_corres'
      ];

      fields.forEach(field => {
        frm.set_df_property(field, 'read_only', 1);
      });


      const field_maps = {
        house_no_english_corres: "house_no_english",
        locality_english_corres: "locality_english",
        zone_corres: "zone",
        ward_corres: "ward",
        colony_corres: "colony",
        city_corres: "city",
        postal_code_corres: "postal_code",
        colony_name1_corres: "colony_name1"
      };

      for (const [key, value] of Object.entries(field_maps)) {
        frm.set_value(key, frm.doc[value]);
        refresh_field(key);
      }
 
      frm.set_df_property("colony_corres", "hidden", 1);
      frm.set_df_property("colony_name_corres", "hidden", 0);
      if (frm.doc.colony_corres) {
        frappe.db.get_value('Colony', frm.doc.colony_corres, 'colony')
          .then(response => {
            if (response.message) {
              frm.set_value('colony_name_corres', response.message.colony);
            } else {
              frm.set_value('colony_name_corres', '');
            }
          });
      } else {
        frm.set_value('colony_name_corres', '');
      }

    } else {
      const fields = [
        'house_no_english_corres',
        'locality_english_corres',
        'zone_corres',
        'ward_corres',
        'colony_corres',
        'city_corres',
        'postal_code_corres'
      ];
      frm.set_df_property("colony_name_corres", "hidden", 1);
      frm.set_df_property("colony_corres", "hidden", 0);
      fields.forEach(field => {
        frm.set_df_property(field, 'read_only', 0);
      });

      [
        "house_no_english_corres",
        "locality_english_corres",
        "zone_corres",
        "ward_corres",
        "colony_corres",
        "city_corres",
        "postal_code_corres",
      ].forEach((field) => {
        frm.set_value(field, "");
        refresh_field(field);
      });
    }
  },
  async ward(frm) {
    let zone = (
      await frappe.db.get_value(
        "ULB Ward Zone Mapping",
        { ulb_city_code: frm.doc.ulb, ward: frm.doc.ward },
        "zone"
      )
    ).message.zone;
    if (zone) {
      frm.set_value("zone", zone);
    }

    let colony = (
      await frappe.db.get_value(
        "ULB Ward Zone Mapping",
        { ulb_city_code: frm.doc.ulb, ward: frm.doc.ward, zone: frm.doc.zone },
        "colony"
      )
    ).message.colony;
    if (!frm.doc.colony && colony) {
      frm.set_value("colony", colony);
    }
  },
  async colony(frm) {
    if(frm.doc.ward) {
    let [postal_code_result, city_result] = await Promise.all([
      frappe.db.get_value("ULB Ward Zone Mapping", {
        ulb_city_code: frm.doc.ulb,
        ward: frm.doc.ward,
        zone: frm.doc.zone,
        colony: frm.doc.colony,
      }, "pincode"),

      frappe.db.get_value("ULB Ward Zone Mapping", {
        ulb_city_code: frm.doc.ulb,
        ward: frm.doc.ward,
        zone: frm.doc.zone,
        colony: frm.doc.colony,
      }, "city")
    ]);

    let postal_code = postal_code_result.message.pincode;
    let city = city_result.message.city;

    if (postal_code) {
      frm.set_value("postal_code", postal_code);
    } else {
      frm.set_value("postal_code", "");
    }
    if (city) {
      frm.set_value("city", city);
    } else {
      frm.set_value("city", "");
    }
    }else{
      let ward = (
        await frappe.db.get_value(
          "ULB Ward Zone Mapping",
          { ulb_city_code: frm.doc.ulb, colony: frm.doc.colony },
          "ward"
        )
      ).message.ward;
      if (ward) {
        frm.set_value("ward", ward);
      }
  
      let zone = (
        await frappe.db.get_value(
          "ULB Ward Zone Mapping",
          { ulb_city_code: frm.doc.ulb, colony: frm.doc.colony, ward: frm.doc.ward },
          "zone"
        )
      ).message.zone;
      if (zone) {
        frm.set_value("zone", zone);
      }
    }

  },

  preview: (frm) => {
    if (frm.doc.details_of_applicant.length === 1) {
      frm.doc.details_of_applicant[0].__checked = true;
      frm.refresh_field('details_of_applicant');
    }
    if (frm.doc.property || frm.doc.rental) {
      const checked_rows = frm.doc.details_of_applicant.filter(row => row.__checked);
      if (checked_rows.length === 0) {
        frappe.throw(__('Please select at least one Owner in "Details of Applicant".'), __('Validation'));
        frappe.validated = false;
      } else {
        frm.doc.details_of_applicant = checked_rows;
        frm.refresh_field('details_of_applicant');
      }
  }

    const termsCheckbox = document.getElementById("terms-checkbox");
    if (termsCheckbox && !termsCheckbox.checked) {
      frappe.msgprint(__('Please agree to the Terms and Conditions.'));
      return;
    }
    
    // Call the function to render the preview popup
    render_preview_popup(frm);
  },

});

frappe.ui.form.on('Water Connection', {
  colony: function (frm) {
    if (frm.doc.city == "") {
      frm.set_df_property("city", "read_only", 0);
    }
    if (frm.doc.postal_code == "") {
      frm.set_df_property("postal_code", "read_only", 0);
    }
    if (frm.doc.postal_code) {
      frm.set_df_property("postal_code", "read_only", 1);
    }
    if (frm.doc.colony) {
      frappe.db.get_value('Colony', frm.doc.colony, 'colony')
        .then(response => {
          if (response.message) {
            frm.set_value('colony_name', response.message.colony);
          } else {
            frm.set_value('colony_name', '');
          }
        });
    } else {
      frm.set_value('colony_name', '');
    }
  },
  colony_corres: function (frm) {
    if (frm.doc.colony_corres) {
      frappe.db.get_value('Colony', frm.doc.colony_corres, 'colony')
        .then(response => {
          if (response.message) {
            frm.set_value('colony_name_corres', response.message.colony);
          } else {
            frm.set_value('colony_name_corres', '');
          }
        });
    } else {
      frm.set_value('colony_name_corres', '');
    }
  }
});


frappe.ui.form.on('Water Applicant Details', {
  mobile_number: function (frm, cdt, cdn) {
    let child = locals[cdt][cdn];
    if (child.mobile_number && (!/^\d{10}$/.test(child.mobile_number))) {
      frappe.throw(__('Invalid mobile number: {0}', [child.mobile_number]));
      frappe.validated = false;
    }
  }
});

frappe.ui.form.on("Water Property Details", {
  form_render: (frm, cdt, cdn) => {
    cur_frm.$wrapper
      .find('a[id="water-connection-details_of_applicant_tab-tab"]')
      .click();
    setTimeout(() => {
      $(document)
        .find('div[id="body"]')
        .children('div[id="freeze"]')
        .removeClass("in");
    }, 500);
  },
});

frappe.ui.form.on("Water Applicant Details", {
  applicant_name_english: (frm, cdt, cdn) => {
    validate_language_field(
      cdt,
      cdn,
      "english",
      "applicant_name_english",
      "Applicant Name is not in correct format"
    );
  },
  applicant_name_hindi: (frm, cdt, cdn) => {
    validate_language_field(
      cdt,
      cdn,
      "hindi",
      "applicant_name_hindi",
      "Applicant Name is not in correct format"
    );
  },
  father_husband_name_english: (frm, cdt, cdn) => {
    validate_language_field(
      cdt,
      cdn,
      "english",
      "father_husband_name_english",
      "Father/Husband Name is not in correct format"
    );
  },
  father_husband_name_hindi: (frm, cdt, cdn) => {
    validate_language_field(
      cdt,
      cdn,
      "hindi",
      "father_husband_name_hindi",
      "Father/Husband Name is not in correct format"
    );
  },
});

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

function set_connection_type_filter(frm) {
  frm.set_query("connection_type", (doc) => {
    return {
      query: "water_tax.query.filter_query.get_connection_type",
      filters: {
        ulb: frm.doc.ulb,
        usage_type: frm.doc.property_type,
      },
    };
  });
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

function set_usage_type_filter2(frm) {
  frm.set_query("water_usage_type", (doc) => {
    return {
      query: "water_tax.query.filter_query.get_usage_type2",
      filters: {
        ulb: frm.doc.ulb,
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
      for_fees: true,
      for_connection:true
    },
  });

  return resp?.message;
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

//address details zone filter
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
        },
        {
          fieldname: "reason",
          label: "Reason",
          fieldtype: "Select",
          options: [
            "",
            "Improper Documents",
            "Attachment Missed",
            "Wrong Information",
          ],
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
            "water_tax.water_tax.doctype.water_connection.water_connection.save_approval_attachments",
          args: {
            docname: frm.doc.name,
            attachment: values.attachment,
            remarks: values.reason + " - " + values.remarks,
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

let render_preview_popup = (frm) => {
  let d = new frappe.ui.Dialog({
    title: "Preview",
    fields: [
      {
        label: "Owner Details",
        fieldname: "property_owner_details",
        fieldtype: "HTML",
        options: render_property_owner_details(frm),
      },
      {
        label: "Connection Address",
        fieldname: "connection_address",
        fieldtype: "HTML",
        options: render_connection_address(frm),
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
        options: render_water_connection(frm),
      },
      {
        label: "Attachment",
        fieldname: "attachment",
        fieldtype: "HTML",
        options: render_attachment(frm),
      },
      {
        label: "Addition Attachment",
        fieldname: "attachment",
        fieldtype: "HTML",
        options: getAttachmentsReasonWise(frm),
      },
    ],
    size: "extra-large",
    primary_action_label: "Submit",
    primary_action(values) {
      // Confirmation alert
      frappe.confirm(
        "Are you sure you want to submit the form?",
        () => {
          if (frm.doc.property) {
            frm.set_value("processed_by", "Property ID");
            frm.refresh_field("processed_by");
          } else if (frm.doc.rental) {
            frm.set_value("processed_by", "Rental ID");
            frm.refresh_field("processed_by");
          } else {
            frm.set_value("processed_by", "Without Property ID/Rental ID");
            frm.refresh_field("processed_by");
          }

          frm
            .save()
            .then(() => {
              d.hide();
              let formId = frm.doc.name;
              let overlay = document.createElement("div");
              overlay.id = "overlay";
              overlay.style.position = "fixed";
              overlay.style.top = "0";
              overlay.style.left = "0";
              overlay.style.width = "100%";
              overlay.style.height = "100%";
              overlay.style.backgroundColor = "rgba(0, 0, 0, 0.5)";
              overlay.style.zIndex = "9999";
              overlay.style.display = "flex";
              overlay.style.justifyContent = "center";
              overlay.style.alignItems = "center";
              overlay.innerHTML = `
                <div style="background: white; padding: 20px; border-radius: 8px; text-align: center;">
                  <p>
                    Your Application Number ${formId} has been successfully generated and sent to your registered mobile number and email ID. 
                  </p>
                  <br/>
                  <button id="redirect-button" style="
                    margin-top: 10px;
                    padding: 10px 20px;
                    background-color: #007bff;
                    color: white;
                    border: none;
                    border-radius: 5px;
                    cursor: pointer;
                  ">OK</button>
                </div>
              `;
              document.body.appendChild(overlay);
              document.getElementById("redirect-button").onclick = function () {
                document.body.removeChild(overlay);
                frappe.set_route("/app/water-charges");
              };
            })
            .catch((err) => {
              frappe.msgprint("There was an error saving the form. Please try again.");
              console.error(err);
            });
        },
        () => {
          // User cancelled
        }
      );
    },
  });

  d.$wrapper.find(".modal-footer").css("justify-content", "center");

  d.show();
  setTimeout(() => {
    let checkbox = document.getElementById("preview-terms-checkbox");
    if (checkbox && frm.termsChecked) {
      checkbox.checked = true;
    }
  }, 200);
};


let render_details_of_applicant = (frm) => {
  let html = "";
  // Check if property or rental exists to determine whether the Hindi name column should be rendered
  const renderHindiColumn = frm.doc.property || frm.doc.rental;

  // Loop through each applicant and build the table rows
  frm.doc.details_of_applicant.forEach((row) => {
    html += `<tr>`;

    // Render applicant name in English only if it exists
    if (row.applicant_name_english) {
      html += `<td>${row.applicant_name_english}</td>`;
    }

    // Render applicant name in Hindi only if the column is enabled and the value exists
    if (renderHindiColumn && row.applicant_name_hindi) {
      html += `<td>${row.applicant_name_hindi}</td>`;
    }

    // Render father/husband name in English only if it exists
    if (row.father_husband_name_english) {
      html += `<td>${row.father_husband_name_english}</td>`;
    }

    // Render father/husband name in Hindi only if the column is enabled and the value exists
    if (renderHindiColumn && row.father_husband_name_hindi) {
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


let render_property_owner_details = (frm) => {
  const renderHindiColumn = frm.doc.property || frm.doc.rental;
  return `
     <div class="frappe-control">
    <div class="form-section">
    <h5 class="form-section-heading">${frm.doc.property ? "Submitted Using : Property ID" : ""} </h5>
    <h5 class="form-section-heading">${frm.doc.rental ? "Submitted Using: Rental ID" : ""}</h5>
    <h5 class="form-section-heading">
    ${!frm.doc.property && !frm.doc.rental ? "Submitted Using: Without Property ID/Rental ID" : ""} 
    <br>
    ${frm.doc.reason ? `Reason: ${frm.doc.reason}` : ""}
    </h5>
   <h5 class="form-section-heading" style="text-decoration: underline;"> Applicant Details</h5>
     <table class="table table-bordered">
    <thead style="background-color: #eef2ff; color: #000000;">
    ${frm.doc.details_of_applicant.some(row => row.applicant_name_english) ? 
      `<th>Name</th>` : ``}
    ${renderHindiColumn && frm.doc.details_of_applicant.some(row => row.applicant_name_hindi)? '<th>आवेदक का नाम</th>' : ''}
    ${frm.doc.details_of_applicant.some(row => row.father_husband_name_english) ? 
                `<th>Father/Husband Name</th>` : ``}
    ${renderHindiColumn && frm.doc.details_of_applicant.some(row => row.father_husband_name_hindi) ? '<th> पिता/पति का नाम </th>' : ''}
    ${frm.doc.details_of_applicant.some(row => row.relation) ? 
      `<th>Relation</th>` : ``}
    ${frm.doc.details_of_applicant.some(row => row.mobile_number) ? 
        `<th>Mobile No</th>` : ``}
    ${frm.doc.details_of_applicant.some(row => row.email_id) ? 
        `<th>Email ID</th>` : ``}
    ${frm.doc.details_of_applicant.some(row => row.samagra_id) ? 
        `<th>Samagra ID</th>` : ``}
    ${frm.doc.details_of_applicant.some(row => row.aadhar_number) ? 
      `<th>Aadhar No</th>` : ``}
    </thead>
    <tbody>
    ${render_details_of_applicant(frm)}
    </tbody>
    </table>
    </div>
    </div>
    `;
  
};

let render_connection_address = (frm) => {
  return `
    <div class="frappe-control">
    <div class="form-section">
      <h5 class="form-section-heading" style="text-decoration: underline;">Connection Address</h5>
    
    
    <div class="row">
    
      <div class="col-md-12" style="padding: 2px;">
     <textarea style="background-color: #f3f3f3;" class="form-control" readonly rows="4" cols="50">
${frm.doc.house_no_english + ", Ward : " + frm.doc.ward + ", Zone: " +
    frm.doc.zone + ", " + frm.doc.colony_name + ", " + frm.doc.locality_english + ", " + frm.doc.postal_code + ", " + frm.doc.city}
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
${frm.doc.house_no_english_corres + ", Ward : " + frm.doc.ward_corres + ", Zone: " +
    frm.doc.zone_corres + ", " + frm.doc.colony_name_corres + ", " + frm.doc.locality_english_corres + ", " + frm.doc.postal_code_corres + ", " + frm.doc.city_corres}
</textarea>
      </div>
      </div>

    </div>
    </div>
    `;
};

let render_water_connection = (frm) => {
  let html = `
    <div class="frappe-control">
    <div class="form-section">
      <h5 class="form-section-heading" style="text-decoration: underline;">Water Connection & Usage Details</h5>
  `;

  if (frm.doc.property || frm.doc.rental) {
    html += `
      <div class="row mb-3">
        <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
          <label> <span style="color:black;">Property Type :  </span>${frm.doc.property_type_name || 'Not Available'}</label>
        </div>
      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Connection Type : </span>${frm.doc.connection_type || 'Not Available'}</label>
      </div>

      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Water Usage Type : </span>${frm.doc.water_usage_type || 'Not Available'}</label>
      </div>

      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Sub Type : </span>${frm.doc.water_usage_sub_type || 'Not Available'}</label>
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
        <label> <span style="color:black;">Connection Type : </span>${frm.doc.connection_type || 'Not Available'}</label>
      </div>

      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Water Usage Type : </span>${frm.doc.water_usage_type || 'Not Available'}</label>
      </div>

      <div class="col-md-3" style="padding-left: 15px; padding-top: 5px; padding-right: 5px; padding-bottom: 5px;">
        <label> <span style="color:black;">Sub Type : </span>${frm.doc.water_usage_sub_type || 'Not Available'}</label>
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


function getAttachmentsReasonWise(frm) {
  if (frm.doc.reason == "Religious Institution" && frm.doc.search_by == "Without Property ID/Rental ID") {
        return `
        <div class="col-md-12">
        <div class="row mb-3">
     
          <div class="col-md-3" style="padding: 5px;">
          <label> Religious Establishment Certificate </label>
          <input style="background-color: #f3f3f3;" class="form-control" readonly value= "${frm.doc.religious_establishment_certificate || ""
        }"/>
          </div>
        </div>
      </div>    
  `;

  }
  else if (frm.doc.reason == "Slum area's property" && frm.doc.search_by == "Without Property ID/Rental ID") {
    return `
    <div class="col-md-12">
    <div class="row mb-3">
 
      <div class="col-md-3" style="padding: 5px;">
      <label>  Slum Residence Proof </label>
      <input style="background-color: #f3f3f3;" class="form-control" readonly value= "${frm.doc.slum_residence_proof || ""
    }"/>
      </div>
      <div class="col-md-3" style="padding: 5px;">
      <label>  Slum No </label>
      <input style="background-color: #f3f3f3;" class="form-control" readonly value= "${frm.doc.slum_no || ""
    }"/>
      </div>
    </div>
  </div>    
`;

}
else if (frm.doc.reason == "Government Quarter" && frm.doc.search_by == "Without Property ID/Rental ID") {
  return `
  <div class="col-md-12">
  <div class="row mb-3">

    <div class="col-md-3" style="padding: 5px;">
    <label>   Possession Certificate (Adhipatya)  </label>
    <input style="background-color: #f3f3f3;" class="form-control" readonly value= "${frm.doc.possession_c || ""
  }"/>
    </div>
  </div>
</div>    
`;

}
  return '';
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
      Terms and Conditions:<br>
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


const style = document.createElement('style');
style.type = 'text/css';

// Define the CSS class
const css = `
.blur {
    filter: blur(5px);
    transition: filter 0.3s ease;
}
`;

// Append the CSS to the <style> element
style.appendChild(document.createTextNode(css));

// Append the <style> element to the <head>
document.head.appendChild(style);

let mspin = 0;

//open popup for displaying application details
async function open_application_details_model(frm) {
  let methods = await check_and_get_other_payment_method(frm)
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
        options: generate_action_html(frm, methods),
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
        read_only: true,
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
        read_only: true,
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
        read_only: true,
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
        get_query() {
          return {
            query: "water_tax.query.get_usage_type",
            filters: {
              ulb: frm.doc.ulb,
              connection_type: dialog.get_value("connection_type"),
            },
          };
        },
        read_only: true,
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
        label: "Monthly Rate",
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
        fieldname: "sb11",
        label: "Site Inspection Conducted ",
        fieldtype: "Section Break",
        hidden: true,
      },
      {
        fieldname: "si1",
        label: "Pipe line from where the connection will be made",
        fieldtype: "Data",
      },
      {
        fieldname: "si5",
        label: "Distribution details and bar pressure",
        fieldtype: "Data",
      },
      {
        fieldname: "si9",
        label: "Whether there is proper distribution relationship or not",
        fieldtype: "Data",
      },
      {
        fieldname: "cbi1",
        fieldtype: "Column Break",
      },
      {
        fieldname: "si2",
        label: "Number of houses already connected to this line",
        fieldtype: "Data",
      },
      {
        fieldname: "si6",
        label: "Requirement of usage",
        fieldtype: "Data",
      },
      {
        fieldname: "si10",
        label: "Whether water is used for bathing or other purposes",
        fieldtype: "Data",
      },
      {
        fieldname: "cbi2",
        fieldtype: "Column Break",
      },
      {
        fieldname: "si3",
        label: "Other public taps",
        fieldtype: "Data",
      },
      {
        fieldname: "si7",
        label: "Water measuring device",
        fieldtype: "Select",
        options: "\nMeter\nTap Rate"
      },
      {
        fieldname: "si11",
        label: "Height where water will be supplied through the tap",
        fieldtype: "Data",
      },
      {
        fieldname: "cbi3",
        fieldtype: "Column Break",
      },
      {
        fieldname: "si4",
        label: "Any other requirement",
        fieldtype: "Data",
      },
      {
        fieldname: "si8",
        label: "Water house or full tap requirement: If children or calves are there, their number and age",
        fieldtype: "Data",
      },
      {
        fieldname: "si12",
        label: "How much road needs to be dug",
        fieldtype: "Data",
      },

      //new connection demand(action tab)
      {
        fieldname: "sb5",
        label: "New Connection Demand",
        fieldtype: "Section Break",
        hidden: true,
      },

      {
        fieldname: "security_deposit",
        label: "Security Deposit",
        fieldtype: "Float",
      },
      {
        fieldname: "meterial_charges",
        label: "Material Charges",
        fieldtype: "Float",
      },
      {
        fieldname: "other_charges",
        label: "Other Charges",
        fieldtype: "Float",
      },
      {
        fieldname: "cb3",
        fieldtype: "Column Break",
      },
      {
        fieldname: "new_connection_charges",
        label: "New Connection Charges",
        fieldtype: "Float",
      },
      {
        fieldname: "road_cutting_charges",
        label: "Road Cutting Charges",
        fieldtype: "Float",
      }, 
      {
        fieldname: "cb4",
        fieldtype: "Column Break",
      },
      {
        fieldname: "meter_charges",
        label: "Meter Charges",
        fieldtype: "Float",
      },
      {
        fieldname: "illegal_colony_development_charges",
        label: "Illegal Colony Development Charges",
        fieldtype: "Float",
      },
      {
        fieldname: "cb5",
        fieldtype: "Column Break",
      },
      {
        fieldname: "installation_charges",
        label: "Installation Charges",
        fieldtype: "Float",
      },
      {
        fieldname: "labor_charges",
        label: "Labor Charges",
        fieldtype: "Float",
      },

      {
        fieldname: "sb10",
        fieldtype: "Section Break",
        hidden: true,
      },

      {
        fieldname: "total_charges",
        label: "Total Charges",
        fieldtype: "Float",
        read_only:1,
      },
      {
        fieldname: "cb6",
        fieldtype: "Column Break", // Add this to make total_charges occupy half width
      },
      {
        fieldname: "sb12",
        fieldtype: "Section Break",
        hidden: true,
      },   
      {
        fieldname: "connection_date",
        label: "Connection Start Date",
        fieldtype: "Date",
        hidden: frm.doc.workflow_state!=="Payment Approval",
        read_only: (frm.doc.payment_date ? 1 : 0),
        default: frm.doc.payment_date
      },
      {
        fieldname: "distribution_line_details",
        label: "Distribution line Details",
        fieldtype: "Data",
        hidden: frm.doc.workflow_state !== "Payment Approval" || frm.doc.billing_type !== "Metered",
      },
      {
        fieldname: "cb7",
        fieldtype: "Column Break", 
      },
      {
        fieldname: "meter_number",
        label: "Meter Number",
        fieldtype: "Data",
        hidden: frm.doc.workflow_state !== "Payment Approval" || frm.doc.billing_type !== "Metered",
        reqd: frm.doc.billing_type === "Metered"
      },
      {
        fieldname: "cb8",
        fieldtype: "Column Break", 
      },
      {
        fieldname: "water_availability_remark",
        label: "Water Availability Remark",
        fieldtype: "Data",
        hidden: frm.doc.workflow_state !== "Payment Approval" || frm.doc.billing_type !== "Metered",
      },
      {
        fieldname: "cb9",
        fieldtype: "Column Break", 
      },
      {
        fieldname: "meter_reading",
        label: "Meter Reading",
        fieldtype: "Data",
        hidden: frm.doc.workflow_state !== "Payment Approval" || frm.doc.billing_type !== "Metered",
        reqd: frm.doc.billing_type === "Metered"
      },
      
      //remark and attchment(action tab)
      {
        fieldname: "sb7",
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
        fieldname: "sb8",
        fieldtype: "Section Break",
        hidden: true,
      },
      {
        fieldname: "attachment_type",
        label: "Attachment",
        fieldtype: "Attach",
        reqd: frm.doc.workflow_state==="Document Verified",
      },
      {
        fieldname: "sb9",
        fieldtype: "Section Break",
        hidden: true,
      },
      {
        fieldname: "approval_confirmation_check",
        label: "Yes, I have verified all the Application Details and Documents.",
        fieldtype: "Check",
        hidden: frm.doc.workflow_state!=="Payment Approval",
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
      "security_deposit",
      "meterial_charges",
      "other_charges",
      "new_connection_charges",
      "road_cutting_charges",
      "meter_charges",
      "illegal_colony_development_charges",
      "installation_charges",
      "labor_charges"
    ];

   
    let sum = 0;
    fields.forEach((fieldname) => {
      const fieldValue = dialog.get_value(fieldname) || 0; 
      sum += fieldValue;
    });
  
    // Set the total charges field to the calculated sum
    dialog.set_value("total_charges", parseFloat(sum).toFixed(2)); 

    const fieldsToWatch = [
      "security_deposit",
      "meterial_charges",
      "other_charges",
      "new_connection_charges",
      "road_cutting_charges",
      "meter_charges",
      "illegal_colony_development_charges",
      "installation_charges",
      "labor_charges"
    ];

    fieldsToWatch.forEach((fieldname) => {
      dialog.fields_dict[fieldname].$input.on('change', function () {
        updateTotalCharges(); // Recalculate total when any field is updated
      });
    });
    
  }

  

  dialog.show();
  updateTotalCharges();

  if (mspin == 1) {
    dialog.$wrapper.addClass('blur');
    setTimeout(function () {
      dialog.$wrapper.removeClass('blur');
    }, 3000);
  } else {
    dialog.$wrapper.removeClass('blur');
  }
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
      "sb7",
      "sb8",
      "sb9",
      "sb10",
      "sb11",
      "sb12"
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
        dialog.fields_dict[section].df.hidden = section === "sb1" || section === "sb2";
        if (frm.doc.workflow_state === "Document Verified") {
          populate_water_connection_details(frm, dialog);
          if(frm.doc.site_inspection_done == 1) {
            generate_returned_l2(frm, dialog);
            //getRemarksandAttachments(frm, dialog);
          }
          dialog.fields_dict["sb4"].df.hidden = false;
          dialog.fields_dict["sb5"].df.hidden = false;
          dialog.fields_dict["sb10"].df.hidden = false;
          dialog.fields_dict["sb11"].df.hidden = false;

        } else if (frm.doc.workflow_state === "Returned L4") {
          //getRemarksandAttachments(frm, dialog);
          dialog.fields_dict["sb4"].df.hidden = true;
          dialog.fields_dict["sb5"].df.hidden = true;
          dialog.fields_dict["sb10"].df.hidden = true;
          dialog.fields_dict["sb11"].df.hidden = true;
        } else {
          //getRemarksandAttachments(frm, dialog);
          dialog.fields_dict["sb4"].df.hidden = true;
          dialog.fields_dict["sb5"].df.hidden = true;
          dialog.fields_dict["sb10"].df.hidden = true;
          dialog.fields_dict["sb11"].df.hidden = true;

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
      const sections = ["sb1", "sb2", "sb3","sb4", "sb5", "sb6","sb7", "sb8", "sb9","sb10","sb11","sb12"];
  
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
                  if(frm.doc.site_inspection_done == 1) {
                    generate_returned_l2(frm, dialog);
                    //getRemarksandAttachments(frm, dialog);
                  }
                  dialog.fields_dict["sb4"].df.hidden = false;
                  dialog.fields_dict["sb5"].df.hidden = false;
                  dialog.fields_dict["sb10"].df.hidden = false;
                  dialog.fields_dict["sb11"].df.hidden = false;
              } else if (frm.doc.workflow_state === "Returned L4") {
                  //getRemarksandAttachments(frm, dialog);
              } else {
                  //getRemarksandAttachments(frm, dialog);
                  dialog.fields_dict["sb4"].df.hidden = true;
                  dialog.fields_dict["sb5"].df.hidden = true;
                  dialog.fields_dict["sb10"].df.hidden = true;
                  dialog.fields_dict["sb11"].df.hidden = true;
              }

              dialog.fields_dict["sb7"].df.hidden = false;
              dialog.fields_dict["sb8"].df.hidden = false;
              dialog.fields_dict["sb9"].df.hidden = false;
              dialog.fields_dict["sb12"].df.hidden = false;
  
              // Refresh fields to reflect the visibility changes
              dialog.get_field("sb3").refresh();
              dialog.get_field("sb4").refresh();
              dialog.get_field("sb5").refresh();
              dialog.get_field("sb10").refresh();
              dialog.get_field("sb11").refresh();
              dialog.get_field("sb7").refresh();
              dialog.get_field("sb8").refresh();
              dialog.get_field("sb9").refresh();
              dialog.get_field("sb12").refresh();
             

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
  if(frm.doc.property_type) {
    dialog.set_value("property_type", frm.doc.property_type);
  }else{
    dialog.set_value("property_type", frm.doc.details_property_type);
  }
  dialog.set_value("connection_type", frm.doc.connection_type);
  dialog.set_value("water_usage_type", frm.doc.water_usage_type);
  dialog.set_value("water_usage_sub_type", frm.doc.water_usage_sub_type);
  dialog.set_value("billing_type", frm.doc.billing_type);
  dialog.set_value("connection_size", frm.doc.connection_size);
  dialog.set_value("rate", frm.doc.rate);
}

function generate_returned_l2(frm, dialog) {
  //site inspection details
  if(frm.doc.si1) {
    dialog.set_value("si1", frm.doc.si1);
  }
  if(frm.doc.si2) {
    dialog.set_value("si2", frm.doc.si2);
  }
  if(frm.doc.si3) {
    dialog.set_value("si3", frm.doc.si3);
  }
  if(frm.doc.si4) {
    dialog.set_value("si4", frm.doc.si4);
  }
  if(frm.doc.si5) {
    dialog.set_value("si5", frm.doc.si5);
  }
  if(frm.doc.si6) {
    dialog.set_value("si6", frm.doc.si6);
  }
  if(frm.doc.si7) {
    dialog.set_value("si7", frm.doc.si7);
  }
  if(frm.doc.si8) {
    dialog.set_value("si8", frm.doc.si8);
  }
  if(frm.doc.si9) {
    dialog.set_value("si9", frm.doc.si9);
  }
  if(frm.doc.si10) {
    dialog.set_value("si10", frm.doc.si10);
  }
  if(frm.doc.si11) {
    dialog.set_value("si11", frm.doc.si11);
  }
  if(frm.doc.si12) {
    dialog.set_value("si12", frm.doc.si12);
  }

  //connection demand details
  if(frm.doc.security_deposit) {
    dialog.set_value("security_deposit", frm.doc.security_deposit);
  }
  if(frm.doc.new_connection_charges) {
    dialog.set_value("new_connection_charges", frm.doc.new_connection_charges);
  }
  if(frm.doc.meter_charges) {
    dialog.set_value("meter_charges", frm.doc.meter_charges);
  }
  if(frm.doc.installation_charges) {
    dialog.set_value("installation_charges", frm.doc.installation_charges);
  }
  if(frm.doc.meterial_charges) {
    dialog.set_value("meterial_charges", frm.doc.meterial_charges);
  }
  if(frm.doc.road_cutting_charges) {
    dialog.set_value("road_cutting_charges", frm.doc.road_cutting_charges);
  }
  if(frm.doc.illegal_colony_development_charges) {
    dialog.set_value("illegal_colony_development_charges", frm.doc.illegal_colony_development_charges);
  }
  if(frm.doc.labor_charges) {
    dialog.set_value("labor_charges", frm.doc.labor_charges);
  }
  if(frm.doc.other_charges) {
    dialog.set_value("other_charges", frm.doc.other_charges);
  }
  if(frm.doc.total_charges) {
    dialog.set_value("total_charges", frm.doc.total_charges);
  }
  

}

function getRemarksandAttachments(frm, dialog) {
  frm.doc.approval_attachment.forEach(function(row) {
    if (row.verification_type == frm.doc.workflow_state && row.parent == frm.doc.name) {
      dialog.set_value("remarks", row.remark);
      dialog.set_value("attachment_type", row.attachment);
    }
  });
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
  } else if (frm.doc.workflow_state === "Returned") {
    status = "Returned";
  } else if (frm.doc.workflow_state === "Document Verified") {
    status = "Level-2 - Site Verification";
  } else if (frm.doc.workflow_state === "Returned L2") {
    status = "Returned L2";
  }else if (frm.doc.workflow_state === "Site Inspected") {
    status = "Level-3 - Demand Approval";
  }else if (frm.doc.workflow_state === "Returned L3") {
    status = "Returned L3";
  }else if (frm.doc.workflow_state === "Demand Approved") {
    status = "Level-4 - Payment Collection";
  } else if (frm.doc.workflow_state === "Returned L4") {
    status = "Returned L4";
  } else if (frm.doc.workflow_state === "Payment Collected") {
    status = "Level-5 - Payment Approval";
  } else if (frm.doc.workflow_state === "Returned L5") {
    status = "Returned L5";
  }else if (frm.doc.workflow_state === "Payment Approval") {
    status = "Level-6 - Final Approval";
  } else if (frm.doc.workflow_state === "Approved") {
    status = "Approved";
  }
  return status;
}


function generate_application_details_html(frm) {
  const renderHindiColumn = frm.doc.property || frm.doc.rental;
  if (!frm.doc.remarks && !frm.doc.reason) {
    const applicationDetailsHtml = `
		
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
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb_name || ""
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
							<label> <span style="color:black;">Property Type : </span>${frm.doc.property_type_name || ""}</label>
						</div>
						<div class="col-md-3">
							<label> <span style="color:black;">Connection Type : </span>${frm.doc.connection_type || ""}</label>
						</div>
						<div class="col-md-3">
							<label> <span style="color:black;">Usage Type : </span>${frm.doc.water_usage_type || ""}</label>
						</div>
						<div class="col-md-3">
							<label> <span style="color:black;">Usage Sub Type : </span>${frm.doc.water_usage_sub_type || ""}</label>
						</div>
					</div>
					<div class="row mt-3">
						<div class="col-md-3">
							<label> <span style="color:black;">Billing Type : </span>${frm.doc.billing_type || ""}</label>
						</div>
						<div class="col-md-3">
							<label> <span style="color:black;">Connection Size : </span>${frm.doc.connection_size || ""}</label>
						</div>
						<div class="col-md-3">
							<label> <span style="color:black;">Monthly Rate : </span>${frm.doc.rate || ""}</label>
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
								 ${frm.doc.details_of_applicant.some(row => row.applicant_name_english) ? 
                  `<th>Applicant Name</th>` : ``}
                ${renderHindiColumn && frm.doc.details_of_applicant.some(row => row.applicant_name_hindi)? '<th>आवेदक का नाम</th>' : ''}		
                ${frm.doc.details_of_applicant.some(row => row.father_husband_name_english) ? 
                  `<th>Father Name</th>` : ``}
                ${renderHindiColumn && frm.doc.details_of_applicant.some(row => row.father_husband_name_hindi)? '<th>पिता/पति का नाम</th>' : ''}		
                ${frm.doc.details_of_applicant.some(row => row.relation) ? 
                  `<th>Relation</th>` : ``}
                ${frm.doc.details_of_applicant.some(row => row.mobile_number) ? 
                  `<th>Mobile</th>` : ``}
                ${frm.doc.details_of_applicant.some(row => row.email_id) ? 
                  `<th>Email</th>` : ``}
                ${frm.doc.details_of_applicant.some(row => row.samagra_id) ? 
                  `<th>Samagra</th>` : ``}
                ${frm.doc.details_of_applicant.some(row => row.samagra_id) ? 
                  `<th>Aadhar</th>` : ``}
							</tr>
						</thead>
						<tbody>
							${generatewWaterApplicantDetailsRows(frm)}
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
${frm.doc.house_no_english + ", Ward : " + frm.doc.ward + ", Zone: " +
    frm.doc.zone + ", " + frm.doc.colony_name + ", " + frm.doc.locality_english + ", " + frm.doc.postal_code + ", " + frm.doc.city}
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
${frm.doc.house_no_english_corres + ", Ward : " + frm.doc.ward_corres + ", Zone: " +
    frm.doc.zone_corres + ", " + frm.doc.colony_name_corres + ", " + frm.doc.locality_english_corres + ", " + frm.doc.postal_code_corres + ", " + frm.doc.city_corres}
</textarea>

						</div>


					
					</div>
				</div>
			</div>
			` : ''}	
     
	`;

    return applicationDetailsHtml;

  } else if(frm.doc.remarks) {

    const applicationDetailsHtml = `
		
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
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb_name || ""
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
						<div class="col-md-3">
							<label>Remark</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.remarks || ""
      }" readonly>
						</div>
						<div class="col-md-3">
							<label>Reason</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.reason || ""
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
							<label><span style="color:black;">Property Type : </span>${frm.doc.property_type_name || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Connection Type : </span>${frm.doc.connection_type || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Usage Type : </span>${frm.doc.water_usage_type || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Usage Sub Type : </span>${frm.doc.water_usage_sub_type || ""}</label>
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
								 ${frm.doc.details_of_applicant.some(row => row.applicant_name_english) ? 
                  `<th>Applicant Name</th>` : ``}
                ${renderHindiColumn && frm.doc.details_of_applicant.some(row => row.applicant_name_hindi)? '<th>आवेदक का नाम</th>' : ''}		
                ${frm.doc.details_of_applicant.some(row => row.father_husband_name_english) ? 
                  `<th>Father Name</th>` : ``}
                ${renderHindiColumn && frm.doc.details_of_applicant.some(row => row.father_husband_name_hindi)? '<th>पिता/पति का नाम</th>' : ''}		
                ${frm.doc.details_of_applicant.some(row => row.relation) ? 
                  `<th>Relation</th>` : ``}
                ${frm.doc.details_of_applicant.some(row => row.mobile_number) ? 
                  `<th>Mobile</th>` : ``}
                ${frm.doc.details_of_applicant.some(row => row.email_id) ? 
                  `<th>Email</th>` : ``}
                ${frm.doc.details_of_applicant.some(row => row.samagra_id) ? 
                  `<th>Samagra</th>` : ``}
                ${frm.doc.details_of_applicant.some(row => row.samagra_id) ? 
                  `<th>Aadhar</th>` : ``}
							</tr>
						</thead>
						<tbody>
							${generatewWaterApplicantDetailsRows(frm)}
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
${frm.doc.house_no_english + ", Ward : " + frm.doc.ward + ", Zone: " +
    frm.doc.zone + ", " + frm.doc.colony_name + ", " + frm.doc.locality_english + ", " + frm.doc.postal_code + ", " + frm.doc.city}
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
${frm.doc.house_no_english_corres + ", Ward : " + frm.doc.ward_corres + ", Zone: " +
    frm.doc.zone_corres + ", " + frm.doc.colony_name_corres + ", " + frm.doc.locality_english_corres + ", " + frm.doc.postal_code_corres + ", " + frm.doc.city_corres}
</textarea>
						</div>


					
					</div>
				</div>
			</div>
			` : ''}	
		
	`;

    return applicationDetailsHtml;

  }else if(!frm.doc.remarks && frm.doc.reason) {
    const applicationDetailsHtml = `
		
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
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb_name || ""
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
						<div class="col-md-3">
							<label>Reason</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.reason || ""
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
							<label><span style="color:black;">Connection Type : </span>${frm.doc.connection_type || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Usage Type : </span>${frm.doc.water_usage_type || ""}</label>
						</div>
						<div class="col-md-3">
							<label><span style="color:black;">Usage Sub Type : </span>${frm.doc.water_usage_sub_type || ""}</label>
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
								 ${frm.doc.details_of_applicant.some(row => row.applicant_name_english) ? 
                  `<th>Applicant Name</th>` : ``}
                ${renderHindiColumn && frm.doc.details_of_applicant.some(row => row.applicant_name_hindi)? '<th>आवेदक का नाम</th>' : ''}		
                ${frm.doc.details_of_applicant.some(row => row.father_husband_name_english) ? 
                  `<th>Father Name</th>` : ``}
                ${renderHindiColumn && frm.doc.details_of_applicant.some(row => row.father_husband_name_hindi)? '<th>पिता/पति का नाम</th>' : ''}		
                ${frm.doc.details_of_applicant.some(row => row.relation) ? 
                  `<th>Relation</th>` : ``}
                ${frm.doc.details_of_applicant.some(row => row.mobile_number) ? 
                  `<th>Mobile</th>` : ``}
                ${frm.doc.details_of_applicant.some(row => row.email_id) ? 
                  `<th>Email</th>` : ``}
                ${frm.doc.details_of_applicant.some(row => row.samagra_id) ? 
                  `<th>Samagra</th>` : ``}
                ${frm.doc.details_of_applicant.some(row => row.samagra_id) ? 
                  `<th>Aadhar</th>` : ``}
							</tr>
						</thead>
						<tbody>
							${generatewWaterApplicantDetailsRows(frm)}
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
${frm.doc.house_no_english + ", Ward : " + frm.doc.ward + ", Zone: " +
    frm.doc.zone + ", " + frm.doc.colony_name + ", " + frm.doc.locality_english + ", " + frm.doc.postal_code + ", " + frm.doc.city}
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
${frm.doc.house_no_english_corres + ", Ward : " + frm.doc.ward_corres + ", Zone: " +
    frm.doc.zone_corres + ", " + frm.doc.colony_name_corres + ", " + frm.doc.locality_english_corres + ", " + frm.doc.postal_code_corres + ", " + frm.doc.city_corres}
</textarea>
						</div>


					
					</div>
				</div>
			</div>
			` : ''}	
		
	`;

    return applicationDetailsHtml;
  }



}


function generatewWaterApplicantDetailsRows(frm) {
  let html = "";
  // Check if property or rental exists to determine whether the Hindi name column should be rendered
  const renderHindiColumn = frm.doc.property || frm.doc.rental;

  // Loop through each applicant and build the table rows
  frm.doc.details_of_applicant.forEach((row) => {
    html += `<tr>`;

    // Render applicant name in English only if it exists
    if (row.applicant_name_english) {
      html += `<td>${row.applicant_name_english}</td>`;
    }

    // Render applicant name in Hindi only if the column is enabled and the value exists
    if (renderHindiColumn && row.applicant_name_hindi) {
      html += `<td>${row.applicant_name_hindi}</td>`;
    }

    // Render father/husband name in English only if it exists
    if (row.father_husband_name_english) {
      html += `<td>${row.father_husband_name_english}</td>`;
    }

    // Render father/husband name in Hindi only if the column is enabled and the value exists
    if (renderHindiColumn && row.father_husband_name_hindi) {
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

  const workflowHtml = `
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
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb_name || ""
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
              ${generateAttachmentsRows(frm)}
            </tbody>
          </table>
        </div>
      </div>
      ${frm.doc.workflow_state === "Payment Collected" || frm.doc.workflow_state === "Payment Approval"
      ? `
        <div class="row">
          <div class="col-md-12">
            <table class="table table-bordered">
            <colgroup>
            <col style="width: 38%;"> 
            <col style="width: 31%;">
            <col style="width: 31%;">
        </colgroup>
              <tbody>
                <tr>
                  <td>Payment Receipt</td>
                  <td>
                     <button id="paymentReceiptBtn" style="color: blue; background-color: white; border: 1px solid blue;">
                        View/Download
                      </button>
                  </td>
                  <td>
                      <button id="paymentReceiptBtnWhatsapp" style="color: blue; background-color: white; border: 1px solid blue;">
                        Share via Whatsapp
                      </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        `
      : ""
    }

     ${frm.doc.workflow_state !== "Document Verified" && frm.doc.workflow_state !== "Pending" && frm.doc.workflow_state !== "Returned"
      ? `
        <div class="row">
          <div class="col-md-12">
            <table class="table table-bordered">
            <colgroup>
            <col style="width: 42%;"> 
            <col style="width: 58%;"> 
        </colgroup>
              <tbody>
                <tr>
                  <td>Water Inspection Report</td>
                  <td>
                     <button id="siteBtn" style="color: blue; background-color: white; border: 1px solid blue;">
                        View/Download
                      </button>

                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        `
      : ""
    }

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
							${generateWorkflowRows(frm)}
						</tbody>
					</table>
				</div>
			</div>
	`;

  $(document).on("click", "#paymentReceiptBtn", function () {
    let url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.page.water_duplicate_rece.water_duplicate_rece.duplicate_receipt_pdf");
              fetch(url, {
                  method: 'POST',
                  headers: {
                      'Content-Type': 'application/json',
                      'X-Frappe-CSRF-Token': frappe.csrf_token
                  },
                  body: JSON.stringify({
                      document_ids: frm.doc.name,
                      receipt_type:'Newconnection',
                      office_copy: true,
                  })
              })
              .then(response => response.blob())  
              .then(blob => {
                  let filename = "Newconnection-Payment-Receipt"; 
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

  $(document).on("click", "#paymentReceiptBtnWhatsapp", function () {
      enp_integration.whatsapp.receipt_via_whatsapp("ULB ERP",cur_frm.doc.doctype, cur_frm.doc.name, cur_frm.doc.doctype)
  });


  $(document).on("click", "#siteBtn", function () {
   
    let url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.page.water_duplicate_rece.water_duplicate_rece.duplicate_receipt_pdf");
    fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-Frappe-CSRF-Token': frappe.csrf_token
        },
        body: JSON.stringify({
            document_ids: frm.doc.name,
            receipt_type:'Siteinspection',
            office_copy: true,
        })
    })
    .then(response => response.blob())  
    .then(blob => {
        let filename = "Newconnection-Site-Inspection-Report"; 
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

  return workflowHtml;
}

/*
function generatePaymentReceiptLink(doc) {
  let print_format = "Water Payment Receipt";
  return frappe.urllib.get_full_url(
    `/api/method/frappe.utils.print_format.download_pdf?doctype=${encodeURIComponent(doc.doctype)}&name=${encodeURIComponent(doc.name)}&format=${encodeURIComponent(print_format)}&no_letterhead=0`
  );
}

function generateSiteInspectionLink(frm) {
  let print_format = "Water Works Inspection Report";
  return frappe.urllib.get_full_url(
    `/api/method/frappe.utils.print_format.download_pdf?doctype=${encodeURIComponent(doc.doctype)}&name=${encodeURIComponent(doc.name)}&format=${encodeURIComponent(print_format)}&no_letterhead=0`
  );
}*/

function generateAttachmentsRows(frm) {
  var rows = "";
  var attachments = [
      {
      attachment_type: "Electricity Bill",
      attachment: frm.doc.electricity_bill,
      description: frm.doc.electricity_bill_no,
    },
    {
      attachment_type: "ID Proof",
      attachment: frm.doc.id_proof,
      description: frm.doc.id_proof_description,
    },
    {
      attachment_type: "Slum Residence Proof",
      attachment: frm.doc.slum_residence_proof,
      description: frm.doc.slum_no,

    },
    {
      attachment_type: "Religious Establishment Certificate",
      attachment: frm.doc.religious_establishment_certificate,
    },
    {
      attachment_type: "Possession Certificate (Adhipatya)",
      attachment: frm.doc.possession_c,
    },
    {
      attachment_type: "Other",
      attachment: frm.doc.other,
      description: frm.doc.other_description,
    },
  ];
  
  attachments.forEach(function (item) {
    // Only add rows if an attachment exists
    if (item.attachment) {
      var attachment_action_link = `<a href="${item.attachment}" target="_blank" style="color:blue;">View/Download</a>`;
      rows += `
        <tr>
          <td>${item.attachment_type || ""}</td>
          <td>${attachment_action_link || ""}</td>
          <td>${item.description || ""}</td>
        </tr>
      `;
    }
  });

  return rows;
}


function generateWorkflowRows(frm) {
  var approval_attachment = frm.doc.approval_attachment || [];
  var rows = "";
  approval_attachment.forEach(function (item) {
    if(item.remark != "ReturnState") {
    var approval_attachment = item.attachment
      ? `<a href="${item.attachment}" target="_blank" style="color:blue;">View/Download</a>`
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
    }
  });
  return rows;
}

function generate_action_html(frm, methods) {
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
							<label>Applied By</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.applied_by || ""}" readonly>
						</div>
              <div class="col-md-3">
                <label>City / ULB Name</label>
                <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.ulb_name || ""
    }" readonly>
              </div>
              
            </div>
          </div>
        </div>`
    ;
  if (frm.doc.workflow_state === "Demand Approved") {
    //already created demand display in read only mode
    actionflowHtml += NewConnectionDemand(frm);
    //calculate amount
    let total_charges =
      frm.doc.security_deposit +
      frm.doc.new_connection_charges +
      frm.doc.meter_charges +
      frm.doc.installation_charges +
      frm.doc.meterial_charges +
      frm.doc.road_cutting_charges +
      frm.doc.illegal_colony_development_charges +
      frm.doc.labor_charges +
      frm.doc.other_charges;

      frm.set_value("total_charges", parseFloat(total_charges).toFixed(2));
      frm.refresh_field("total_charges");
      //display total of demand
      actionflowHtml += DemandCalculation(frm, frm.doc.total_charges);
      //display payment mode
      actionflowHtml += PaymentMethod(frm, frm.doc.total_charges, methods);
      
   
  }else if (frm.doc.workflow_state === "Returned L4") {
    actionflowHtml += NewConnectionDemand(frm);
    //calculate amount
    let total_charges =
      frm.doc.security_deposit +
      frm.doc.new_connection_charges +
      frm.doc.meter_charges +
      frm.doc.installation_charges +
      frm.doc.meterial_charges +
      frm.doc.road_cutting_charges +
      frm.doc.illegal_colony_development_charges +
      frm.doc.labor_charges +
      frm.doc.other_charges;

      frm.set_value("total_charges", parseFloat(total_charges).toFixed(2));
      frm.refresh_field("total_charges");
      //display total of demand
      actionflowHtml += DemandCalculation(frm, frm.doc.total_charges);


  }else if (frm.doc.workflow_state === "Site Inspected") {
    //already created demand display in read only mode
    actionflowHtml += NewConnectionDemand(frm);
    //calculate amount
    let total_charges =
      frm.doc.security_deposit +
      frm.doc.new_connection_charges +
      frm.doc.meter_charges +
      frm.doc.installation_charges +
      frm.doc.meterial_charges +
      frm.doc.road_cutting_charges +
      frm.doc.illegal_colony_development_charges +
      frm.doc.labor_charges +
      frm.doc.other_charges;

      frm.set_value("total_charges", parseFloat(total_charges).toFixed(2));
      frm.refresh_field("total_charges");
      //display total of demand
      actionflowHtml += DemandCalculation(frm, frm.doc.total_charges);
      

  }else if (frm.doc.workflow_state === "Payment Collected" || frm.doc.workflow_state === "Returned L5") {
    let total_charges =
    frm.doc.security_deposit +
    frm.doc.new_connection_charges +
    frm.doc.meter_charges +
    frm.doc.installation_charges +
    frm.doc.meterial_charges +
    frm.doc.road_cutting_charges +
    frm.doc.illegal_colony_development_charges +
    frm.doc.labor_charges +
    frm.doc.other_charges;

    frm.set_value("total_charges", parseFloat(total_charges).toFixed(2));
    frm.refresh_field("total_charges");
    //display total of demand
    actionflowHtml += DemandCalculation(frm, frm.doc.total_charges);
    //display payment mode
    actionflowHtml += PaymentMethodViewOnly(frm, frm.doc.total_charges);
    
  } else if (frm.doc.workflow_state === "Payment Approval") {
    actionflowHtml += generateFinalApproval(frm);
  }
  return actionflowHtml;
}

function check_and_get_other_payment_method (frm) {
    return new Promise( (resolve, reject) => {
    frappe.call({
      method: "get_other_payments_methods",
      doc: frm.doc,
      freeze: true,
      freeze_message: __("Checking Other Payments..."),
      callback: (r) => {
        resolve(r.message)
      }
    })})
}

function NewConnectionDemand(frm) {
  return ` 
    <div class="row">
        <div class="col-md-12">
        <hr>
            <h5>New Connection Demand</h5>
            <div class="row mt-3">
                <div class="col-md-3">
                    <label>Security Deposit</label>
                    <input style="background-color: #f3f3f3;" type="number" class="form-control" id="security_deposit" value="${frm.doc.security_deposit || 0
    }" readonly>
                </div>
                <div class="col-md-3">
                    <label>New Connection Charges</label>
                    <input style="background-color: #f3f3f3;" type="number" step="0.01" class="form-control" id="new_connection_charges" value="${frm.doc.new_connection_charges || 0
    }" readonly>
                </div>
                <div class="col-md-3">
                    <label>Meter Charges</label>
                    <input style="background-color: #f3f3f3;" type="number" step="0.01" class="form-control" id="meter_charges" value="${frm.doc.meter_charges || 0
    }" readonly>
                </div>
                <div class="col-md-3">
                    <label>Installation Charges</label>
                    <input style="background-color: #f3f3f3;" type="number" step="0.01" class="form-control" id="installation_charges" value="${frm.doc.installation_charges || 0
    }" readonly>
                </div>
            </div>
            <div class="row">
                <div class="col-md-3">
                    <label>Material Charges</label>
                    <input style="background-color: #f3f3f3;" type="number" step="0.01" class="form-control" id = "meterial_charges" value="${frm.doc.meterial_charges || 0
    }" readonly>
                </div>
                <div class="col-md-3">
                    <label>Road Cutting Charges</label>
                    <input style="background-color: #f3f3f3;" type="number" step="0.01" class="form-control" id= "road_cutting_charges" value="${frm.doc.road_cutting_charges || 0
    }" readonly>
                </div>
                <div class="col-md-3">
                    <label>Illegal Colony Development Charges</label>
                    <input style="background-color: #f3f3f3;" type="number" step="0.01" class="form-control" id="illegal_colony_development_charges" value="${frm.doc.illegal_colony_development_charges || 0
    }" readonly>
                </div>
                <div class="col-md-3">
                    <label>Labor Charges</label>
                    <input style="background-color: #f3f3f3;" type="number" step="0.01" class="form-control" id="labor_charges" value="${frm.doc.labor_charges || 0
    }" readonly>
                </div>
            </div>
            <div class="row">
                <div class="col-md-3">
                    <label>Other Charges</label>
                    <input style="background-color: #f3f3f3;" type="number" step="0.01" class="form-control" id="other_charges" value="${frm.doc.other_charges || 0
    }" readonly>
                </div>
            </div>
        </div>
    </div>
<hr>`;
}
function saveWaterConnectionDetails(frm, dialog) {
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
  frm.set_value("connection_type", connection_type);
  frm.set_value("water_usage_type", water_usage_type);
  frm.set_value("water_usage_sub_type", water_usage_sub_type);
  frm.set_value("billing_type", billing_type);
  frm.set_value("connection_size", connection_size);
  frm.set_value("rate", rate);
  frm.dirty()
}


function DemandCalculation(frm, total_charges) {
  return `<div class="row mt-3">
                <div class="col-md-6">
                    <label>Total Charges</label>
                    <input style="background-color: #f3f3f3;" type="text" class="form-control" id="totalPayableAmount" value="${total_charges}" readonly>
                </div>
            </div><hr>`;
}
function saveDemandDetails(frm, dialog) {
  // Fetch values safely using dialog.get_value()
  const security_deposit = dialog.get_value("security_deposit");
  const new_connection_charges = dialog.get_value("new_connection_charges");
  const meter_charges = dialog.get_value("meter_charges");
  const installation_charges = dialog.get_value("installation_charges");
  const meterial_charges = dialog.get_value("meterial_charges");
  const road_cutting_charges = dialog.get_value("road_cutting_charges");
  const illegal_colony_development_charges = dialog.get_value(
    "illegal_colony_development_charges"
  );
  const labor_charges = dialog.get_value("labor_charges");
  const other_charges = dialog.get_value("other_charges");

  // Set values into frm.doc safely
  frm.set_value("security_deposit", security_deposit);
  frm.set_value("new_connection_charges", new_connection_charges);
  frm.set_value("meter_charges", meter_charges);
  frm.set_value("installation_charges", installation_charges);
  frm.set_value("meterial_charges", meterial_charges);
  frm.set_value("road_cutting_charges", road_cutting_charges);
  frm.set_value(
    "illegal_colony_development_charges",
    illegal_colony_development_charges
  );
  frm.set_value("labor_charges", labor_charges);
  frm.set_value("other_charges", other_charges);

  let tot = security_deposit + new_connection_charges + meter_charges +
  installation_charges + meterial_charges + road_cutting_charges +
  illegal_colony_development_charges + labor_charges + other_charges;

  frm.set_value("total_charges", parseFloat(tot).toFixed(2));
  frm.dirty()
}

function saveSiteInspectionDetails(frm, dialog) {
  const si1 = dialog.get_value("si1");
  const si2 = dialog.get_value("si2");
  const si3 = dialog.get_value("si3");
  const si4 = dialog.get_value("si4");
  const si5 = dialog.get_value("si5");
  const si6 = dialog.get_value("si6");
  const si7 = dialog.get_value("si7");
  const si8 = dialog.get_value("si8");
  const si9 = dialog.get_value("si9");
  const si10 = dialog.get_value("si10");
  const si11 = dialog.get_value("si11");
  const si12 = dialog.get_value("si12");

  frm.set_value("si1", si1);
  frm.set_value("si2", si2);
  frm.set_value("si3", si3);
  frm.set_value("si4", si4);
  frm.set_value("si5", si5);
  frm.set_value("si6", si6);
  frm.set_value("si7", si7);
  frm.set_value("si8", si8);
  frm.set_value("si9", si9);
  frm.set_value("si10", si10);
  frm.set_value("si11", si11);
  frm.set_value("si12", si12);
  frm.set_value("site_inspection_done", 1);

  frm.dirty()
}

function saveFinalApproveDetails(frm, dialog) {
  const connection_date = moment(dialog.get_value("connection_date")).format('YYYY-MM-DD');
  frm.set_value("connection_date", connection_date);
  const meter_number = dialog.get_value("meter_number");
  frm.set_value("meter_number", meter_number);
  const water_availability_remark = dialog.get_value("water_availability_remark");
  frm.set_value("water_availability_remark", water_availability_remark);
  const meter_reading = dialog.get_value("meter_reading");
  frm.set_value("meter_reading", meter_reading);
  const distribution_line_details = dialog.get_value("distribution_line_details");
  frm.set_value("distribution_line_details", distribution_line_details);

  frm.save()
  .then(() => {
    
  })
  .catch((error) => {
    console.error("Error saving form:", error);
  });
}
function DemandCalculation(frm, total_charges) {
  return `<div class="row mt-3">
                <div class="col-md-6">
                    <label>Total Charges</label>
                    <input style="background-color: #f3f3f3;" type="text" class="form-control" id="totalPayableAmount" value="${total_charges}" readonly>
                </div>
            </div><hr>`;

}

function PaymentMethod(frm, total_charges, other_payment_methods) {
  var today = new Date();
  var day = String(today.getDate()).padStart(2, '0');  
  var month = String(today.getMonth() + 1).padStart(2, '0');  
  var year = today.getFullYear();
  var currentDate = year + '-' + month + '-' + day; 

  // Calculate the date 90 days back from today
  today.setDate(today.getDate() - 90);
  var pastDate = today;
  var pastDay = String(pastDate.getDate()).padStart(2, '0');  
  var pastMonth = String(pastDate.getMonth() + 1).padStart(2, '0');  
  var pastYear = pastDate.getFullYear();
  var pastDateFormatted = pastYear + '-' + pastMonth + '-' + pastDay;

  $(document).on('input', '#cheque_number', function () {
    const chequeNumber = $(this).val().trim();
    if (chequeNumber && !/^[0-9]{1,12}$/.test(chequeNumber)) {
      $(this).val('');
      frappe.msgprint(__('Cheque number should only contain numbers and be a maximum of 12 digits.'));
    }
  });

  let other_html =''
  let other_payment_options_html = ''

  if (other_payment_methods.length > 0) {
    other_html = `<div class="col-md-2">
        <label for="upi">Other Payment</label>
        <input type="radio" name="payment_method" id="other_payment" value="other_payment" aria-label="Other payment">
    </div> `
    other_payment_options_html = `<div class="col-md-3">
      <label for="payment_method">Other Payment Method <span style="color: red;">*</span></label>
      <select class="form-control" name="other_payment_method" id="other_payment_method" required aria-label="Payment Method">
          <option value=""></option>`
    other_payment_methods.map((method_details) => {
      other_payment_options_html += `<option value="${method_details.payment_method}">${method_details.payment_method}</option>`
    })     
    other_payment_options_html += `</select>
    </div>`
  }

  return ` 
    <div class="row">
        <div class="col-md-12">
            <h5>Payment Method</h5>
            <div class="row mt-3">
                <div class="col-md-2">
                    <label for="cash">Cash</label>
                    <input type="radio" name="payment_method" id="cash" value="cash" checked aria-label="Cash payment">
                </div>
                <div class="col-md-2">
                    <label for="cheque">Cheque</label>
                    <input type="radio" name="payment_method" id="cheque" value="cheque" aria-label="Cheque payment">
                </div>
               
                <div class="col-md-2">
                    <label for="pos">POS</label>
                    <input type="radio" name="payment_method" id="pos" value="pos" aria-label="POS payment" disabled>
                </div>
                <div class="col-md-2">
                    <label for="upi">UPI</label>
                    <input type="radio" name="payment_method" id="upi" value="upi" aria-label="UPI payment" disabled>
                </div> 
                ${other_html}
            </div>

            <!-- Hidden fields for Cheque payment method -->
            <div class="row mt-3" id="chequeDetails" style="display: none;">
                <div class="col-md-3">
                    <label for="cheque_issue_date">Cheque Issue Date<span style="color: red;">*</span></label>
                    <input type="date" class="form-control" name="cheque_issue_date" id="cheque_issue_date" required aria-label="Cheque issue date" value="${getcurrentdate() || ""}" min="${pastDateFormatted}" max="${currentDate}">
                </div>
                <div class="col-md-3">
                    <label for="cheque_number">Cheque Number<span style="color: red;">*</span></label>
                    <input type="text" class="form-control" name="cheque_number" id="cheque_number" required aria-label="Cheque number">
                </div>
                <div class="col-md-3">
                    <label for="account_holder_name">Account Holder Name<span style="color: red;">*</span></label>
                    <input type="text" class="form-control" name="account_holder_name" id="account_holder_name" required aria-label="Account holder name">
                </div>
                <div class="col-md-3">
                    <label for="bank_name">Bank Name<span style="color: red;">*</span></label>
                    <input type="text" class="form-control" name="bank_name" id="bank_name" required aria-label="Bank name">
                </div>
            </div>
            <!---
            <!-- Hidden fields for POS payment method -->
            <div class="row mt-3" id="posDetails" style="display: none;">
                <div class="col-md-3">
                    <label for="pos_reference_number">POS Reference Number</label>
                    <input type="text" class="form-control" id="pos_reference_number" required aria-label="POS reference number">
                </div>
                <div class="col-md-3">
                    <label for="pos_bank_name">POS Bank Name</label>
                    <input type="text" class="form-control" id="pos_bank_name" required aria-label="POS bank name">
                </div>
                <div class="col-md-3">
                    <label for="transaction_date">Transaction Date</label>
                    <input type="date" class="form-control" id="transaction_date" required aria-label="Transaction date"value=${getcurrentdate()}>
                </div>
                <div class="col-md-3">
                    <label for="last_4_digits_of_card">Last 4 Digits of Card</label>
                    <input type="text" class="form-control" id="last_4_digits_of_card" required aria-label="Last 4 digits of card">
                </div>
            </div>

            <!-- Hidden fields for UPI payment method -->
            <div class="row mt-3" id="upiDetails" style="display: none;">
                <div class="col-md-6">
                    <label for="payment_url">Payment URL</label>
                    <input type="text" class="form-control" id="payment_url" required aria-label="Payment URL">
                </div>
            </div>

            <!-- Hidden fields for other Payment method -->
            <div class="row mt-3" id="otherDetails" style="display: none;">
                ${other_payment_options_html}
                <div class="col-md-3">
                    <label for="payment_transaction_id">Payment Transaction ID<span style="color: red;">*</span></label>
                    <input type="text" class="form-control" name="other_payment_transaction_id" id="other_payment_transaction_id" required aria-label="Payment transaction ID">
                </div>
                <div class="col-md-3">
                    <label for="bank_name_for_other_payment">Bank Name<span style="color: red;">*</span></label>
                    <input type="text" class="form-control" name="other_bank_name" id="other_bank_name" required aria-label="Bank name">
                </div>
                <div class="col-md-3">
                    <label for="account_holder_name">Account Holder Name<span style="color: red;">*</span></label>
                    <input type="text" class="form-control" name="other_account_holder_name" id="other_account_holder_name" required aria-label="Account holder name">
                </div>
            </div>
           
            <!-- Total Payable Amount Field -->
            <div class="row mt-3">
                <div class="col-md-6">
                    <label for="totalPayableAmount">Total Payable Amount</label>
                    <input style="background-color: #f3f3f3;" type="text" class="form-control" id="totalPayableAmount" value="${total_charges}" readonly>
                </div>
            </div>
        </div>
    </div>`;
}

function PaymentMethodViewOnly(frm, total_charges) {
  if (frm.doc.pos == 1) {
  return ` 
    <div class="row">
        <div class="col-md-12">
            <h5>Mode of Payment : POS</h5>
           
            <!-- Hidden fields for POS payment method -->
            <div class="row mt-3" id="posDetails" style="display: none;">
                <div class="col-md-3">
                    <label for="pos_reference_number">POS Reference Number</label>
                    <input type="text" class="form-control" id="pos_reference_number" required aria-label="POS reference number">
                </div>
                <div class="col-md-3">
                    <label for="pos_bank_name">POS Bank Name</label>
                    <input type="text" class="form-control" id="pos_bank_name" required aria-label="POS bank name">
                </div>
                <div class="col-md-3">
                    <label for="transaction_date">Transaction Date</label>
                    <input type="date" class="form-control" id="transaction_date" required aria-label="Transaction date"value=${getcurrentdate()}>
                </div>
                <div class="col-md-3">
                    <label for="last_4_digits_of_card">Last 4 Digits of Card</label>
                    <input type="text" class="form-control" id="last_4_digits_of_card" required aria-label="Last 4 digits of card">
                </div>
            </div>
             ${frm.doc.workflow_state=="Payment Collected" ? `
            <div class="row mt-3">
            <div class="col-md-6">
                <label for="yesNoDropdown">Payment Received</label>
                <select class="form-control" id="yesNoDropdown">
                     <option value="none"></option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                </select>
            </div>
            </div>`:''}

        </div>
    </div>`;
  }else if(frm.doc.cheque == 1) {
    return ` 
    <div class="row">
        <div class="col-md-12">
            <h5>Mode of Payment : Cheque</h5>
            
            <div class="row mt-3" id="chequeDetails">
                <div class="col-md-3">
                    <label for="cheque_issue_date">Cheque Issue Date<span style="color: red;">*</span></label>
                    <input type="date" class="form-control" name="cheque_issue_date" id="cheque_issue_date" required aria-label="Cheque issue date" value="${frm.doc.cheque_issue_date}" readonly>
                </div>
                <div class="col-md-3">
                    <label for="cheque_number">Cheque Number<span style="color: red;">*</span></label>
                    <input type="text" class="form-control" name="cheque_number" id="cheque_number" value="${frm.doc.cheque_number}" required aria-label="Cheque number" readonly>
                </div>
                <div class="col-md-3">
                    <label for="account_holder_name">Account Holder Name<span style="color: red;">*</span></label>
                    <input type="text" class="form-control" name="account_holder_name" id="account_holder_name" value="${frm.doc.account_holder_name}" required aria-label="Account holder name" readonly>
                </div>
                <div class="col-md-3">
                    <label for="bank_name">Bank Name<span style="color: red;">*</span></label>
                    <input type="text" class="form-control" name="bank_name" id="bank_name" value="${frm.doc.bank_name}" required aria-label="Bank name" readonly>
                </div>
            </div>

           ${frm.doc.workflow_state=="Payment Collected" ? `
            <div class="row mt-3">
            <div class="col-md-6">
                <label for="yesNoDropdown">Payment Received</label>
                <select class="form-control" id="yesNoDropdown">
                     <option value="none"></option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                </select>
            </div>
            </div>`:''}

        </div>
    </div>`;
  }else if(frm.doc.upi == 1) {
    return ` 
    <div class="row">
        <div class="col-md-12">
            <h5>Mode of Payment: UPI</h5>
            
            <div class="row mt-3" id="upiDetails" style="display: none;">
                <div class="col-md-6">
                    <label for="payment_url">Payment URL</label>
                    <input type="text" class="form-control" id="payment_url" required aria-label="Payment URL" readonly>
                </div>
            </div>

           ${frm.doc.workflow_state=="Payment Collected" ? `
            <div class="row mt-3">
            <div class="col-md-6">
                <label for="yesNoDropdown">Payment Received</label>
                <select class="form-control" id="yesNoDropdown">
                     <option value="none"></option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                </select>
            </div>
            </div>`:''}
        </div>
    </div>`;
  }else {
    return ` 
    <div class="row">
        <div class="col-md-12">
            <h5>Mode of Payment : Cash</h5>

            ${frm.doc.workflow_state=="Payment Collected" ? `
            <div class="row mt-3">
            <div class="col-md-6">
                <label for="yesNoDropdown">Payment Received</label>
                <select class="form-control" id="yesNoDropdown">
                     <option value="none"></option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                </select>
            </div>
            </div>`:''}

        </div>
    </div>`;
  }
}

function savePaymentMethodDetails(frm, dialog) {

  const paymentMethods = document.getElementsByName('payment_method');
  const cheque_issue_date = document.getElementById('cheque_issue_date');
  const cheque_number = document.getElementById('cheque_number');
  const account_holder_name = document.getElementById('account_holder_name');
  const bank_name = document.getElementById('bank_name');

  for (let method of paymentMethods) {
    if (method.checked) {
      if (method.value == "cash") {
        frm.set_value("cash", 1);
      } else if (method.value == "cheque") {
        frm.set_value("cheque", 1);
        frm.set_value("cheque_issue_date",cheque_issue_date.value);
        frm.set_value("cheque_number",cheque_number.value);
        frm.set_value("account_holder_name",account_holder_name.value);
        frm.set_value("bank_name",bank_name.value);
        ["cheque_issue_date", "cheque_number", "account_holder_name", "bank_name"].forEach(field => {
          frm.set_df_property(field, "reqd", 1)
      })
      } else if (method.value == "pos") {
        frm.set_value("pos", 1);
      } else if (method.value == "upi") {
        frm.set_value("upi", 1);
      } else if (method.value == "other_payment") {
        const other_payment_transaction_id = document.getElementById('other_payment_transaction_id');
        const other_bank_name = document.getElementById('other_bank_name');
        const other_account_holder_name = document.getElementById('other_account_holder_name'); 
        const other_payment_method = document.getElementById('other_payment_method');
        
        frm.set_value("other_payment", 1);
        frm.set_value("other_payment_transaction_id", other_payment_transaction_id.value);
        frm.set_value("bank_name", other_bank_name.value);
        frm.set_value("account_holder_name", other_account_holder_name.value);
        frm.set_value("other_payment_method", other_payment_method.value);
        ["other_payment_transaction_id", "bank_name", "other_account_holder_name", "other_payment_method"].forEach(field => {
          frm.set_df_property(field, "reqd", 1)
        })
      }
    }
  }
  frm.dirty()
}

function generateFinalApproval(frm) {
  return `
    <div class="row">
      <div class="col-md-12">
       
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
    if (response.message.length > 0 || frm.doc.workflow_state === "Approved") {
      let buttons = "";
      let addedActions = new Set();
      if (frm.doc.workflow_state === "Demand Approved") {
        buttons += `<button type="button" class="workflow-action-button btn btn-primary btn-md mr-2" data-action="Pay">Pay</button>`;
      }
      response.message.forEach(function (action) {
        if (
          frm.doc.workflow_state !== "Demand Approved" ||
          action !== "Forward"
        )  if (!addedActions.has(action)) {
          buttons += `<button type="button" class="workflow-action-button btn btn-primary btn-md mr-2" data-action="${action}">${action}</button>`;
          addedActions.add(action); 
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

      const action_html = `
        <div class="row">
          <div class="col-md-12">
            <div class="row">
              <div class="col-12 d-flex justify-content-end">
                ${buttons}
              </div>
              
            </div>
          </div>
        </div>
      `;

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

      dialog.fields_dict.workflow_action_buttons.$wrapper.html(action_html);
      dialog.$wrapper.off("click", ".workflow-action-button");
      dialog.$wrapper.on("click", ".workflow-action-button", async function () {
        const action = $(this).data("action");
        if (frm.doc.workflow_state == "Document Verified") {
          if (action == "Forward" || action == "Reject" || action == "Return") {
            if (!dialog.get_field("remarks").get_value()) {
              frappe.msgprint(__("Remarks field is mandatory"));
              frappe.validated = false;
            }
            if (!dialog.get_field("attachment_type").get_value()) {
              frappe.msgprint(__("Attachment field is mandatory"));
              frappe.validated = false;
            }
          
            if (!dialog.get_field("connection_type").get_value()) {
              frappe.msgprint(__("Connection Type field is mandatory"));
              frappe.validated = false;
            }
            if (!dialog.get_field("water_usage_type").get_value()) {
              frappe.msgprint(__("Usage Type field is mandatory"));
              frappe.validated = false;
            }
            if (!dialog.get_field("water_usage_sub_type").get_value()) {
              frappe.msgprint(__("Usage Sub Type field is mandatory"));
              frappe.validated = false;
            }
            if (!dialog.get_field("billing_type").get_value()) {
              frappe.msgprint(__("Billing Type field is mandatory"));
              frappe.validated = false;
            }
            if (!dialog.get_field("connection_size").get_value()) {
              frappe.msgprint(__("Connection Size field is mandatory"));
              frappe.validated = false;
            }
            if (!dialog.get_field("rate").get_value()) {
              frappe.msgprint(__("Monthly Rate field is mandatory"));
              frappe.validated = false;
            }
            if (dialog.get_field("security_deposit").get_value() == 0 &&
              dialog.get_field("meterial_charges").get_value() == 0 &&
              dialog.get_field("other_charges").get_value() == 0 &&
              dialog.get_field("new_connection_charges").get_value() == 0 &&
              dialog.get_field("road_cutting_charges").get_value() == 0 &&
              dialog.get_field("meter_charges").get_value() == 0 &&
              dialog.get_field("illegal_colony_development_charges").get_value() == 0 &&
              dialog.get_field("installation_charges").get_value() == 0 &&
              dialog.get_field("labor_charges").get_value() == 0) {
              frappe.validated = false;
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
                    let result = await frappe.call({
                      method: "water_tax.utils.workflow.update_document_status",
                      args: {
                        doctype: frm.doc.doctype,
                        doc_name: frm.doc.name,
                        action: "Reject",
                        attachment: dialog.get_field("attachment_type").get_value(),
                        remarks:
                          (dialog.get_field("remarks").get_value() || "") +
                          " - " +
                          (rejectDialog.get_value("reason") || ""),
                      },
                    });

                    if (!result.exc) {
                      let mssg = `Your Connection has been rejected.`;
                      frappe.msgprint({
                        title: __("Action Completed"),
                        indicator: "green",
                        message: mssg,
                        primary: true,
                      });
                      setTimeout(function () {
                        window.location.href = '/app/water-charges';
                      }, 2000);
                      rejectDialog.hide();
                    }
                  }
                );
              },
            });
            rejectDialog.show();
          }
          // Handle the Pay action separately
          if (action === "Pay") {
            if (!(await OnlinePendingPayment(frm))) {
              frappe.confirm(
              "Do you want to mark this payment as collected?",
              async function () {
                if (frm.doc.workflow_state === "Demand Approved") {
                  savePaymentMethodDetails(frm, dialog);
                  if (cur_frm.is_dirty()) {
                    await cur_frm.save();
                  }
                }
                let result = await frappe.call({
                  method: "water_tax.utils.workflow.update_document_status",
                  args: {
                    doctype: frm.doc.doctype,
                    doc_name: frm.doc.name,
                    action: "Forward",
                    attachment: dialog.get_field("attachment_type").get_value(),
                    remarks:
                      dialog.get_field("remarks").get_value()
                  },
                });

                if (!result.exc) {
                  // Show success message and print Water Payment Receipt
                  frappe.show_alert({
                    indicator: "green",
                    message: __("New Connection Payment has been collected for your Application " + frm.doc.name + "."),
                  });

              let url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.page.water_duplicate_rece.water_duplicate_rece.duplicate_receipt_pdf");
              fetch(url, {
                  method: 'POST',
                  headers: {
                      'Content-Type': 'application/json',
                      'X-Frappe-CSRF-Token': frappe.csrf_token
                  },
                  body: JSON.stringify({
                      document_ids: frm.doc.name,
                      receipt_type:'Newconnection',
                      office_copy: true,
                  })
              })
              .then(response => response.blob())  
              .then(blob => {
                  let filename = "Newconnection-Payment-Receipt"; 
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
                }
              },
              function () {
                  frappe.msgprint({
                  title: __("Cancelled"),
                  indicator: "orange",
                  message: __("Payment Collection has been Cancelled."),
                });

                setTimeout(function () {
                  window.location.href = '/app/water-charges';
                }, 2000);

                dialog.hide();
              }
            );
            } else {
                frappe.msgprint({
                    title: __("Pending Online Payment"),
                    indicator: "red",
                    message: __("There is a pending payment for this application. Please wait for some time.")
                });
            }
          }else if (frm.doc.workflow_state === "Site Inspected") {
            if(action === "Forward") {
              frappe.confirm(
                "Are you sure you want to forward this request?",
                async function () {
                let result = await frappe.call({
                  method: "water_tax.utils.workflow.update_document_status",
                  args: {
                    doctype: frm.doc.doctype,
                    doc_name: frm.doc.name,
                    action: "Forward",
                    attachment: dialog.get_field("attachment_type").get_value(),
                    remarks:
                      dialog.get_field("remarks").get_value(),
                  },
                });
                if (!result.exc) {
                  dialog.hide();
                  frappe.msgprint(__("Demand Approval Confirmed Successfully"));
                  setTimeout(function() {
                    window.location.href = '/app/water-charges';
                  }, 2000);
                }
                }
              )
            }else if(action === "Return") {
              frappe.confirm(
                'Are you sure you want to return this request?', 
                async function(){
                  let result = await frappe.call({
                    method: "water_tax.utils.workflow.update_document_status",
                    args: {
                      doctype: frm.doc.doctype,
                      doc_name: frm.doc.name,
                      action: "Return",
                      attachment: dialog.get_field("attachment_type").get_value(),
                      remarks:
                        dialog.get_field("remarks").get_value(),
                    },
                  });
                  if (!result.exc) {
                    dialog.hide();
                    frappe.msgprint(__("Your application " + frm.doc.name + " has been returned due to issues in Site-verification. Please re-submit your application within 7 days to avoid rejection."));
                    frappe.call({
                      method: "water_tax.utils.workflow.update_document_status",
                      args: {
                        doctype: frm.doc.doctype,
                        doc_name: frm.doc.name,
                        action: "Forward",
                        attachment: "",
                        remarks: "ReturnState",
                      },
                    });
                    setTimeout(function() {
                      window.location.href = '/app/water-charges';
                    }, 2000);
                     
                }
                }, 
                function(){
        
                }
            ); 
            }

          }else if (frm.doc.workflow_state === "Payment Collected") {
             
              if(action === "Forward") {
                if((frm.doc.cheque==1 && frm.doc.cheque_approved==1) || frm.doc.cash==1 || frm.doc.upi==1 || frm.doc.pos==1) {
                    if(document.getElementById("yesNoDropdown").value==="yes") {
                      frappe.confirm(
                        "Are you sure you want to forward this request?",
                        async function () {
                        let result = await frappe.call({
                          method: "water_tax.utils.workflow.update_document_status",
                          args: {
                            doctype: frm.doc.doctype,
                            doc_name: frm.doc.name,
                            action: "Forward",
                            attachment: dialog.get_field("attachment_type").get_value(),
                            remarks:
                              dialog.get_field("remarks").get_value(),
                          },
                        });
                        if (!result.exc) {
                          dialog.hide();
                          frappe.msgprint(__("Payment Approval Confirmed Successfully"));
                          setTimeout(function() {
                            window.location.href = '/app/water-charges';
                          }, 2000);
                        }
                        }
                      )
                    }else{
                      frappe.msgprint(__("Please select 'Yes' to Proceed"));
                    }
                }else{
                  frappe.msgprint(__("The cheque has not been approved yet. Please note that it is still pending and requires further action."));
                }
              }else if(action === "Return") {
                if((frm.doc.cheque==1 && frm.doc.cheque_approved==1) || frm.doc.cash==1) {
                frappe.confirm(
                  'Are you sure you want to return this request?', 
                  async function(){
                    let result = await frappe.call({
                      method: "water_tax.utils.workflow.update_document_status",
                      args: {
                        doctype: frm.doc.doctype,
                        doc_name: frm.doc.name,
                        action: "Return",
                        attachment: dialog.get_field("attachment_type").get_value(),
                        remarks:
                          dialog.get_field("remarks").get_value(),
                      },
                    });
                    if (!result.exc) {
                      dialog.hide();
                      frappe.msgprint(__("Your application " + frm.doc.name + " has been returned due to issues. Please re-submit your application within 7 days to avoid rejection."));
                      frappe.call({
                        method: "water_tax.utils.workflow.update_document_status",
                        args: {
                          doctype: frm.doc.doctype,
                          doc_name: frm.doc.name,
                          action: "Forward",
                          attachment: "",
                          remarks: "ReturnState",
                        },
                      });
                      setTimeout(function() {
                        window.location.href = '/app/water-charges';
                      }, 2000);
                  }
                  }
              ); 
              }else{
                frappe.msgprint(__("The cheque has not been approved yet. Please note that it is still pending and requires further action."));
              }
              }
          }
          // Continue handling other workflow actions
          else if ((action === "Forward") && (frm.doc.workflow_state === "Payment Approval")) { 
            if(dialog.get_field("approval_confirmation_check").get_value()==1) {
              if (!dialog.get_field("connection_date").get_value()) {
                frappe.msgprint(__("Connection Date field is mandatory"));
                frappe.validated = false;
              }
              else if (!dialog.get_field("meter_number").get_value() && frm.doc.billing_type=="Metered") {
                frappe.msgprint(__("Meter Number field is mandatory"));
                frappe.validated = false;
              }
              else if (!dialog.get_field("meter_reading").get_value() && frm.doc.billing_type=="Metered") {
                frappe.msgprint(__("Meter Reading field is mandatory"));
                frappe.validated = false;
              }else {
              saveFinalApproveDetails(frm, dialog);
              frappe.confirm(
                "Are you sure you want to approve this request?",
                function () {
                  frappe.call({
                    method: "water_tax.utils.workflow.update_document_status",
                    args: {
                      doctype: frm.doc.doctype,
                      doc_name: frm.doc.name,
                      action: "Forward",
                      attachment: dialog.get_field("attachment_type").get_value(),
                      remarks:
                        dialog.get_field("remarks").get_value(),
                    },
                  }).then(result => {
                    water_tax.save_certificate_details(frm).then((r) => {
                      cur_dialog.hide()
                      frm.reload_doc()
                    }); 
                  });
                }
              );
            }
          }else{
            frappe.msgprint(__("Please verify your information by selecting the checkbox to proceed."));
          }
          } else if (frm.doc.workflow_state === "Document Verified"){
            if(action=="Forward" || action=="Return") {
              frappe.msgprint(__("This action cannot be processed via the web. Please log in using the mobile application to proceed."));
            }
          }
          else {
            // Confirmation messages
            const confirmationMessages = {
              "Forward": `Are you sure you want to forward this application ${frm.doc.name}?`,
              "Return": `Are you sure you want to return this application ${frm.doc.name}?`
            };

            // Check if action requires confirmation
            if (["Forward", "Return"].includes(action)) {
             // if(action=="Forward" && frm.doc.workflow_state === "Document Verified" && !dialog.get_field("attachment_type").get_value()) {
             // }else {
              frappe.confirm(
                confirmationMessages[action],
                async function () {
                  // Logic inside confirmation
                  /*if (frm.doc.workflow_state === "Document Verified") {
                    saveDemandDetails(frm, dialog);
                    saveSiteInspectionDetails(frm, dialog);
                    saveWaterConnectionDetails(frm, dialog);
                    if (cur_frm.is_dirty()) {
                      await cur_frm.save();
                    }
                  }*/

                  if (frm.doc.workflow_state === "Demand Approved") {
                    savePaymentMethodDetails(frm, dialog);
                    if (cur_frm.is_dirty()) {
                      await cur_frm.save();
                    }
                  }


                  // Update workflow status
                  let result = await frappe.call({
                    method: "water_tax.utils.workflow.update_document_status",
                    args: {
                      doctype: frm.doc.doctype,
                      doc_name: frm.doc.name,
                      action: action,
                      attachment: dialog.get_field("attachment_type").get_value(),
                      remarks:
                        dialog.get_field("remarks").get_value(),
                    },
                  });

                  let mssg = "";
                  if (action === "Forward") {
                    if (frm.doc.workflow_state === "Pending") {
                      mssg = "Your Application " + frm.doc.name + " has been approved on level-1 and moved to level-2.";
                    } else if (frm.doc.workflow_state === "Document Verified") {
                      mssg = "A New Connection Demand has been generated for your Application " + frm.doc.name + ". Please clear your Demand Amount to proceed further.";
                    } else if (frm.doc.workflow_state === "Demand Approved") {
                      mssg = "Payment Collection has been successfully completed";
                    } else if (frm.doc.workflow_state === "Returned") {
                      mssg = "Your Application " + frm.doc.name + " has been approved and moved to level-1.";
                    }else if (frm.doc.workflow_state === "Returned L2") {
                      mssg = "Your Application " + frm.doc.name + " has been approved on level-1 and moved to level-2.";
                    } else if (frm.doc.workflow_state === "Returned L3") {
                      mssg = "Your Application " + frm.doc.name + " has been approved on level-2 and moved to level-3.";
                    } else if (frm.doc.workflow_state === "Returned L4") {
                      mssg = "Your Application " + frm.doc.name + " has been approved on level-3 and moved to level-4.";
                    } else if (frm.doc.workflow_state === "Returned L5") {
                      mssg = "Your Application " + frm.doc.name + " has been approved on level-4 and moved to level-5.";
                    }
                  }

                  if (action === "Reject") {
                    if (frm.doc.workflow_state === "Pending") {
                      mssg = "Your Application " + frm.doc.name + " has been Rejected on document verification.";
                    } else if (frm.doc.workflow_state === "Document Verified") {
                      mssg = "Your Application " + frm.doc.name + " has been Rejected on Site verification.";
                    } else {
                      mssg = "Already Rejected";
                    }
                  }

                  if (action === "Return") {
                    if (frm.doc.workflow_state === "Pending") {
                      mssg = "Your application " + frm.doc.name + " has been returned due to issues in document verification. Please re-submit your application within 7 days to avoid rejection.";
                    } else if (frm.doc.workflow_state === "Document Verified") {
                      mssg = "Your application " + frm.doc.name + " has been returned due to issues in Site-verification. Please re-submit your application within 7 days to avoid rejection.";
                    } else if (frm.doc.workflow_state === "Demand Approved") {
                      mssg = "Your application " + frm.doc.name + " has been returned due to issues in Site-verification. Please re-submit your application within 7 days to avoid rejection.";
                    } else {
                      mssg = "Already Returned";
                    }
                  }

                  if (!result.exc) {
                    if (frm.doc.workflow_state === "Document Verified") { 
                      frappe.call({
                        method: "water_tax.utils.workflow.update_document_status",
                        args: {
                          doctype: frm.doc.doctype,
                          doc_name: frm.doc.name,
                          action: "Forward",
                          attachment: "",
                          remarks:"ReturnState",
                        },
                      });
                    }
                    if (frm.doc.workflow_state === "Demand Approved") { 
                      frappe.call({
                        method: "water_tax.utils.workflow.update_document_status",
                        args: {
                          doctype: frm.doc.doctype,
                          doc_name: frm.doc.name,
                          action: "Forward",
                          attachment: "",
                          remarks:"ReturnState",
                        },
                      });
                    }

                    mspin = 1;
                    frappe.msgprint({
                      title: __("Action Completed"),
                      indicator: "green",
                      message: mssg,
                      primary: true,
                    });
                    setTimeout(function () {
                      window.location.href = '/app/water-charges';
                    }, 1000);
                  }

                  dialog.hide();
                },
                function () {
                  // Handle cancellation
                  frappe.msgprint({
                    title: __("Cancelled"),
                    indicator: "orange",
                    message: __("Action has been cancelled."),
                  });
                }
              );
            //}
            } 
          }

        } catch (error) {
          frappe.msgprint({
            title: __("Error"),
            indicator: "red",
            message: __(
              "An error occurred during the process. Please try again."
            ),
          });
        }
      });
    }
  } catch (err) {
    frappe.msgprint({
      title: __("Error"),
      indicator: "red",
      message: __("Unable to fetch actions. Please try again later."),
    });
  }
}


function validate_language_field(cdt, cdn, language, fieldname, message) {
  const patterns = {
    hindi: /^[\u0900-\u097F\s]+$/,
    english: /^[A-Za-z\s]*$/,
  };
  let doc = locals[cdt][cdn];
  let fieldValue = doc[fieldname];
  let pattern = patterns[language];

  if (fieldValue && !pattern.test(fieldValue)) {
    frappe.model.set_value(cdt, cdn, fieldname, "");
    frappe.msgprint(__(message));
  }
}

function togglePaymentMethodDetails(frm) {
  const selectedMethod = $('input[name="payment_method"]:checked').val();

  // Hide all the payment method specific fields initially
  $("#chequeDetails").hide();
  $("#posDetails").hide();
  $("#upiDetails").hide();
  $("#otherDetails").hide();

  // Show the specific fields based on the selected payment method
  if (selectedMethod === "cheque") {
      $("#chequeDetails").show();
  } else if (selectedMethod === "pos") {
      $("#posDetails").show();
  } else if (selectedMethod === "upi") {
      $("#upiDetails").show();
  } else if (selectedMethod === "other_payment") {
      $("#otherDetails").show();
  }
}

function getcurrentdate(){
  var today = new Date();
  var day = String(today.getDate()).padStart(2, '0');  
  var month = String(today.getMonth() + 1).padStart(2, '0');  
  var year = today.getFullYear();
  var currentDate = year + '-' + month + '-' + day; 
  return currentDate
}
function setReadOnlyFields(frm, isReadOnly) {
  const applicantNameFields = [
    "applicant_name_english", 
    "applicant_name_hindi"
  ];
  
  applicantNameFields.forEach(field => {
    var df = frappe.meta.get_docfield("Water Applicant Details", field, frm.doc.name);
    df.read_only = isReadOnly ? 1 : 0;
  });
}

async function OnlinePendingPayment(frm) {
    let result = await frappe.call({
        method: "water_tax.water_tax.doctype.water_connection.water_connection.online_pending_payment",
        args: {
            doc: frm.doc
        }
    });
    return result.message;
}