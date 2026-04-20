

frappe.pages['wt_arrear_correction'].on_page_show = function(wrapper) {
    $(wrapper).empty();
    var page = frappe.ui.make_app_page({
        parent: wrapper,
        title: __('Arrear Correction Report'),
        single_column: true
    });

    $(`<h4 class="form-section-heading"><b>${__('Search Criteria')}</b></h4>`).appendTo(page.body);

    $(page.body).addClass("page-layout-main-section");

    const filters = [

        {
			fieldname: "demand_modification",
			label: "Demand Modification",
			fieldtype: "Check",
			placeholder: "Check",
			id: "demand" 
		  },
		  {
			  fieldname: "credit_modification",
			  label: "Credit Modification",
			  fieldtype: "Check",
			  placeholder: "Check",
			  id: "credit" 
		  },
		  {
			fieldname: "modification",
			label: "Demand Modification",
			fieldtype: "Check",
			placeholder: "Check",
			hidden:1,
			id: "modicication" 
		  },
		  {
			fieldname: "credit",
			label: "Demand Modification",
			fieldtype: "Check",
			placeholder: "Check",
			hidden:1,
			id: "modifications" 
		  },
		 
        {
            fieldname: "ulb",
            label: __("ULB"),
            fieldtype: "Link",
            options: "ULB",
            placeholder: "ULB(auto fill per user authorization)",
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
		{ fieldname: "ward", 
            label: "Ward", 
            fieldtype: "Link", 
            options: "Ward", 
            placeholder: "Select" , 
            get_query: function() {
                return {
                    query: "property_tax.controllers.queries.get_ward_filter",
                    filters: {
                        ulb_city_code: page.ulb.get_value()
                    }
                };
              }
          },
          { fieldname: "zone", 
            label: "Zone", 
            fieldtype: "Link", 
            options: "Zone", 
            placeholder: "Select" , 
            get_query: function() {
                return {
                    query: "property_tax.controllers.queries.get_zone_filter",
                    filters: {
                        ulb_city_code: page.ulb.get_value()
                    }
                };
              }
          },
          {
            fieldname: "billing_type",
            label: "Billing Type",
            fieldtype: "Select",
            options: ['','Flat', 'Metered'],
            placeholder: "Select",
        },
          {
            fieldname: "division",
            label: "Division",
            fieldtype: "Link",
            options: "Division",
            hidden:true
          },
    ];

    const filter_group = $('<div class="form-row" style="margin-bottom: 20px;"></div>').appendTo(page.body);
    filters.forEach((filter) => {
        const field_wrapper = $('<div class="form-group col-md-3"></div>').appendTo(filter_group);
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
    
	// Event listeners for checkboxes
	page["demand_modification"].df.onchange = function() {
		if (page["demand_modification"].get_value()) {
			page["credit_modification"].set_value(0);
		}
	};
	
	page["credit_modification"].df.onchange = function() {
		if (page["credit_modification"].get_value()) {
			page["demand_modification"].set_value(0);
		}
	};
    const button_wrapper = $('<div style="text-align: right; width: 100%;"></div>').appendTo(filter_group);
    $('<button class="btn btn-outline-danger border border-danger clear-btn btn-md px-5 mr-2" id="clear_btn">' + __('Clear') + '</button>')
    .appendTo(button_wrapper);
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
                method: 'water_tax.water_tax.page.wt_arrear_correction.wt_arrear_correction.get_collection_transactions',
                args: {
                    from_date: from_date,
                    to_date: to_date,
                    ulb:ulb,
					demand:page.demand_modification.get_value(),
					credit:page.credit_modification.get_value()
                },
                freeze: true,
                freeze_message: __("Searching..."),
                callback: function (r) {
                    if (r.message && r.message.records && r.message.records.length > 0) {
                        filter_group.hide();
                        $(page.body).find('.form-section-heading').hide();
                        populate_transaction_tables(r.message.records, r.message.arrear_totals);
                    } else {
                        frappe.msgprint(__('No data found for the selected criteria.'));
                    }
                }
            });
        });

    function populate_transaction_tables(data) {
        $(page.body).find('.transaction-table').remove();
        function createTable(type, transactions) {
            const table_container = $(`<div class="transaction-table" style="margin-bottom: 50px;"></div>`).appendTo(page.body);
            const headerWrapper = $('<div class="transaction-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;"></div>').appendTo(table_container);
    
            $(`<h4 style="color:#164897; margin-bottom: 20px;" class="form-section-heading">
                <u>${__(type)}</u>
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
                    { id: 'ulb_code', name: `<b>${__('ULB Code')}</b>`, editable: false, width: 80 },
                    { id: 'ulb_name', name: `<b>${__('ULB Name')}</b>`, editable: false, width: 100 },
                    { id: 'water_connection_id', name: `<b>${__('Water ID')}</b>`, editable: false, width: 100 },
                    { id: 'consumer_name', name: `<b>${__('Consumer Name')}</b>`, editable: false, width: 150 },
                    { id: 'year', name: `<b>${__('Year')}</b>`, editable: false, width: 120 },
                    { id: 'month', name: `<b>${__('Month')}</b>`, editable: false, width: 70 },
                    { 
                        id: 'fees_amount', 
                        name: `<b>${__('Fees')}</b>`, 
                        format: val => frappe.format(val, { fieldtype: 'Currency' }) || '',
                        align: 'right',
                        editable: false, 
                        width: 120
                    },
                    { 
                        id: 'penalty', 
                        name: `<b>${__('Penalty')}</b>`, 
                        format: val => frappe.format(val, { fieldtype: 'Currency' }) || '',
                        align: 'right',
                        editable: false, 
                        width: 120
                    },
                    { 
                        id: 'total_amount', 
                        name: `<b>${__('Total')}</b>`, 
                        format: val => frappe.format(val, { fieldtype: 'Currency' }) || '',
                        align: 'right',
                        editable: false, 
                        width: 120
                    },
                    { id: 'ward', name: `<b>${__('Ward')}</b>`, editable: false, width: 80 },
                    { id: 'zone', name: `<b>${__('Zone')}</b>`, editable: false, width: 80 },
                    { id: 'colony', name: `<b>${__('Colony')}</b>`, editable: false, width: 150 },
                    { id: 'address', name: `<b>${__('Address')}</b>`, editable: false, width: 150 },
                    { id: 'remark', name: `<b>${__('Remark')}</b>`, editable: false, width: 180 },
                    { id: 'modified_by', name: `<b>${__('Modified By')}</b>`, editable: false, width: 120 },
                    { id: 'modified', name: `<b>${__('Modified On')}</b>`, editable: false, width: 120 }
                ]
                
            const dataTable = new frappe.DataTable(tableDiv[0], {
                columns: columns,
                data: transactions,
                layout: 'fixed',
                height: 400
            });  
         

            downloadExcelButton.on('click', function () {
                download_excel(transactions, type);
            });
        
            downloadPdfButton.on('click', function () {
                const from_date = page.from_date.get_value();
                const to_date = page.to_date.get_value();
                const user_id = frappe.session.user;            
                const nonZeroTransactions = transactions
    
                if (nonZeroTransactions.length === 0) {
                    alert("No transactions to display in the PDF report.");
                    return;
                }
                generateReport(user_id, from_date, to_date, nonZeroTransactions, type);
            });
        }
          
        const add_demand_transactions = data.filter(transaction => transaction.add_demand === 1);
        const delete_demand_transactions = data.filter(transaction => transaction.delete_demand === 1);
        const add_credit_transactions = data.filter(transaction => transaction.add_credit === 1);
        const delete_credit_transactions = data.filter(transaction => transaction.delete_credit === 1);
    
        if (add_demand_transactions.length > 0) createTable('Add Demand', add_demand_transactions);
        if (delete_demand_transactions.length > 0) createTable('Delete Demand', delete_demand_transactions);
        if (add_credit_transactions.length > 0) createTable('Add Credit', add_credit_transactions);
        if (delete_credit_transactions.length > 0) createTable('Delete Credit', delete_credit_transactions);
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
                <Cell><Data ss:Type="String">ULB Code</Data></Cell>
                <Cell><Data ss:Type="String">ULB Name</Data></Cell>
                <Cell><Data ss:Type="String">Water ID</Data></Cell>
                <Cell><Data ss:Type="String">Consumer Name</Data></Cell>
                <Cell><Data ss:Type="String">Year</Data></Cell>
                <Cell><Data ss:Type="String">Month</Data></Cell>
                <Cell><Data ss:Type="String">Fees Amount</Data></Cell>
                <Cell><Data ss:Type="String">Penalty Amount</Data></Cell>
                <Cell><Data ss:Type="String">Total Amount</Data></Cell>
                <Cell><Data ss:Type="String">Ward</Data></Cell>
                <Cell><Data ss:Type="String">Zone </Data></Cell>
                <Cell><Data ss:Type="String">Colony </Data></Cell>
                <Cell><Data ss:Type="String">Address </Data></Cell>
                <Cell><Data ss:Type="String">Modified By Amount</Data></Cell>
                <Cell><Data ss:Type="String">Modified On</Data></Cell>
                <Cell><Data ss:Type="String">Remarks</Data></Cell>

`

        if (typeMapping[type] === 'CQ') {
            workbook += `
            
            `;
        }
    
        workbook += `
              </Row>`;
    
        results.forEach(transaction => {
                
                workbook += `
                <Row>
                  <Cell><Data ss:Type="String">${transaction.ulb_code || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.ulb_name || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.water_connection_id || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.consumer_name || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.year || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.month || ''}</Data></Cell>
                  <Cell><Data ss:Type="Number">${transaction.fees_amount || ''}</Data></Cell>
                  <Cell><Data ss:Type="Number">${transaction.penalty || ''}</Data></Cell>
                  <Cell><Data ss:Type="Number">${transaction.total_amount || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.ward || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.zone || 0}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.colony || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.address || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.modified_by || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.modified || ''}</Data></Cell>
                  <Cell><Data ss:Type="String">${transaction.remark || ''}</Data></Cell>
`
                if (typeMapping[type] === 'CQ') {
                  
                    workbook += `
                   `;
                }
    
                workbook += `
                </Row>`;
        });
    
        workbook += `
            </Table>
          </Worksheet>
        </Workbook>`;
    
        const blob = new Blob([workbook], { type: 'application/vnd.ms-excel' });

        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = type + '_Report.xls';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    function generateReport(user_id,from_date,to_date,nonZeroTransactions,type) {
        const url = frappe.urllib.get_full_url("/api/method/water_tax.water_tax.page.wt_arrear_correction.wt_arrear_correction.download_pdf_files");
        fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Frappe-CSRF-Token': frappe.csrf_token
            },
            body: JSON.stringify({
                user_id: user_id,
                from_date: from_date,
                to_date: to_date,
                transactions: nonZeroTransactions,
                type:type,

            })
        })
        .then(response => response.blob())
        .then(blob => {
            const file_name = `Correction_Report.pdf`;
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