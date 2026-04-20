{% include "water_tax/water_tax/page/zone_ward_wise_repor/export_button.js" %}

frappe.pages['water_day_closure'].on_page_show = function(wrapper) {
    $(wrapper).empty();
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Day Closure',
		single_column: true
	});
	$(`<h4 class="form-section-heading"><b>Search Criteria</b></h4>`).appendTo(page.body);
	$(page.body).css({
        "background-color": "white",
        "padding": "20px",
        "border-radius": "10px"
    });

	const filters = [
        {
            fieldname: "ulb",
            label: "ULB",
            fieldtype: "Link",
            options: "ULB",
            reqd: true,
        },
        {
            fieldname: "date",
            label: "Date",
            fieldtype: "Date",
            reqd: true,
        },
		{
            fieldname: "credit_type",
            label: "Mode Of Payment",
            fieldtype: "Select",
            options: "\nCash Payment\nCheque Payment",
            reqd: false,
        },
        {
            fieldname: "user_id",
            label: "User ID",
            fieldtype: "Link",
            options: "User",
            reqd: false,
        }
        
    ];

	const filter_group = $('<div class="row" style="margin-bottom: 20px;"></div>').appendTo(page.body);
	filters.forEach((filter) => {
        const field_wrapper = $('<div class="col-md-3" style="padding-right: 15px;"></div>').appendTo(filter_group);
        const field = frappe.ui.form.make_control({
            df: {
                ...filter,
                get_query: (filter.fieldname === "user_id" && frappe.session.user !="Administrator") ? function() {
                    return {
                        query: "water_tax.utils.report_function.get_all_clerk_ulb_wise",
                    };
                } : null
            },
            parent: field_wrapper,
            render_input: true,
        });
        field.refresh();
        page[filter.fieldname] = field;
    });
	const button_wrapper = $('<div class="col-md-3" style="text-align: left; margin-top: 20px;"></div>').appendTo(filter_group);
    $('<button class="btn btn-primary">Get Transaction</button>')
	.appendTo(button_wrapper)
	.on('click', function () {
		const date = page.date.get_value();
		const user_id = page.user_id.get_value();
        const ulb = page.ulb.get_value();
		const credit_type = page.credit_type.get_value();
		if (!date) {
			frappe.msgprint(__('Please fill all the required fields'));
			return;
		}
		frappe.call({
			method: 'water_tax.water_tax.page.water_day_closure.water_day_closure.get_report_data',
            freeze: true,
            freeze_message: __("Searching Data..."),
			args: {
				date: date,
				user:user_id,
                ulb:ulb,
				credit_type:credit_type
			},
			callback: function(r) {
                if (r.message[1].data.length>0) {
					$(page.body).find('.transaction-table').remove(); 
                    const table_container = $(`<div class="transaction-table" style="margin-bottom: 50px;"></div>`).appendTo(page.body);
                    $('.transaction-table').html($(frappe.render_template('water_day_closure',{
                        total_amount_data:r.message[0],
                        table_data:r.message[1],
                        show_confirm_button: frappe.datetime.get_today() == date
                    })))
                    
                   $('.downloadExcel').on('click', function () {
						if (r.message) {
							let input = {"message":r.message[1]}

                            input.message.columns = [
                                "Transaction ID",
                                "Connection ID",
                                "Consumer Name",
                                "Mobile No.",
                                "Total Amount",
                                "Transaction Date",
                                "Trasaction Time",
                                "Day Closure Status",
                                "Closure Date",
                                "Created By"
                            ]

                            generateExcel(input);    
                        }else{
                            frappe.throw("No Record to download");
                        } 
                    });
					const actionRow = $('<div class="row" style="display: flex; align-items: center; margin-top: 20px;"></div>').appendTo(table_container);
					const buttonWrapper = $('<div class="col-md-4" style="text-align: right;"></div>').appendTo(actionRow);
					// Download PDF file
                    $('.downloadPDF').on('click', function () {
                        if (r.message[1].data.length > 0) {
                            const html_content = generatePdfHtml1(page, r.message[1]);
                            var report_title = page.credit_type.get_value() ? page.credit_type.get_value() : 'Total'
                            render_pdf(html_content, { report_name: report_title + '_Transaction_Report' });    
                        } else {
                            frappe.throw("No Record to download")
                        }
                    });

                    $('#confirm_day_closure').on('click', () => {
                        let day_closure_filters = gather_filters(page)
                        set_confirm_day_closure(day_closure_filters, r.message[1])
                    })
				}
                else{
                    $(page.body).find('.transaction-table').remove();
                    frappe.msgprint("No results found for the given filters.")
                    return false;
                }
			}
		});
	});
}
function generatePdfHtml1(page, transactions) {
    let html = `
                <style>
                    body {
                    font-family: Arial, sans-serif;
                    position: relative;
                    margin: 0;
                    padding: 0;
                }

                body::after {
                    content: '';
                    position: fixed; /* Ensures the logo stays fixed and centered */
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    background-image: url('/private/files/logo.png');
                    background-size: 500px 500px; /* Adjust logo size */
                    background-position: center center; /* Center the logo */
                    background-repeat: no-repeat;
                    opacity: 0.2; /* Set transparency */
                    z-index: 100; /* Send the logo to the back */
                }

                h1 {
                    text-align: center;
                    font-size: 24px;
                    margin-bottom: 10px;
                    color: #333;
                }

                #header {
                    margin-bottom: 20px;
                    display: flex;
                    justify-content: space-between;
                    font-size: 14px;
                    color: #555;
                }

                .table-container {
                    position: relative;
                    z-index: 1; /* Ensure the table is above the background */
                    padding: 20px;
                }

                .table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-top: 20px;
                    background-color: rgba(255, 255, 255, 0.95); /* Semi-transparent background for table */
                    box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1); /* Adds a subtle shadow for better visibility */
                    // opacity: 0.7; 
                }

                .table th, .table td {
                    border: 1px solid #ccc;
                    text-align: center;
                    padding: 10px;
                    font-size: 12px;
                }

                .table th {
                    background-color: #f2f2f2;
                    font-weight: bold;
                    color: #333;
                }

                .table tbody tr:nth-child(even) {
                    background-color: #f9f9f9;
                }

                .strong {
                    text-align: left;
                    font-weight: bold;
                    color: #333;
                }

                .separator {
                    margin: 0 20px;
                    color: #777;
                }


                </style>
                <body>
                    <h1>Water Charges Day Closure Collection Report</h1>
                    <div id="header">
                        <p><strong>Report Date:</strong> ${new Date().toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric'
                        })}</p>
                    </div>
                    
                    <table class="table">
                        <thead>
                            <tr>`;
                            
        transactions.columns.forEach(column => {
            html += `<th>${column || ''}</th>`
        })

        html += `</tr> </thead></tbody>`
        
        transactions.data.forEach(transaction => {
            
            html += `<tr>
                    <td>${transaction.reference_document || ''}</td>
                    <td>${transaction.water_id || ''}</td>
                    <td>${transaction.consumer_name || ''}</td>
                    <td>${transaction.mobile_number || ''}</td>
                    <td>${transaction.total_current_amount_arrear || 0.00}</td>
                    <td>${transaction.transaction_date || ''}</td>
                    <td>${transaction.transaction_time || ''}</td>

                    <td>${transaction.day_closure_status || ''}</td>
                    <td>${transaction.closure_date || ''}</td>
                    
                </tr>`;
    });

    html += `</tbody></table>`;
    return html;
}

function handleViewButtonClick(event) {
    event.stopPropagation();

    
    const row = event.currentTarget.closest('tr');
    const transactionDate = row.dataset.transaction_date;
    const transactionTime = row.dataset.transaction_time;
    const dayClosureStatus = row.dataset.day_closure_status;
    const closureDate = row.dataset.closure_date;
    const owner = row.dataset.owner;
    const cells = Array.from(row.querySelectorAll('td'));
    const cellData = cells.map(cell => cell.textContent.trim());
    const tdData = {
        name: cellData[0],
        waterConnection: cellData[1],
        consumerName: cellData[2],
        mobileNumber: cellData[3],
        arrearAmount: cellData[4],
        totalPayable: cellData[5],
        transaction_date: transactionDate,
        transaction_time: transactionTime,
        day_closure_status: dayClosureStatus,
        closure_date: closureDate,
        owner: owner,
    };
    let dialog = new frappe.ui.Dialog({
        title: 'Total',
        fields: [
            {
                fieldtype: 'HTML',
                fieldname: 'html_field'
            }
        ]
    });
    dialog.$wrapper.find('.modal-dialog').css({
        "max-width": "85%",
        "height": "50vh",
    });
    dialog.$wrapper.find('.modal-header').hide();
    dialog.fields_dict.html_field.$wrapper.html(frappe.render_template("table_details",{data:tdData}));
    dialog.show();
    dialog.$wrapper.on('click', '.close-btn', function() {
        dialog.hide();
    });
}

let set_confirm_day_closure = (day_closure_filters, table_data) => {
    console.log(day_closure_filters, table_data)
    frappe.call({
        method: 'water_tax.water_tax.page.water_day_closure.water_day_closure._set_day_closed',
        freeze: true,
        freeze_message: __("Closing Day..."),
        args: {
            filters: day_closure_filters,
            collections: table_data.data
        },
        callback: (r) => {

        }
    })
}

let gather_filters = (page) => {
    return {
        ulb: page["ulb"].get_value(),
        date: page["date"].get_value(),
        credit_type: page["credit_type"].get_value(),
        user_id: page["user_id"].get_value(),
    };
}