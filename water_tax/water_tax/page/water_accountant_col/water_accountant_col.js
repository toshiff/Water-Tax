frappe.pages['water_accountant_col'].on_page_show = function(wrapper) {
    $(wrapper).empty();
    var page = frappe.ui.make_app_page({
        parent: wrapper,
        title: __('Accountant Collection Report'),
        single_column: true
    });

    $(`<h4 class="form-section-heading"><b>${__('Search Criteria')}</b></h4>`).appendTo(page.body);

    $(page.body).addClass("page-layout-main-section");

    const filters = [
        {
            fieldname: "ulb",
            label: __("ULB"),
            fieldtype: "Link",
            options: "ULB",
            placeholder: "ULB(auto fill per user authorization)",
            reqd: true,
          },
        {
            fieldname: "from_date",
            label: __("From Date"),
            fieldtype: "Date",
            reqd: true,
        },
        {
            fieldname: "to_date",
            label: __("To Date"),
            fieldtype: "Date",
            reqd: true,
        },
        {
            fieldname: "user_id",
            label: "User ID",
            fieldtype: "Link",
            options: "User",
            reqd: false,
        },
        {
            fieldname: "credit_type",
            label: "Mode Of Payment",
            fieldtype: "Select",
            options: "\nCash Payment\nOnline Mobile Payment\nPOS Payment\nCheque Payment",
            reqd: false,
        },
    ];

    const filter_group = $('<div class="form-row" style="margin-bottom: 20px;"></div>').appendTo(page.body);
    filters.forEach((filter) => {
        const field_wrapper = $('<div class="form-group col-md-3"></div>').appendTo(filter_group);
        const field = frappe.ui.form.make_control({
            df: filter,
            parent: field_wrapper,
            render_input: true,
            get_query: (filter.fieldname === "user_id" && frappe.session.user !="Administrator") ? function() {
                return {
                    query: "water_tax.utils.report_function.get_all_user_ulb_wise",
                };
            } : null
        });
        field.refresh();
        page[filter.fieldname] = field;
          if(frappe.session.user!="Administrator") {
            
            frappe.call({
                method: 'frappe.client.get_value',
                args: {
                'doctype': 'User Permission',
                'filters': {'user': frappe.session.user, 'allow': "ULB"},
                'fieldname': [
                    'for_value'
                ]
                },
                callback: function(r) {
                    if (!r.exc) {
                        page["ulb"].set_value(r.message.for_value);
                    }
                }
            });
        }
    });

    const button_wrapper = $('<div style="text-align: right; width: 100%;"></div>').appendTo(filter_group);
    $('<button class="btn btn-primary search-btn btn-md px-5" id="search_btn">' + __('Search') + '</button>')
        .appendTo(button_wrapper)
        .on('click', function () {
            const from_date = page.from_date.get_value();
            const to_date = page.to_date.get_value();
            const ulb = page.ulb.get_value();

            const user = page.user_id.get_value();
            const credit_type = page.credit_type.get_value();

            if (!from_date || !to_date) {
                frappe.msgprint(__('Please fill all the required fields'));
                return;
            }
            if (from_date > to_date) {
                frappe.msgprint(__('From Date cannot be greater than To Date'));
                return;
            }

            frappe.call({
                method: 'water_tax.water_tax.page.water_coln_report.water_coln_report.get_collection_transactions',
                args: {
                    from_date: from_date,
                    to_date: to_date,
                    ulb:ulb,
                additional_filters: {user, credit_type}
                },
                freeze: true,
                freeze_message: __("Searching Result..."),
                callback: function (r) {
                    if (r.message && r.message.records && r.message.records.length > 0) {
                        filter_group.hide();
                        $(page.body).find('.form-section-heading').hide();
                        display_total_table(r.message.records);
                        populate_transaction_tables(r.message.records, r.message.arrear_totals);
                    } else {
                        frappe.msgprint(__('No transactions found for the selected criteria.'));
                    }
                }
            });
        });

    function display_total_table(data) {
        $(page.body).find('.total-amount-fields').remove();
        const totalAmounts = data.reduce((acc, transaction) => {
            const total_collection = transaction.tax_amount || 0;
            if (transaction.cash === 1) {
                acc.total_cash += total_collection;
            } else if (transaction.cheque === 1) {
                acc.total_cheque += total_collection;
            } else if (transaction.pos === 1) {
                acc.total_pos += total_collection;
            } else if (transaction.upi === 1) {
                acc.total_upi += total_collection;
            }
            return acc;
        }, { total_cash: 0, total_cheque: 0, total_pos: 0, total_upi: 0 });

        let totalFields = $(`
            <div class="total-amount-fields" style="margin-bottom: 30px;">
                <h4 style="color:#164897; margin-bottom: 20px;" class="form-section-heading"><u>${__('Total Collection')}</u></h4>
                <div class="row">  <!-- Added row div -->
                </div> <!-- End of row div -->
            </div> <!-- End of total-amount-fields div -->
        `)

        let row_div = totalFields.find(".row")
        
        if (["Cash Payment", ""].includes(page.credit_type.get_value())){
            row_div.append(`
                <div class="form-group col-md-3">
                    <label>${__('Cash Total')}</label>
                    <input type="text" class="form-control" readonly value="${totalAmounts.total_cash.toFixed(2) || 0}">
                </div>
            `)
        }
        
        if (["Online Mobile Payment", ""].includes(page.credit_type.get_value())){
            row_div.append(`
                <div class="form-group col-md-3">
                    <label>${__('Cheque Total')}</label>
                    <input type="text" class="form-control" readonly value="${totalAmounts.total_cheque.toFixed(2) || 0}">
                </div>
            `) 
        }
        
        if (["POS Payment", ""].includes(page.credit_type.get_value())){
            row_div.append(`
                <div class="form-group col-md-3">
                    <label>${__('POS Collection')}</label>
                    <input type="text" class="form-control" readonly value="${totalAmounts.total_pos.toFixed(2) || 0}">
                </div>
            `)
        }
        
        if (["Cheque Payment", ""].includes(page.credit_type.get_value())){
            row_div.append(`
                <div class="form-group col-md-3">
                    <label>${__('UPI Collection')}</label>
                    <input type="text" class="form-control" readonly value="${totalAmounts.total_upi.toFixed(2) || 0}">
                </div>
            `) 
        }
        
        // Now prepend the fields to the page body
        totalFields.prependTo(page.body);
        
    }
  

    function populate_transaction_tables(data, all_arrear_totals) {
        $(page.body).find('.transaction-table').remove();
    
        let total_transaction_sum = { Cash: 0, Cheque: 0, POS: 0, UPI: 0 };
        let total_disc_sum = { Cash: 0, Cheque: 0, POS: 0, UPI: 0 };
        let total_rec_sum = { Cash: 0, Cheque: 0, POS: 0, UPI: 0 };
        let total_newc_sum = { Cash: 0, Cheque: 0, POS: 0, UPI: 0 };
        let total_current_sum = { Cash: 0, Cheque: 0, POS: 0, UPI: 0 };
        let total_arrear_sum = { Cash: 0, Cheque: 0, POS: 0, UPI: 0 };
        let total_advance_sum = { Cash: 0, Cheque: 0, POS: 0, UPI: 0 };
        let total_penalty_sum = { Cash: 0, Cheque: 0, POS: 0, UPI: 0 };
        let total_arrear_penalty_sum = { Cash: 0, Cheque: 0, POS: 0, UPI: 0 };
        let total_rebate_sum = { Cash: 0, Cheque: 0, POS: 0, UPI: 0 };
        let total_lokadalat_sum = { Cash: 0, Cheque: 0, POS: 0, UPI: 0 };
        let total_current_year_tax = {Cash: 0,Cheque: 0, POS: 0, UPI: 0};
    
        function create_table(type, transactions) {
            const table_container = $(`<div class="transaction-table" style="margin-bottom: 50px;"></div>`).appendTo(page.body);
            const header_wrapper = $('<div class="transaction-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;"></div>').appendTo(table_container);
    
            $(`<h4 style="color:#164897; margin-bottom: 20px;" class="form-section-heading">
                <u>${__(type)} ${__('Transactions')}</u>
            </h4>`).appendTo(header_wrapper);
    
            const download_buttons_wrapper = $('<div></div>').appendTo(header_wrapper);
            const download_excel_button = $(`<button class="btn btn-sm btn-primary" style="margin-right: 10px;">
                <i class="fa fa-file-excel-o" aria-hidden="true"></i> ${__('Excel')}
            </button>`).appendTo(download_buttons_wrapper);
    
            const download_pdf_button = $(`<button class="btn btn-sm btn-primary">
                <i class="fa fa-file-pdf-o" aria-hidden="true"></i> ${__('PDF')}
            </button>`).appendTo(download_buttons_wrapper);
    
            const table_div = $('<div class="datatable-container"></div>').appendTo(table_container);
    
            const columns = [
                { id: 'name', name: __('Transaction ID'), editable: false, width: 180 },
                { id: 'water_connection', name: __('Connection/Application ID'), editable: false, width: 200 },
                { id: 'creation', name: __('Collection Date'), format: val => frappe.format(val, { fieldtype: 'Date' }) || '', editable: false, width: 180 },
                { id: 'consumer_name', name: __('Consumer Name'), editable: false, width: 180 },
                { id: 'mobile_number', name: __('Mobile Number'), editable: false, width: 180 },
                { id: 'tax_amount', name: __('Amount'), format: val => frappe.format(val, { fieldtype: 'Currency' }) || '', editable: false, width: 180 },
                { id: 'ward', name: __('Ward'), editable: false, width: 180 },
                { id: 'zone', name: __('Zone'), editable: false, width: 180 },
                { id: 'address', name: __('Address'), editable: false, width: 180 },
            ];
    
            if (transactions.some(transaction => transaction.cheque === 1)) {
                columns.push(
                    { id: 'cheque_number', name: __('Cheque Number'), editable: false, width: 180 },
                    { id: 'account_holder_name', name: __('Account Holder Name'), editable: false, width: 180 },
                    { id: 'bank_name', name: __('Bank Name'), editable: false, width: 180 },
                    { 
                        id: 'cheque_issue_date', 
                        name: __('Cheque Issue Date'), 
                        editable: false, 
                        width: 180, 
                        format: val => frappe.format(val, { fieldtype: 'Date' }) || __('N/A') 
                    },
                    { id: 'cheque_status', name: __('Cheque Status'), editable: false, width: 180 },
                );
            }
    
            const filtered_transactions = type.toLowerCase() === 'cheque'
                ? transactions.filter(transaction => transaction.cheque === 1)
                : transactions;
    
            const data_table = new frappe.DataTable(table_div[0], {
                columns: columns,
                data: transactions,
                layout: 'fixed',
                height: 400
            });  
    
            total_transaction_sum[type] += transactions.reduce((acc, t) => acc + (t.tax_amount || 0), 0);
            total_disc_sum[type] += transactions.reduce((acc, t) => acc + (t.disc_amt || 0), 0);
            total_rec_sum[type] += transactions.reduce((acc, t) => acc + (t.rec_amt || 0), 0);
            total_current_sum[type] += transactions.reduce((acc, t) => acc + (t.fees_amount || 0), 0);
            total_arrear_sum[type] += transactions.reduce((acc, t) => acc + (t.fees_amount_arrear || 0), 0);
            total_newc_sum[type] += transactions.reduce((acc, t) => acc + (t.newc_amt || 0), 0);
            total_advance_sum[type] += transactions.reduce((acc, t) => acc + (t.advance || 0), 0);
            total_penalty_sum[type] += transactions.reduce((acc, t) => acc + (t.penalty || 0), 0);
            total_arrear_penalty_sum[type] += transactions.reduce((acc, t) => acc + (t.penalty_arrear || 0), 0);
            total_lokadalat_sum[type] += transactions.reduce((acc, t) => acc + (t.discount_amount || 0), 0);
            total_rebate_sum[type] += transactions.reduce((acc, t) => acc + (t.rebate_amount || 0), 0);
            const total_current_year_tax_sum = transactions.reduce((acc, t) => {
                if ((t.rebate_amount || 0) > 1) {
                    return acc + (t.current_year_amount || 0);
                }
                return acc;
            }, 0);
            total_current_year_tax[type] += total_current_year_tax_sum;
    
            download_excel_button.on('click', function () {
                download_excel(transactions, type);
            });
    
            download_pdf_button.on('click', function () {
                const ulb = page.ulb.get_value();
                const from_date = page.from_date.get_value();
                const to_date = page.to_date.get_value();
                const user_id = frappe.session.user;
    
                const non_zero_transactions = transactions.filter(t =>
                    (t.net_total > 0) || (t.tax_amount > 0)
                );
    
                if (non_zero_transactions.length === 0) {
                    alert("No transactions to display in the PDF report.");
                    return;
                }
    
                generate_report(
                    ulb,
                    user_id,
                    from_date,
                    to_date,
                    non_zero_transactions,
                    type,
                    total_transaction_sum[type],
                    total_disc_sum[type],
                    total_current_sum[type],
                    total_arrear_sum[type],
                    total_rec_sum[type],
                    total_newc_sum[type],
                    total_advance_sum[type],
                    total_penalty_sum[type],
                    total_arrear_penalty_sum[type],
                    total_lokadalat_sum[type],
                    total_rebate_sum[type],
                    total_current_year_tax[type]
                );
            });
        }
    
        const cash_transactions = data.filter(transaction => transaction.cash === 1);
        const cheque_transactions = data.filter(transaction => transaction.cheque === 1);
        const pos_transactions = data.filter(transaction => transaction.pos === 1);
        const upi_transactions = data.filter(transaction => transaction.upi === 1);
    
        if (cash_transactions.length > 0) create_table('Cash', cash_transactions);
        if (cheque_transactions.length > 0) create_table('Cheque', cheque_transactions);
        if (pos_transactions.length > 0) create_table('POS', pos_transactions);
        if (upi_transactions.length > 0) create_table('UPI', upi_transactions);
    }
    
    
    function download_excel(results, type) {
        const typeMapping = {
            'Cash': 'CS',
            'Cheque': 'CQ',
            'POS': 'PS',
            'UPI': 'ON'
        };
        const collectionTypeCode = typeMapping[type];
        let workbook = `<?xml version="1.0" encoding="UTF-8"?>
        <Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
                  xmlns:o="urn:schemas-microsoft-com:office:office"
                  xmlns:x="urn:schemas-microsoft-com:office:excel"
                  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
          <Worksheet ss:Name="Transactions">
            <Table>
              <Row>
                <Cell><Data ss:Type="String">Transaction ID</Data></Cell>
                <Cell><Data ss:Type="String">Connection/Application ID</Data></Cell>
                <Cell><Data ss:Type="String">Connection Date</Data></Cell>
                <Cell><Data ss:Type="String">Consumer Name</Data></Cell>
                <Cell><Data ss:Type="String">Mobile Number</Data></Cell>
                <Cell><Data ss:Type="String">Amount</Data></Cell>
                <Cell><Data ss:Type="String">Ward</Data></Cell>
                <Cell><Data ss:Type="String">Zone</Data></Cell>
                <Cell><Data ss:Type="String">Address</Data></Cell>`

        if (typeMapping[type] === 'CQ') {
            workbook += `
                <Cell><Data ss:Type="String">Cheque  Number</Data></Cell>
                <Cell><Data ss:Type="String">Account Holder Name</Data></Cell>
                <Cell><Data ss:Type="String">Bank Name</Data></Cell>
                <Cell><Data ss:Type="String">Cheque Issue Date</Data></Cell>
                <Cell><Data ss:Type="String">Cheque Status</Data></Cell>`;
        }
    
        workbook += `
                <Cell><Data ss:Type="String">Remarks</Data></Cell>
              </Row>`;
    
        results.forEach(transaction => {
                
                workbook += `
                <Row>
                  <Cell><Data ss:Type="String">${transaction.name || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.water_connection || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.creation || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.consumer_name || ''}</Data></Cell>
                  <Cell><Data ss:Type="Number">${transaction.mobile_number || ''}</Data></Cell>
                  <Cell><Data ss:Type="Number">${transaction.tax_amount || 0}</Data></Cell>
                  <Cell><Data ss:Type="Number">${transaction.ward || ''}</Data></Cell>
                  <Cell><Data ss:Type="Number">${transaction.zone || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.address || ''}</Data></Cell>`
                if (typeMapping[type] === 'CQ') {
                  
                    workbook += `
                    <Cell><Data ss:Type="String">${transaction.cheque_number || ''}</Data></Cell>
                    <Cell><Data ss:Type="String">${transaction.account_holder_name || ''}</Data></Cell>
                    <Cell><Data ss:Type="String">${transaction.bank_name || ''}</Data></Cell>
                    <Cell><Data ss:Type="String">${frappe.format(transaction.cheque_issue_date, { fieldtype: 'Date' }) || ''}</Data></Cell>
                    <Cell><Data ss:Type="String">${transaction.cheque_status || ''}</Data></Cell>`;
                }
    
                workbook += `
                  <Cell><Data ss:Type="String">${transaction.remarks || ''}</Data></Cell>
                </Row>`;
        });
    
        workbook += `
            </Table>
          </Worksheet>
        </Workbook>`;
    
        const blob = new Blob([workbook], { type: 'application/vnd.ms-excel' });

        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = type + '_Collection_Report.xls';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    function generate_report(ulb, user_id, from_date, to_date, non_zero_transactions, type, total_transaction_sum, disc_transaction_sum, total_current_sum, total_arrear_sum, total_rec_sum, total_newc_sum, total_advance_sum, total_penalty_sum, total_arrear_penalty_sum, total_lokadalat_sum, total_rebate_sum,total_current_year_tax_sum) {
        const url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.page.water_coln_report.water_coln_report.download_pdf_files");
    
        fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Frappe-CSRF-Token': frappe.csrf_token
            },
            body: JSON.stringify({
                ulb: ulb,
                user_id: user_id,
                from_date: from_date,
                to_date: to_date,
                transactions: non_zero_transactions,
                type: type,
                total_sum: total_transaction_sum,
                disTransactionSum: disc_transaction_sum,
                totalcurrentSum: total_current_sum,
                totalarrearSum: total_arrear_sum,
                totalRecSum: total_rec_sum,
                totalNewcSum: total_newc_sum,
                totalAdvanceSum: total_advance_sum,
                totalPenaltySum: total_penalty_sum,
                totalArrearPenaltySum: total_arrear_penalty_sum,
                totaLokadalatSum: total_lokadalat_sum,
                totalRebateSum: total_rebate_sum,
                total_current_year_tax_sum:total_current_year_tax_sum
            })
        })
        .then(response => response.blob())
        .then(blob => {
            const file_name = `Acc_Collection_Report.pdf`;
            const link = document.createElement('a');
            link.href = window.URL.createObjectURL(blob);
            link.download = file_name;
            link.click();
        })
        .catch(error => {
            console.error("Error generating PDF:", error);
        });
    }
    
    
}