frappe.provide('frappe.water_commonFilters');

frappe.water_commonFilters = {
    columnNames: [
        { key: "name", label: "Water Connection" },
        { key: "old_water_id", label: "Old Water ID" },
        { key: "applicant_name_english", label: "Name" },
        { key: "ward", label: "Ward" },
        { key: "zone", label: "Zone" },
        { key: "colony", label: "Colony" },
        { key: "address", label: "Address"},
        { key: "mobile_number", label: "Mobile No" },
        { key: "connection_type", label: "Connection Type" },
        { key: "water_usage_type", label: "Usage Type" },
        { key: "water_usage_sub_type", label: "Sub Usage Type" },
        { key: "connection_size", label: "Size" }
    ],

    filters_dict(page) {
        return [
            { fieldname: 'ulb', label: 'ULB Code', fieldtype: 'Link', options: "ULB", placeholder: "ULB(auto fill per user authorization)", reqd: 1 },
            { fieldname: 'name', label: 'Water Connection ID', fieldtype: 'Data', placeholder: "Enter" },
            { fieldname: 'old_water_id', label: 'Old Water ID', fieldtype: 'Data', placeholder: "Enter" },
            {
                fieldname: 'ward', label: 'Ward', fieldtype: 'Link', options: 'Ward', placeholder: "Select",
                get_query: function () {
                    return {
                        query: "property_tax.controllers.queries.get_ward_filter",
                        filters: { ulb_city_code: page.ulb.get_value()
                         }
                    };
                }
            },
            {
                fieldname: 'zone', label: 'Zone', fieldtype: 'Link', options: 'Zone', placeholder: "Select",
                get_query: function () {
                    return {
                        query: "property_tax.controllers.queries.get_zone_filter",
                        filters: { ulb_city_code: page.ulb.get_value()
                         }
                    };
                }
            },
            {
                fieldname: 'colony', label: 'Colony', fieldtype: 'Link', options: 'Colony', placeholder: "Select",
                get_query: function () {
                    if (!page.ulb.get_value()) {
                        frappe.msgprint(__("Please Enter ULB to proceed"));
                        return {};
                    } else {
                        return {
                            query: "property_tax.controllers.queries.get_colony_filter",
                            filters: { ulb_city_code: page.ulb.get_value() }
                        };
                    }
                }
            },
            { fieldname: 'address', label: 'Address', fieldtype: 'Data', placeholder: "Enter" },
            { fieldname: 'mobile_number', label: 'Mobile Number', fieldtype: 'Data', placeholder: "Enter" },
            { fieldname: 'applicant_name_english', label: 'Consumer Name', fieldtype: 'Data', placeholder: "Enter" },
            { fieldname: 'rental', label: 'Rental ID', fieldtype: 'Data', placeholder: "Enter Rental ID" },
            { fieldname: 'property', label: 'Property ID', fieldtype: 'Data', placeholder: "Enter Property ID" },
            { fieldname: 'samagra_id', label: 'Samagra ID', fieldtype: 'Data', placeholder: "Enter" },
        ];
    },

    create_common_filters(page) {
        $(page.body).addClass("page-layout-main-section");
        $('<h4 class="form-section-heading">Search Criteria</h4>').appendTo(page.body);

        const filters = frappe.water_commonFilters.filters_dict(page);
        const filter_group = $('<div class="row"></div>').appendTo(page.body);

        filters.forEach(filter => {
            const field_wrapper = $('<div class="col-md-3"></div>').appendTo(filter_group);
            const field = frappe.ui.form.make_control({
                df: filter,
                parent: field_wrapper,
                render_input: true
            });
            field.refresh();
            page[filter.fieldname] = field;
        });

        frappe.water_commonFilters.set_default_ulb_based_on_user_permission(page);
        frappe.water_commonFilters.create_action_buttons(page);

        $('#clear_btn').on('click', function () {
            page.body.find('.result-container').remove();
            filters.forEach(filter => {
                page[filter.fieldname].set_value('');
            });
        });
    },

    create_action_buttons(page) {
        $(`
            <div class="form-group row">
                <div class="col-sm-12 text-right mt-4">
                    <button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">Clear</button>
                    <button class="btn btn-primary search-btn btn-md px-5" id="search_btn">Search</button>
                </div>
            </div>
        `).appendTo(page.body);
    },

    on_search(page, method, redirect_to) {
        $('#search_btn').on('click', function () {
            const filters = frappe.water_commonFilters.gather_filters(page);
            page.current_page = 1; // Reset to first page
            frappe.water_commonFilters.search_data(page, filters, method, redirect_to);
        });
    },

    search_data(page, filters, method, redirect_to) {
        frappe.water_commonFilters.validate_data(page);
        page.body.find('.result-container').remove();

        const args = { ...filters, page: page.current_page, page_size: page.page_size };
        if (frappe.water_commonFilters.additional_filters) {
            args.additional_filters = frappe.water_commonFilters.additional_filters;
        }

        frappe.call({
            method,
            args,
            freeze: true,
            freeze_message: __("Searching Data...")
        }).then(resp => {
            frappe.water_commonFilters.update_pagination(page);
            frappe.water_commonFilters.display_results(resp.message, page, redirect_to);
        });
    },

    gather_filters(page) {
        let filters = {};
        const filter_dict = frappe.water_commonFilters.filters_dict(page);

        filter_dict.forEach(filter => {
            if (page[filter.fieldname] && page[filter.fieldname].get_value()) {
                filters[filter.fieldname] = page[filter.fieldname].get_value();
            }
        });

        if (frappe.water_commonFilters.remove_filters && frappe.water_commonFilters.remove_filters.length) {
            for (let filter_to_remove of frappe.water_commonFilters.remove_filters) {
                delete filters[filter_to_remove];
            }
        }

        return filters;
    },

    update_results(page) {
        const filters = frappe.water_commonFilters.gather_filters(page);
        frappe.water_commonFilters.search_data(page, filters, method, "Water Tax Cash Desk");
    },

    display_results(results, page, redirect_to) {
        const finl = results.results;
        const result_container = $('<div class="result-container"></div>').appendTo(page.body);

        if (finl.length === 0 && !page["property"].get_value()) {
            frappe.water_commonFilters.display_empty_state(page);
            return;
        } else if (finl.length === 0 && page["property"].get_value()) {
            frappe.water_commonFilters.display_empty_state2(page);
            return;
        }

        const columnNames = frappe.water_commonFilters.columnNames;
        const table = $(`
            <style>
                .table thead {
                    background-color: #eef2ff;
                }
                .table tbody tr:hover {
                    background-color: #f5f5f5;
                    cursor: pointer;
                }
            </style>
            <table class="table table-bordered">
                <thead>
                    <tr>
                        ${columnNames.map(col => `<th>${col.label}</th>`).join('')}
                    </tr>
                </thead>
                <tbody></tbody>
            </table>
        `).appendTo(result_container);;

        finl.forEach(row => {
            const table_row = $(`
                <tr>${columnNames.map(col => `<td>${row[col.key] || ''}</td>`).join('')}</tr>
            `).appendTo(table.find('tbody'));

            table_row.on('click', function () {
                if (row["correction_required"]) {
                    frappe.call({
                        method: "property_tax.property_tax.page.cash_desk_search.cash_desk_search.get_red_flagged_fields",
                        args: {
                            "reference_doctype": "Water",
                            "reference_name": row["name"]
                        },
                        callback: function (response) {
                            const red_flag_fields = response.message;
                            if (red_flag_fields && red_flag_fields.length > 0) {
                                property_tax.openDataCorrectionDialog("Water ID", row["name"], red_flag_fields, correctionRequiredCount, page);
                            }
                        }
                    });
                } else {
                    let return_id_details = frappe.water_commonFilters.return_id_details;
                    if (return_id_details && return_id_details.length) {
                        for (let idx in return_id_details) {
                            frappe.route_options[return_id_details[idx].key] = row[return_id_details[idx].value];
                        }
                    } else {
                        frappe.route_options = { "water_connection": row.name };
                    }
                    frappe.new_doc(redirect_to);
                }
            });
        });

        frappe.water_commonFilters.create_paginations_controls(page, result_container);
        frappe.water_commonFilters.set_pagination_button_event_handler(page);
        frappe.water_commonFilters.update_pagination(page);
    },

    create_paginations_controls(page, result_container) {
        $(`
            <div class="form-group row text-center result-container">
                <div class="col-sm-12">
                    <button id="prev_btn" class="btn btn-secondary" ${page.current_page === 1 ? 'disabled' : ''}>Previous</button>
                    <span id="page_info" style="margin: 0 10px;">Page ${page.current_page}</span>
                    <button id="next_btn" class="btn btn-secondary">Next</button>
                </div>
            </div>
        `).appendTo(result_container);
    },

    set_pagination_button_event_handler(page) {
        $('#prev_btn').on('click', function () {
            if (page.current_page > 1) {
                page.current_page--;
                frappe.water_commonFilters.update_results(page);
            }
        });

        $('#next_btn').on('click', function () {
            page.current_page++;
            frappe.water_commonFilters.update_results(page);
        });
    },

    update_pagination(page) {
        $('#page_info').text(`Page ${page.current_page}`);
        $('#prev_btn').prop('disabled', page.current_page === 1);
    },

    display_empty_state(page) {
        $('<div class="result-container"></div>')
            .appendTo(page.body)
            .append('<div>No Water data found based on the selected filter.</div>')
            .css({
                'text-align': 'center',
                'font-weight': 'bold',
                'padding': '200px',
                'color': '#000000',
                'background-color': '#eef2ff',
                'border': '2px solid #000000',
                'border-radius': '5px'
            });
    },

    display_empty_state2(page) {
        $('<div class="result-container"></div>')
            .appendTo(page.body)
            .append('<div>This property ID does not have any Water Connections linked.</div>')
            .css({
                'text-align': 'center',
                'font-weight': 'bold',
                'padding': '200px',
                'color': '#000000',
                'background-color': '#eef2ff',
                'border': '2px solid #000000',
                'border-radius': '5px'
            });
    },

    clear(page) {
        page.body.find('.result-container').remove();
        filters.forEach(filter => {
            page[filter.fieldname].set_value('');
        });
    },

    set_default_ulb_based_on_user_permission(page) {
        if (frappe.session.user !== "Administrator") {
            frappe.call({
                method: 'frappe.client.get_value',
                args: {
                    'doctype': 'User Permission',
                    'filters': { 'user': frappe.session.user, 'allow': "ULB" },
                    'fieldname': ['for_value']
                },
                callback: function (r) {
                    if (!r.exc) {
                        page["ulb"].set_value(r.message.for_value);
                    }
                }
            });
        }
    },

    validate_data(page) {
        const mobileNo = page["mobile_number"].get_value();
        const ulb = page["ulb"].get_value();

        if (mobileNo && (!/^\d{10}$/.test(mobileNo))) {
            frappe.msgprint(__('Please enter a valid 10-digit mobile number.'));
            throw ("Invalid mobile number");
        }

        if (!ulb) {
            frappe.msgprint(__('Please enter ULB to proceed'));
            throw ("ULB Missing");
        }
    }
};