frappe.pages['bill-print'].on_page_show = function (wrapper) {
    $(wrapper).empty();

    // Initialize Page
    let page = frappe.ui.make_app_page({
        parent: wrapper,
        title: 'Bill Print',
        single_column: true
    });

    // Page Properties
    page.current_page = 1;
    page.page_size = 50;
    page.total_results = 0;

    // Clear existing actions
    page.clear_actions();
    page.clear_menu();
    page.clear_custom_actions();
    $(page.body).addClass("page-layout-main-section");

    // Render Search Criteria Section
    render_search_criteria(page);

    // Attach Button Actions
    attach_button_actions(page);
};

function render_search_criteria(page) {
    $('<h4 class="form-section-heading">Search Criteria</h4>').appendTo(page.body);

    const search_filters = get_search_filters(page);
    const filter_group = $('<div class="row"></div>').appendTo(page.body);

    search_filters.forEach((filter) => {
        const field_wrapper = $('<div class="col-md-3"></div>').appendTo(filter_group);
        const field = frappe.ui.form.make_control({
            df: filter,
            parent: field_wrapper,
            render_input: true
        });
        field.refresh();
        page[filter.fieldname] = field;

        if (filter.fieldname === "mobile_number") {
            validate_mobile_number(page);
        }
    });

    // if (frappe.session.user !== "Administrator") {
    //     water_tax.set_default_ulb(page, "ulb");
    // }
}

function get_search_filters(page) {
    return [
        { fieldname: "ulb", label: "ULB Code", fieldtype: "Link", options: "ULB", placeholder: "Select ULB", reqd: 1 },
        { fieldname: "billing_type", label: "Billing Type", fieldtype: "Link", options: "Water Billing Type", placeholder: "Select Billing Type" },
        { fieldname: "year", label: "Year", fieldtype: "Link", options: "Fiscal Year", placeholder: "Select Year", reqd: 1 },
        { fieldname: "month", label: "Month", fieldtype: "Select", options: "\n1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12", placeholder: "Select Month", reqd: 1 },
        { fieldname: "ward", label: "Ward", fieldtype: "Link", options: "Ward", placeholder: "Select Ward", get_query: () => get_query_filter(page, "ward") },
        { fieldname: "zone", label: "Zone", fieldtype: "Link", options: "Zone", placeholder: "Select Zone", get_query: () => get_query_filter(page, "zone") },
        { fieldname: "from_amount", label: "From Amount", fieldtype: "Currency", placeholder: "Enter Amount" },
        { fieldname: "to_amount", label: "To Amount", fieldtype: "Currency", placeholder: "Enter Amount" },
        { fieldname: "colony", label: "Colony", fieldtype: "Link", options: "Colony", placeholder: "Select Colony", get_query: () => get_query_filter(page, "colony") },
        { fieldname: "mobile_number", label: "Mobile Number", fieldtype: "Data", placeholder: "Input Mobile Number" },
        { fieldname: "water_connection", label: "Water Connection ID", fieldtype: "Small Text", placeholder: "Input Water ID", description: "Type comma-separated Water IDs here", max_height: "60px" }
    ];
}

function get_query_filter(page, filter_name) {
    return {
        query: `property_tax.controllers.queries.get_${filter_name}_filter`,
        filters: {
            ulb_city_code: page.ulb.get_value()
        }
    };
}

function validate_mobile_number(page) {
    page.mobile_number.$input.on('blur', function () {
        const mobileNo = page.mobile_number.get_value();
        if (mobileNo && !/^\d{10}$/.test(mobileNo)) {
            frappe.msgprint({
                title: __('Invalid Mobile Number'),
                indicator: 'red',
                message: __('Please enter a valid 10-digit mobile number.')
            });
            page.mobile_number.set_value('');
        }
    });
}

function attach_button_actions(page) {
    const desc_msg = __('Click "View Bill Print Logs" to check status or download old Generated bills.');

    const button_group = $(`
        <div class="form-group row mt-5">
            <div class="col-sm-6"><strong>${desc_msg}</strong></div>
            <div class="col-sm-12 text-right">
                <button class="btn btn-outline-danger clear-btn px-5 mr-2" id="clear_btn">Clear</button>
                <button class="btn btn-primary search-btn px-5" id="search_btn">Search</button>
                <button class="btn btn-primary logs-btn px-5" id="get_bill_print_log">View Bill Print Logs</button>
            </div>
        </div>
    `).appendTo(page.body);

    $(".search-btn").on("click", function () {
        page.current_page = 1;
        const filters = gather_filters(page);
        clear_results(page);
        search_applications(filters, page);
    });

    $("#get_bill_print_log").on("click", function () {
        const filters = gather_filters(page, for_log = true);
        get_bill_print_log(filters).then(logs => show_bill_logs(logs, page));
    });

    $(".clear-btn").on("click", function () {
        clear_filters(page);
    });
}

function gather_filters(page, for_log=false) {
    filters ={
        ulb: page["ulb"].get_value(),
        assessment_year: page["year"].get_value(),
        month: page["month"].get_value(),
        ward: page["ward"].get_value(),
        zone: page["zone"].get_value(),
        billing_type: page["billing_type"].get_value(),
        
    };
    
    if (!for_log) {
        filters.from_amount= page["from_amount"].get_value()
        filters.to_amount = page["to_amount"].get_value()
        filters.colony = page["colony"].get_value()
        filters.water_id =  page["water_connection"].get_value()
        filters.page = page.current_page
        filters.page_size = page.page_size
        filters.mobile_number = page["mobile_number"].get_value()
    }
    return filters
}

function clear_results(page) {
    page.body.find(".result-container, .logs-container").remove();
}

function clear_filters(page) {
    const search_filters = get_search_filters(page);
    search_filters.forEach(filter => {
        page[filter.fieldname].set_value("");
    });
    $(".search-btn").prop('disabled', false).text('Search');
    clear_results(page);
}

function search_applications(filters, page) {
    clear_results(page)
    frappe.call({
        method: "water_tax.utils.get_data_bill_print_v2",
        args: filters,
        freeze: true,
        freeze_message: "Searching Results...",
        callback: function (r) {
            if (r.message.length > 0) {
                if (!page["year"].get_value() || !page["month"].get_value()) {
                    frappe.msgprint("Please select Mandatory fields");
                } else {
                    display_results(r.message, page, filters);
                }
            } else {
                display_no_results_message(page);
            }
        }
    });
}

function update_results(page) {
    const filters = gather_filters(page);
    search_applications(filters, page);
}

function display_results(results, page, filters) {
    let selectedApplication = [];
    const result_container = $('<div class="result-container" id="results"></div>').appendTo(page.body);

    const table = create_results_table(result_container);

    populate_table_rows(results, table, selectedApplication);

    add_select_all_functionality(table, selectedApplication, results);

    if (!$('#section_173_checkl').length) {
        add_section_checkboxes(page, filters);
    }

    bindDownloadButtons(table, results, page);
    add_pagination_controls(page, result_container);
}

function create_results_table(container) {
    return $(
        `<style>
            .table thead { background-color: #eef2ff; }
            .table tbody tr:hover { background-color: #f5f5f5; }
        </style>
        <table class="table table-bordered">
            <thead>
                <tr>
                    <th><input type="checkbox" id="select_all"></th>
                    <th>Water Connection ID</th>
                    <th>Name</th>
                    <th>Address</th>
                    <th>Connection Type</th>
                    <th>Connection Size</th>
                    <th>Current Month Fees</th>
                    <th>Current Penalty</th>
                    <th>Arrears Fees</th>
                    <th>Arrears Penalty</th>
                    <th>View All</th>
                </tr>
            </thead>
            <tbody></tbody>
        </table>`
    ).appendTo(container);
}

function populate_table_rows(results, table, selectedApplication) {
    results.forEach(result => {
        const row = $(
            `<tr>
                <td><input type="checkbox" class="select-application" data-id="${result.name || ''}"></td>
                <td>${result.water_id || ''}</td>
                <td>${result.consumer_name || ''}</td>
                <td>${result.address || ''}</td>
                <td>${result.connection_type || ''}</td>
                <td>${result.connection_size || ''}</td>
                <td>${result.current_fees?.toFixed(2) || ''}</td>
                <td>${result.current_penalty?.toFixed(2) || ''}</td>
                <td>${result.arrear_fees?.toFixed(2) || ''}</td>
                <td>${result.arrear_penalty?.toFixed(2) || ''}</td>
                <td><button type="button" class="open-dialog-btn"><i class="fa fa-search"></i></button></td>
            </tr>`
        ).appendTo(table.find("tbody"));

        row.find("button").on("click", () => open_dialog(result));
        row.find(".select-application").on("change", function () {
            toggle_selected_application(this, selectedApplication);
        });
    });
}

function add_select_all_functionality(table, selectedApplication, results) {
    $("#select_all").on("change", function () {
        const isChecked = $(this).prop("checked");
        table.find(".select-application").prop("checked", isChecked);
        selectedApplication.length = 0;
        if (isChecked) {
            selectedApplication.push(...results.map(result => result.name));
        }
    });
}

function toggle_selected_application(checkbox, selectedApplication) {
    const appId = $(checkbox).data("id");
    if ($(checkbox).is(":checked")) {
        if (!selectedApplication.includes(appId)) selectedApplication.push(appId);
    } else {
        selectedApplication.splice(selectedApplication.indexOf(appId), 1);
    }
}

function add_section_checkboxes(page, filters) {
    $(
        `<div class="download-button-container1">
            <input type="checkbox" id="section_173_check">
            <label for="section_173_check" id="section_173_checkl" class="checkbox-label">Section 173</label>
            <input type="checkbox" id="section_174_check">
            <label for="section_174_check" id="section_174_checkl" class="checkbox-label">Section 174</label>
             <button class="btn btn-sm btn-success" style="margin-right: 10px;" id="downloadExcelBtn">
                                            <i class="fa fa-file-excel-o" aria-hidden="true"></i>
                                            ${__('Excel')}
                                        </button>
        </div>`
    ).appendTo(page.body);

    $("#section_173_check").on("click", function () {
        $("#section_174_check").prop("checked", false);
    });
    $("#section_174_check").on("click", function () {
        $("#section_173_check").prop("checked", false);
    });
    $('#downloadExcelBtn').on('click', function () {
        get_print_for_all_connection(page, lang = "en","excel")

    });
}

function add_pagination_controls(page, container) {
    const pagination_controls = $(
        `<div class="form-group row text-center result-container">
            <div class="col-sm-12">
                <button id="prev_btn" class="btn btn-secondary" ${page.current_page === 1 ? 'disabled' : ''}>Previous</button>
                <span id="page_info" style="margin: 0 10px;">Page ${page.current_page}</span>
                <button id="next_btn" class="btn btn-secondary"}>Next</button>
            </div>
        </div>`
    ).appendTo(container);

    $('#prev_btn').on('click', function () {
        if (page.current_page > 1) {
            page.current_page--;
            update_results(page);
        }
    });

    $('#next_btn').on('click', function () {
        if (page.current_page) {
            page.current_page++;
            update_results(page);
        }
    });
}

function bindDownloadButtons(table, finl, page) {
    const downloadAllButton = $(`
       <style>
			.download-button-container {
				position: fixed;
				bottom: 20px;
				right: 30px;
				z-index: 999;
				display: none; /* Initially hidden */
			}
			.floating-button {
				position: fixed;
				bottom: 20px;
				right: 20px;
				background-color: #164897;
				color: white;
				border: none;
				border-radius: 50%;
				padding: 15px;
				font-size: 20px;
				cursor: pointer;
				z-index: 1000;
			}
			.floating-button i {
				font-size: 24px;
			}
		</style>

		<!-- Floating Button -->
		<button class="floating-button" id="floating_button">
			<i class="fa fa-download"></i> 
		</button>


		<!-- Download Button Container -->
		<div class="download-button-container" id="download_buttons">
			<div class="form-group row">
				<div class="col-sm-12 text-right">
					<button class="btn btn-primary btn-md px-5" id="download_all_btn_eng">Download English</button>
					<button class="btn btn-primary btn-md px-5" id="download_all_btn_hi">Download Hindi</button>
					<button class="btn btn-primary btn-md px-5" id="download_all_print_btn_eng">Download English (All connection)</button>
					<button class="btn btn-primary btn-md px-5" id="download_all_print_btn_hi">Download Hindi (All connection)</button>
				</div>
			</div>
		</div>

    `).appendTo(table.closest('.result-container'));

    $("#floating_button").on("click", function () {
        var buttonContainer = document.getElementById('download_buttons');
        // Toggle visibility
        if (buttonContainer.style.display === 'none' || buttonContainer.style.display === '') {
            buttonContainer.style.display = 'block';
        } else {
            buttonContainer.style.display = 'none';
        }
    })

    $("#download_all_btn_eng").on("click", function () {
        const selectedRecords = [];
        table.find(".select-application:checked").each(function () {
            const recordId = $(this).data("id");
            const record = finl.find(item => item.name === String(recordId));
            if (record) selectedRecords.push(record);
        });

        if (selectedRecords.length > 0) {
            selectedRecords.forEach((sr) => {
                download_all_records_english(sr, page.ulb.get_value());
            });
        } else {
            msgprint('Please select at least one record to download.');
        }
    });

    $("#download_all_btn_hi").on("click", function () {
        const selectedRecords = [];
        table.find(".select-application:checked").each(function () {
            const recordId = $(this).data("id");
            const record = finl.find(item => item.name === String(recordId));
            if (record) selectedRecords.push(record);
        });

        if (selectedRecords.length > 0) {
            selectedRecords.forEach((sr) => {
                download_all_records_hindi(sr, page.ulb.get_value());
            });
        } else {
            msgprint('Please select at least one record to download.');
        }
    });

    $("#download_all_print_btn_eng").on("click", () => {
        get_print_for_all_connection(page, lang = "en","pdf")
    })

    $("#download_all_print_btn_hi").on("click", () => {
        get_print_for_all_connection(page, lang = "hi","pdf")
    })
}

function update_pagination(page) {
    $('#page_info').text(`Page ${page.current_page}`);
    $('#prev_btn').prop('disabled', page.current_page === 1);
    $('#next_btn').prop('disabled', page.current_page * page.page_size >= page.total_results);
}

function download_all_records_english(selectedRecords, ulb) {
    if (!selectedRecords || selectedRecords.length === 0) {
        msgprint('No records selected for download.');
        return;
    }
    var print_format = "173";
    // Check print format based on checkboxes
    if ($("#section_173_check").prop('checked')) {
        print_format = "173";
    }
    if ($("#section_174_check").prop('checked')) {
        print_format = "174";
    }
    var jsonData = JSON.stringify(selectedRecords);
    let url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.page.bill_print.bill_print.download_custom_pdf");

    // Fetch the PDF from the backend
    fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-Frappe-CSRF-Token': frappe.csrf_token
        },
        body: JSON.stringify({
            document_ids: jsonData,
            section: print_format,
            language: 'en',
            ulb,

        })
    })
        .then(response => response.blob())
        .then(blob => {
            let file_name = `water_bill_.pdf`; // Adjust file name as needed
            let link = document.createElement('a');
            link.href = window.URL.createObjectURL(blob);
            link.download = file_name;
            link.click();
        })
        .catch(error => {
            console.error("Error generating PDF:", error);
        });
}

function download_all_records_hindi(selectedRecords, ulb) {
    // Check if selectedRecords is empty
    if (!selectedRecords || selectedRecords.length === 0) {
        msgprint('No records selected for download.');
        return;
    }

    var print_format = "173";
    // Check print format based on checkboxes
    if ($("#section_173_check").prop('checked')) {
        print_format = "173";
    }
    if ($("#section_174_check").prop('checked')) {
        print_format = "174";
    }

    let url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.page.bill_print.bill_print.download_custom_pdf");

    fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-Frappe-CSRF-Token': frappe.csrf_token
        },
        body: JSON.stringify({
            document_ids: selectedRecords,
            section: print_format,
            language: 'hindi',
            ulb,

        })
    })
        .then(response => response.blob())
        .then(blob => {
            let file_name = `water_bill_.pdf`; // Adjust file name as needed
            let link = document.createElement('a');
            link.href = window.URL.createObjectURL(blob);
            link.download = file_name;
            link.click();
        })
        .catch(error => {
            console.error("Error generating PDF:", error);
        });
}

function open_dialog(result) {
    const dialog = new frappe.ui.Dialog({
        title: "Consumer Details",
        fields: [
            {
                "fieldname": "water_connection",
                "fieldtype": "Data",
                "label": "Consumer ID",
                "read_only": 1,
                default: result.water_id
            },
            {
                "fieldname": "zone",
                "fieldtype": "Data",
                "label": "Zone",
                "read_only": 1,
                default: result.zone
            },
            {
                "fieldname": "connection_type",
                "fieldtype": "Data",
                "label": "Connection Type",
                "read_only": 1,
                default: result.connection_type
            },
            {
                "fieldname": "monthly_fees",
                "fieldtype": "Currency",
                "label": "Monthly Fees",
                "read_only": 1,
                default: result.current_fees
            },
            {
                "fieldname": "arrear_penalty",
                "fieldtype": "Currency",
                "label": "Arrears Penalty",
                "read_only": 1,
                default: result.arrear_penalty
            },
            {
                "fieldname": "column_break_izbh",
                "fieldtype": "Column Break"
            },
            {
                "fieldname": "old_id",
                "fieldtype": "Data",
                "label": "Old ID",
                "read_only": 1,
                default: result.old_water_id
            },
            {
                "fieldname": "ward",
                "fieldtype": "Data",
                "label": "Ward",
                "read_only": 1,
                default: result.ward
            },
            {
                "fieldname": "connection_usage_type",
                "fieldtype": "Data",
                "label": "Connection Usage Type",
                "read_only": 1,
                default: result.water_usage_type
            },
            {
                "fieldname": "current_month_fees",
                "fieldtype": "Currency",
                "label": "Current Month Fees",
                "read_only": 1,
                default: result.current_fees
            },
            {
                "fieldname": "column_break_izbh",
                "fieldtype": "Column Break"
            },
            {
                "fieldname": "name",
                "fieldtype": "Data",
                "label": "Name",
                "read_only": 1,
                default: result.consumer_name
            },
            {
                "fieldname": "colony",
                "fieldtype": "Data",
                "label": "Colony",
                "read_only": 1,
                default: result.colony
            },
            {
                "fieldname": "connection_size",
                "fieldtype": "Data",
                "label": "Connection Size",
                "read_only": 1,
                default: result.connection_size
            },
            {
                "fieldname": "current_penalty",
                "fieldtype": "Currency",
                "label": "current_penalty",
                "read_only": 1,
                default: result.current_penalty
            },
            {
                "fieldname": "column_break_izbh",
                "fieldtype": "Column Break"
            },
            {
                "fieldname": "address",
                "fieldtype": "Data",
                "label": "Address",
                "read_only": 1,
                default: result.address,
            },
            {
                "fieldname": "mobile_number",
                "fieldtype": "Data",
                "label": "Mobile Number",
                "read_only": 1,
                default: result.mobile_number
            },
            {
                "fieldname": "due_date",
                "fieldtype": "Date",
                "label": "Due Date",
                "read_only": 1,
                "default": result.due_date
            },
            {
                "fieldname": "arrear_fees",
                "fieldtype": "Currency",
                "label": "Arrears Fees",
                "read_only": 1,
                default: result.arrear_fees
            }
        ]
    });

    // Set custom height and width
    dialog.$wrapper.css({
        'width': '1700px',
        'height': '900px',
        'max-height': '80%',
        'overflow-y': 'auto'
    });
    dialog.$wrapper.find('.modal-title').css({
        'border-bottom': '3px solid #707af9 ',
    });
    dialog.set_secondary_action_label = 'Close';
    dialog.set_secondary_action(function () {
        dialog.hide();
    });
    dialog.show();
}
function display_no_results_message(page) {
    const result_container = $('<div class="result-container"></div>').appendTo(
        page.body
    );
    const message = $("<div>No  Data found based on the Search.</div>")
        .css({
            "text-align": "center",
            "font-weight": "bold",
            padding: "200px",
            color: "#000000",
            "background-color": "#eef2ff",
            border: "2px solid #000000",
            "border-radius": "5px",
        })
        .appendTo(result_container);
}

//Download Print for All Connection

let get_print_for_all_connection = (page, lang,for_download) => {
    filters = gather_filters(page)
    let print_format = get_print_format_type()
    let url = frappe.urllib.get_full_url("/api/method/");
    param = { filters, print_format, lang ,for_download}

    frappe.call({
        method: "water_tax.utils.print_utils.get_all_print_zip_as_pdf",
        args: param,
        freeze: true,
        freeze_message: "Initiating Bill Prints...",
        callback: function (r) {
            frappe.msgprint(__("Bill Generation is in Queque. Please, Come back shortly"))
        },
    });
}

let get_print_format_type = () => {
    let print_format = "Water Bill Print Hindi 173";

    if ($("#section_174_check").prop('checked')) {
        print_format = "Water Bill Print Hindi 174";
    }
    return print_format
}

let get_bill_print_log = (filters) => {
    return new Promise((resolve, reject) => {
        frappe.call({
            method: "water_tax.utils.print_utils.get_bill_print_logs",
            args: {filters},
            freeze: true,
            freeze_message: "Getting Bill Print Logs...",
            callback: (r) => {
                if (r.message) {
                    resolve(r.message)
                }
            },
        });
    });
};

let show_bill_logs = (logs, page) => {
    if (logs.length > 0) {
        clear_results(page)
        const log_container = $('<div class="logs-container" id="logs"></div>').appendTo(page.body);
        const log_table = $(`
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
						<th>ULB</th>
                        <th>Ward</th>
                        <th>Zone</th>
                        <th>Year</th>
                        <th>Month</th>
                        <th>Billing Type</th>
						<th>Created on</th>
						<th>Satus</th>
                        <th>Completed Batches</th>
                        <th>File Type</th>
						<th>File (Click To Download)</th>
					</tr>
				</thead>
				<tbody></tbody>
			</table>
		`).appendTo(log_container);

        logs.forEach((log) => {
            if (log.no_of_completed_batches == log.total_no_of_batches) {
                log.status = "Completed";
            } else if (log.no_of_completed_batches > 0) {
                log.status = "In Progress";
            } else {
                log.status = "Pending";
            }

            const row = $(`
				<tr>
				<td>${log.ulb || "-"}</td>
                <td>${log.ward || "-"}</td>
                <td>${log.zone || "-"}</td>
                <td>${log.year || "-"}</td>
                <td>${log.month || "-"}</td>
                <td>${log.billing_type || "-"}</td>
				<td>${log.creation || "-"}</td>
				<td>${log.status}</td>
                <td>${log.completed}</td>
                <td>${log.file_type}</td>
                
				<td> ${["Completed", "In Progress"].includes(log.status)?
					`<button class="btn btn-primary btn-xs px-5" id="${log.name}">Download Bills</button>`:"-"
                }
				</td>
				</tr>
			`).appendTo(log_table.find("tbody"));

            $(`#${log.name}`).click(() => {
                if (log.bill_prints) {
                    // Support For old links of bill print
                    let link = document.createElement('a');
                    link.href = log.bill_prints;
                    link.download = (log.file_type === "Excel") ? "bill_print.xlsx" : "bill_print.zip";
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    return
                }
                
                let url = frappe.urllib.get_full_url("/api/method/water_tax.utils.print_utils.combine_pdf");
                frappe.dom.freeze(__("Combining Pdf, please wait..."));
                let param = {
                    log_name: log.name
                };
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
                    let file_name = `bill_print.zip`; // Adjust file name as needed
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
                })

        })
    } else {
        display_no_results_message(page);
    }
}
