frappe.pages['track-log-mis'].on_page_show = function(wrapper) {
    $(wrapper).empty();
    var page = frappe.ui.make_app_page({
        parent: wrapper,
        title: 'Track Log Mis',
        single_column: true
    });
    $(page.body).addClass("page-layout-main-section");
    
    create_page_filters(page);
    create_action_buttons(page);
}

// Function to create/manage the filters

const create_page_filters = (page) => {
    const filters = get_page_filters(page);
    
    page.filter_group = $('<div id="filters" class="row"></div>').appendTo(page.body);
    filters.forEach((filter) => {
        const field_wrapper = $('<div class="col-md-3"></div>').appendTo(page.filter_group);
        const field = frappe.ui.form.make_control({
            df: filter,
            parent: field_wrapper,
            render_input: true,
        });
        field.refresh();
        page[filter.fieldname] = field;
    });
}

const get_page_filters = (page) => {
    return  filters = [
        {
            fieldname: "from_date",
            label: "From Date",
            fieldtype: "Date",
            reqd: true,
        },
        {
            fieldname: "to_date",
            label: "To Date",
            fieldtype: "Date",
            reqd: true,
        },
        {
            fieldname: "water_id",
            label: "Water Connection ID",
            fieldtype: "Data",
            reqd: true,
        },
        {
            fieldname: "owner",
            label: "User ID",
            fieldtype: "Link",
            options: "User",
        },
    ];
}

const gather_filters = (page) => {
    let filters = {};
    const filter_dict = get_page_filters(page);

    filter_dict.forEach(filter => {
        if (page[filter.fieldname] && page[filter.fieldname].get_value()) {
            filters[filter.fieldname] = page[filter.fieldname].get_value();
        }
    });

    return filters;
}

const hide_filters = (page) => {
    if (page.filter_group) {
        page.filter_group.hide();
    }
}
const show_filters = (page) => {
    if (page.filter_group) {
        page.filter_group.show();
    }
}
// Action buttons for the page and listners

const create_action_buttons = (page) => {
    page.button_group = $(`
        <div class="form-group row">
            <div class="col-sm-12 text-right">
                <button id="search-btn" class="btn btn-primary btn-md px-5">Search</button>
                <button id="back-to-filter-button" class="btn btn-secondary btn-md px-5">Back To Filters</button>
            </div>
        </div>
    `).appendTo(page.body);
    
    $("#search-btn").on("click", function () {
        get_track_logs(page);
    });

    hide_action_button(page, "#back-to-filter-button");

    $("#back-to-filter-button").on("click", function () {
        if (page.track_logs && page.track_logs.length > 0) {
            display_logs(page, true);
            show_action_button(page, "#search-btn");
            show_filters(page);
            hide_action_button(page, "#back-to-filter-button");
        }
    });
}

hide_action_button = (page, element_id) => {
    if (page.button_group) {
        page.button_group.find(element_id).hide();
    }
}
show_action_button = (page, element_id) => {
    if (page.button_group) {
        page.button_group.find(element_id).show();
    }
}

// search Logs and display results

let get_track_logs = (page) => {
    filters = gather_filters(page);
    frappe.call({
        method: "water_tax.water_tax.page.track_log_mis.track_log_mis.get_track_log_mis",
        args: filters,
        freeze: true,
        freeze_message: __("Loading..."),
        callback: function (r) {
            if (r.message) {
                page.track_logs = r.message;
                display_logs(page, true);
            } else {
                // display_no_results_message(page);
            }
        },
    });
}


let display_logs = (page, show_track_logs) => {
    if (page.result_container) {
        page.result_container.remove();
    }
    page.result_container = $('<div class="result-container"></div>').appendTo(page.body);

    if (show_track_logs) {
        logs = page.track_logs;
        column_names = get_columns_name_for_log_records();
    } else {  
        logs = page.change_logs
        column_names = get_columns_name_for_change_log_records(); 
    }

    if (logs.length === 0) {
        display_empty_state(page);
        return;
    }

    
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
                    ${column_names.map(col => `<th>${col.label}</th>`).join('')}
                </tr>
            </thead>
            <tbody></tbody>
        </table>
    `).appendTo(page.result_container);

    
    logs.forEach(row => {
        const table_row = $(`
            <tr>${column_names.map(col => `<td>${row[col.key] || ''}</td>`).join('')}</tr>
        `).appendTo(table.find('tbody'));

        if(show_track_logs) {
            table_row.on('click', function () {
                get_changes(row.name, page);
            });
        }
    })


}

let get_changes = (log_id, page) => {
    frappe.call({
        method: "water_tax.water_tax.page.track_log_mis.track_log_mis.get_changes",
        args: { log_id: log_id },
        freeze: true,
        freeze_message: __("Loading..."),
        callback: function (r) {
            if (r.message) {
                page.change_logs = r.message;
                hide_filters(page);
                hide_action_button(page, "#search-btn");
                show_action_button(page, "#back-to-filter-button");
                display_logs(page, false);
            } else {
                // display_no_results_message(page);
            }
        },
    });
}

let get_columns_name_for_log_records = () => {
    return [
        {label: "Log Number", key: "name"},
        {label: "Water Connection ID", key: "water_id" },
        {label: "User ID", key: "owner" },
        {label: "Change Date", key: "date" },
        {label: "Time", key: "creation"},
    ];
}

let get_columns_name_for_change_log_records = () => {
    return [
        { label: "Log Number", key: "parent" },
        { label: "Field Name", key: "field_name" },
        { label: "Old Value", key: "old_value" },
        { label: "New Value", key: "new_value" },
    ];
}



let display_log_records = (track_logs, result_container, page) => { }

