frappe.pages['water-number-card'].on_page_load = function (wrapper) {
    $(wrapper).empty();
    var page = frappe.ui.make_app_page({
        parent: wrapper,
        title: 'Water Number Card',
        single_column: true
    });

    const main_container = $('<div class="main-container"></div>').appendTo(page.body);

    const search_criteria_container = $('<div class="search-criteria section-container"></div>').appendTo(main_container);
    $(`<h4 class="form-section-heading"></h4>`).appendTo(search_criteria_container);

    $(search_criteria_container).addClass("page-layout-main-section");

    const filters = [
        {
            fieldname: "workflow_state",
            label: "Document Status",
            fieldtype: "Data",
            reqd: true,
            read_only: true
        },
    ];
    const filter_group = $('<div class="form-row" style="margin-bottom: 20px; display: flex; justify-content: space-between;"></div>').appendTo(search_criteria_container);

    filters.forEach((filter) => {
        const field_wrapper = $('<div class="form-group" style="flex: 1; margin-right: 10px;"></div>').appendTo(filter_group);
        const field = frappe.ui.form.make_control({
            df: filter,
            parent: field_wrapper,
            render_input: true,
        });
        field.refresh();
        page[filter.fieldname] = field;
    });

    function getQueryParam(param) {
        const urlParams = new URLSearchParams(window.location.search);
        return urlParams.get(param);
    }

    // Extract workflow_state from the URL
    const workflowState = getQueryParam('state');
    const pageSize = 20;
    let currentPage = 1;

    if (workflowState) {
        page.workflow_state.set_value(workflowState);
        search_applications({ workflow_state: workflowState }, currentPage);
    }

    function search_applications(filters, pageNumber) {
        page.body.find(".result-container").remove(); // Clean up previous results
        frappe.call({
            method: "water_tax.water_tax.page.water_number_card.water_number_card.get_records",
            args: { ...filters, page: pageNumber, page_size: pageSize },
            callback: function (r) {
                if (r.message) {
                    const { water_disconnection, water_reconnection, water_connection, water_noc, total_records } = r.message;
                    display_results(water_disconnection, water_reconnection, water_connection, water_noc, total_records, pageNumber);
                } else {
                    display_no_results_message();
                }
            },
        });
    }

    function display_results(water_disconnection, water_reconnection, water_connection, water_noc, total_records, currentPage) {
        const result_container = $('<div class="result-container" id="property-results"></div>').appendTo(page.body);

        // Create a table for displaying results
        const table = $(`
            <style>
                .table thead {
                    background-color: #eef2ff;
                }
                .table tbody tr:hover {
                    background-color: #f5f5f5;
                }
            </style>
            <table class="table table-bordered">
                <thead>
                    <tr>
                        <th>Application Type</th>
                        <th>Application ID</th>
                        <th>Consumer Name</th>
                        <th>Address/House No</th>
                        <th>Ward</th>
                        <th>Zone</th>
                        <th>Colony</th>
                        <th>Mobile No.</th>
                        <th>Connection Type</th>
                        <th>Usage Type</th>
                        <th>Sub Usage Type</th>
                        <th>Connection Size</th>
                        <th>Action</th>
                    </tr>
                </thead>
                <tbody></tbody>
            </table>
        `).appendTo(result_container);

        // Combine both datasets
        const all_results = [
            ...water_disconnection.map((r) => ({ ...r, record_type: "Disconnection" })),
            ...water_reconnection.map((r) => ({ ...r, record_type: "Reconnection" })),
            ...water_connection.map((r) => ({ ...r, record_type: "New Connection" })),
            ...water_noc.map((r) => ({ ...r, record_type: "NOC" }))
        ];
    
        all_results.sort((a, b) => {
            const priority = {
                "New Connection": 1,
                "Reconnection": 2,
                "NOC": 3,
                "Disconnection": 4,
            };
            return priority[a.record_type] - priority[b.record_type];
        });
    
        // Populate the table with results
        all_results.forEach((result) => {
            const row = $(`
                <tr>
                    <td style="color: ${result.record_type === 'Disconnection' ? 'red' : result.record_type === 'New Connection' ? 'darkblue' : (result.record_type === 'NOC' ? 'brown' : 'green')};">
                        ${result.record_type || ""}
                    </td>
                    <td>${result.name || ""}</td>
                    <td>${result.consumer_name || result.applicant_name_english || ""}</td>
                    <td>${result.address || result.house_no || result.house_no_english || ""}</td>
                    <td>${result.ward || ""}</td>
                    <td>${result.zone || ""}</td>
                    <td>${result.colony_name || result.colony || ""}</td>
                    <td>${result.mobile_number || ""}</td>
                    <td>${result.connection_type || result.connetion_type || ""}</td>
                    <td>${result.connection_usage_type || result.usage_type || result.water_usage_type || ""}</td>
                    <td>${result.connection_usage_sub_type || result.usage_sub_type || result.water_usage_sub_type || ""}</td>
                    <td>${result.connection_size || ""}</td>
                    <td>
                        <button class="btn btn-primary btn-sm apply-action">
                            View Details
                        </button>
                    </td>
                </tr>
            `).appendTo(table.find("tbody"));

            // Add event listener for action button
            row.find(".apply-action").on("click", function () {
                if (result.record_type === "Reconnection") {
                    frappe.set_route("Form", "Water Reconnection", result.name);
                }
                if (result.record_type === "Disconnection") {
                    frappe.set_route("Form", "Water Disconnection", result.name);
                }
                if (result.record_type === "New Connection") {
                    frappe.set_route("Form", "Water Connection", result.name);
                }
                if (result.record_type === "NOC") {
                    frappe.set_route("Form", "Water Charges Apply for NOC", result.name);
                }
            });
        });

        // Pagination Controls
        const pagination_container = $('<div class="pagination-container"></div>').appendTo(result_container);
        pagination_container.html(`
            <div style="display: flex; justify-content: center; margin-top: 15px;">
                <button class="btn btn-secondary prev-page" ${currentPage === 1 ? "disabled" : ""}>Previous</button>
                <span style="margin: 0 10px;">Page ${currentPage} of ${Math.ceil(total_records / pageSize)}</span>
                <button class="btn btn-secondary next-page" ${currentPage * pageSize >= total_records ? "disabled" : ""}>Next</button>
            </div>
        `);
    
        pagination_container.find(".prev-page").on("click", function () {
            if (currentPage > 1) {
                search_applications({ workflow_state: page.workflow_state.get_value() }, --currentPage);
            }
        });
    
        pagination_container.find(".next-page").on("click", function () {
            if (currentPage * pageSize < total_records) {
                search_applications({ workflow_state: page.workflow_state.get_value() }, ++currentPage);
            }
        });
    }

    function display_no_results_message() {
        const result_container = $('<div class="result-container" id="property-results"></div>').appendTo(page.body);
        $('<p>No results found</p>').appendTo(result_container);
    }
};
