frappe.pages['water_coln_report'].on_page_show = function(wrapper) {
    $(wrapper).empty();
    var page = frappe.ui.make_app_page({
        parent: wrapper,
        title: __('My Collection Report'),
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
            fieldname: "billing_type",
            label: "Billing Type",
            fieldtype: "Select",
            options: ['','Flat', 'Metered'],
            placeholder: "Select",
        },
    ];

    const filter_group = $('<div class="form-row" style="margin-bottom: 20px;"></div>').appendTo(page.body);
    filters.forEach((filter) => {
        const field_wrapper = $('<div class="form-group col-md-4"></div>').appendTo(filter_group);
        const field = frappe.ui.form.make_control({
            df: filter,
            parent: field_wrapper,
            render_input: true,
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
                    billing_type: page.billing_type.get_value()
                },
                freeze: true,
                freeze_message: __("Searching Result..."),
                callback: function (r) {
                    if (r.message && r.message.records && r.message.records.length > 0) {
                        filter_group.hide();
                        $(page.body).find('.form-section-heading').hide();
                        display_total_table(r.message.records);
                        populate_transaction_tables(r.message.records, r.message.discon_total_amt);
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
            } else if (transaction.other == 1){
                acc.total_other += total_collection;
            }
            return acc;
        }, { total_cash: 0, total_cheque: 0, total_pos: 0, total_upi: 0 , total_other: 0});

        const totalFields = $(`
            <div class="total-amount-fields" style="margin-bottom: 30px;">
                <h4 style="color:#164897; margin-bottom: 20px;" class="form-section-heading"><u>${__('Total Collection')}</u></h4>
                <div class="row">
                    <div class="col-md-2 mb-2">
                        <div class="d-flex justify-content-between align-items-center p-2 border rounded bg-light">
                            <span class="font-weight-bold">${__('Cash Collection')}</span>
                            <span class="text-success">${totalAmounts.total_cash.toFixed(2) || 0}</span>
                        </div>
                    </div>
                    <div class="col-md-2 mb-2">
                        <div class="d-flex justify-content-between align-items-center p-2 border rounded bg-light">
                            <span class="font-weight-bold">${__('Cheque Collection')}</span>
                            <span class="text-success">${totalAmounts.total_cheque.toFixed(2) || 0}</span>
                        </div>
                    </div>
                    <div class="col-md-2 mb-2">
                        <div class="d-flex justify-content-between align-items-center p-2 border rounded bg-light">
                            <span class="font-weight-bold">${__('POS Collection')}</span>
                            <span class="text-success">${totalAmounts.total_pos.toFixed(2) || 0}</span>
                        </div>
                    </div>
                    <div class="col-md-3 mb-2">
                        <div class="d-flex justify-content-between align-items-center p-2 border rounded bg-light">
                            <span class="font-weight-bold">${__('UPI Collection')}</span>
                            <span class="text-success">${totalAmounts.total_upi.toFixed(2) || 0}</span>
                        </div>
                    </div>
                    <div class="col-md-3 mb-2">
                        <div class="d-flex justify-content-between align-items-center p-2 border rounded bg-light">
                            <span class="font-weight-bold">${__('Other Collection')}</span>
                            <span class="text-success">${totalAmounts.total_other.toFixed(2) || 0}</span>
                        </div>
                    </div>
                </div>
            </div>
        `).prependTo(page.body);
    }
  

    function populate_transaction_tables(data,discon_total_amt ) {
        $(page.body).find('.transaction-table').remove();
    
        let totalTransactionSum = {Cash: 0,Cheque: 0,POS: 0,UPI: 0, Other: 0};
        let totalDiscSum = {Cash: 0,Cheque: 0, POS: 0, UPI: 0, Other: 0};
        let totalRecSum = {Cash: 0,Cheque: 0, POS: 0, UPI: 0, Other: 0};
        let totalNewcSum = {Cash: 0,Cheque: 0, POS: 0, UPI: 0, Other: 0};
        let totalcurrentSum = {Cash: 0,Cheque: 0, POS: 0, UPI: 0, Other: 0};
        let totalarrearSum = {Cash: 0,Cheque: 0, POS: 0, UPI: 0, Other: 0};
        let totalAdvanceSum = {Cash: 0,Cheque: 0, POS: 0, UPI: 0, Other: 0}; 
        let totalPenaltySum = {Cash: 0,Cheque: 0, POS: 0, UPI: 0, Other: 0};  
        let totalArrearPenaltySum = {Cash: 0,Cheque: 0, POS: 0, UPI: 0, Other: 0};  
        let totalRebateSum = {Cash: 0,Cheque: 0, POS: 0, UPI: 0, Other: 0};  
        let totaLokadalatSum = {Cash: 0,Cheque: 0, POS: 0, UPI: 0, Other: 0}; 
        let total_current_year_tax = {Cash: 0,Cheque: 0, POS: 0, UPI: 0, Other: 0};  
    
        function createTable(type, transactions) {
            const table_container = $(`<div class="transaction-table" style="margin-bottom: 50px;"></div>`).appendTo(page.body);
            const headerWrapper = $('<div class="transaction-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;"></div>').appendTo(table_container);
    
            $(`<h4 style="color:#164897; margin-bottom: 20px;" class="form-section-heading">
                <u>${__(type)} ${__('Transactions')}</u>
            </h4>`).appendTo(headerWrapper);
    
            const downloadButtonsWrapper = $('<div></div>').appendTo(headerWrapper);
            const downloadExcelButton = $(`<button class="btn btn-sm btn-primary" style="margin-right: 10px;">
                <i class="fa fa-file-excel-o" aria-hidden="true"></i> ${__('Excel')}
            </button>`).appendTo(downloadButtonsWrapper);
    
            const downloadPdfButton = $(`<button class="btn btn-sm btn-primary">
                <i class="fa fa-file-pdf-o" aria-hidden="true"></i> ${__('PDF')}
            </button>`).appendTo(downloadButtonsWrapper);
        
            const tableDiv = $('<div class="datatable-container"></div>').appendTo(table_container);
        
            const columns = [
                { id: 'name', name: __('Transaction ID'), editable: false, width: 180 },
                { id: 'water_connection', name: __('Connection/Application ID'), editable: false, width: 200 },
                { id: 'old_water_id', name: __('Old Water ID'), editable: false, width: 200 },
                { id: 'billing_type', name: __('Billing Type'), editable: false, width: 150 },
                { id: 'connection_size', name: __('Connection Size'), editable: false, width: 150 },
                { id: 'creation', name: __('Collection Date'), format: val => frappe.format(val, { fieldtype: 'Date' }) || '', editable: false, width: 180 },
                { id: 'consumer_name', name: __('Consumer Name'), editable: false, width: 180 },
                { id: 'mobile_number', name: __('Mobile Number'), editable: false, width: 180 },
                { id: 'tax_amount', name: __('Amount'), format: val => frappe.format(val, { fieldtype: 'Currency' }) || '', editable: false, width: 180 },
                { id: 'ward', name: __('Ward'), editable: false, width: 180 },
                { id: 'zone', name: __('Zone'), editable: false, width: 180 },
                { id: 'address', name: __('Address'), editable: false, width: 180 },
            ]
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
            else if(transactions.some(transaction => transaction.other === 1)) {
                columns.push({ id: 'other_payment_type', name: __('Payment Type'), editable: false, width: 180 })
                columns.push({ id: 'transaction_id', name: __('Transaction ID'), editable: false, width: 180 })
                columns.push({ id: 'bank_name', name: __('Bank Name'), editable: false, width: 180 })
                columns.push({ id: 'account_holder_name', name: __('Account Holder Name'), editable: false, width: 180 })
            }

            const filteredTransactions = type.toLowerCase() === 'cheque'
                ? transactions.filter(transaction => transaction.cheque === 1)
                : transactions;
            const dataTable = new frappe.DataTable(tableDiv[0], {
                columns: columns,
                data: transactions,
                layout: 'fixed',
                height: 400
            });  
            const currentTransactionSum = transactions.reduce((acc, transaction) => acc + (transaction.tax_amount || 0), 0);
            totalTransactionSum[type] += currentTransactionSum;
            const disTransactionSum = transactions.reduce((acc, transaction) => acc + (transaction.disc_amt || 0), 0);
            totalDiscSum[type] += disTransactionSum;
            const recTransactionSum = transactions.reduce((acc, transaction) => acc + (transaction.rec_amt || 0), 0);
            totalRecSum[type] += recTransactionSum;
            const curreTransactionSum = transactions.reduce((acc, transaction) => acc + (transaction.fees_amount || 0), 0);
            totalcurrentSum[type] += curreTransactionSum;
            const arrearTransactionSum = transactions.reduce((acc, transaction) => acc + (transaction.fees_amount_arrear || 0), 0);
            totalarrearSum[type] += arrearTransactionSum;
            const newconnTransactionSum = transactions.reduce((acc, transaction) => acc + (transaction.newc_amt || 0), 0);
            totalNewcSum[type] += newconnTransactionSum;
            const advanceTransactionSum = transactions.reduce((acc, transaction) => acc + (transaction.advance || 0), 0);
            totalAdvanceSum[type] += advanceTransactionSum;
            const penaltyTransactionSum = transactions.reduce((acc, transaction) => acc + (transaction.penalty || 0), 0);
            totalPenaltySum[type] += penaltyTransactionSum;
            const arrearpenaltyTransactionSum = transactions.reduce((acc, transaction) => acc + (transaction.penalty_arrear || 0), 0);
            totalArrearPenaltySum[type] += arrearpenaltyTransactionSum;
            const lokadalatTransactionSum = transactions.reduce((acc, transaction) => acc + (transaction.discount_amount || 0), 0);
            totaLokadalatSum[type] += lokadalatTransactionSum;
            const rebateTransactionSum = transactions.reduce((acc, transaction) => acc + (transaction.rebate_amount || 0), 0);
            totalRebateSum[type] += rebateTransactionSum;
            const total_current_year_tax_sum = transactions.reduce((acc, transaction) => {
                if ((transaction.rebate_amount || 0) > 1) {
                    return acc + (transaction.current_year_amount || 0);
                }
                return acc;
            }, 0);
            total_current_year_tax[type] += total_current_year_tax_sum;

            totalArrearPenaltySum
            downloadExcelButton.on('click', function () {
                download_excel(transactions, type);
            });
        
            downloadPdfButton.on('click', function () {
                const ulb = page.ulb.get_value();
                const from_date = page.from_date.get_value();
                const to_date = page.to_date.get_value();
                const user_id = frappe.session.user;            
                const nonZeroTransactions = transactions.filter(transaction => 
                    (transaction.net_total > 0) || (transaction.tax_amount > 0)
                );
    
                if (nonZeroTransactions.length === 0) {
                    alert("No transactions to display in the PDF report.");
                    return;
                }
                generateReport(ulb ,user_id, from_date, to_date, nonZeroTransactions, type, totalTransactionSum[type],totalDiscSum[type],totalcurrentSum[type],totalarrearSum[type],totalRecSum[type],totalNewcSum[type],totalAdvanceSum[type],totalPenaltySum[type],totalArrearPenaltySum[type],totaLokadalatSum[type],totalRebateSum[type]
                    ,total_current_year_tax[type]
                );
            });
        }
          
        const cash_transactions = data.filter(transaction => transaction.cash === 1);
        const cheque_transactions = data.filter(transaction => transaction.cheque === 1);
        const pos_transactions = data.filter(transaction => transaction.pos === 1);
        const upi_transactions = data.filter(transaction => transaction.upi === 1);
        const other_transaction = data.filter(transaction => transaction.other === 1);
    
        if (cash_transactions.length > 0) createTable('Cash', cash_transactions,);
        if (cheque_transactions.length > 0) createTable('Cheque', cheque_transactions);
        if (pos_transactions.length > 0) createTable('POS', pos_transactions);
        if (upi_transactions.length > 0) createTable('UPI', upi_transactions);
        if (other_transaction.length > 0) createTable("Other", other_transaction);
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
                <Cell><Data ss:Type="String">Old Water ID</Data></Cell>
                <Cell><Data ss:Type="String">Billing Type </Data></Cell>
                <Cell><Data ss:Type="String">Connection Size</Data></Cell>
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
                  <Cell><Data ss:Type="String">${transaction.old_water_id || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.billing_type || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.connection_size || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.creation || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.consumer_name || ''}</Data></Cell>
                  <Cell><Data ss:Type="Number">${transaction.mobile_number || ''}</Data></Cell>
                  <Cell><Data ss:Type="Number">${transaction.tax_amount || 0}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.ward || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.zone || ''}</Data></Cell>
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

    function generateReport(ulb,user_id,from_date,to_date,nonZeroTransactions,type,totalTransactionSum,disTransactionSum,totalcurrentSum, totalarrearSum,totalRecSum,totalNewcSum,totalAdvanceSum,totalPenaltySum,totalArrearPenaltySum,totaLokadalatSum,totalRebateSum
        ,total_current_year_tax_sum
    ) {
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
                transactions: nonZeroTransactions,
                type:type,
                total_sum:totalTransactionSum,
                disTransactionSum:disTransactionSum,
                totalcurrentSum:totalcurrentSum,
                totalarrearSum:totalarrearSum,
                totalRecSum:totalRecSum,
                totalNewcSum:totalNewcSum,
                totalAdvanceSum:totalAdvanceSum,
                totalPenaltySum:totalPenaltySum,
                totalArrearPenaltySum:totalArrearPenaltySum,
                totaLokadalatSum:totaLokadalatSum,
                totalRebateSum:totalRebateSum,
                total_current_year_tax_sum:total_current_year_tax_sum
            })
        })
        .then(response => response.blob())
        .then(blob => {
            const file_name = `Collection_Report.pdf`;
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