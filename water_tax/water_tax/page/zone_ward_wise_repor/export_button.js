// Separate file for downloading Excel file and PDF file for water credit transaction
function generateExcel(r) {
    let workbook = `<?xml version="1.0" encoding="UTF-8"?>
        <Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" 
                xmlns:o="urn:schemas-microsoft-com:office:office" 
                xmlns:x="urn:schemas-microsoft-com:office:excel" 
                xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
        <Worksheet ss:Name="Transactions">
            <Table>
            <Row>
    `;
    
    r.message.columns.forEach(column =>{
        workbook += `<Cell><Data ss:Type="String">${column || ''}</Data></Cell>`
    });
    workbook += `</Row>`
    let n = r.message.data.length;
     
    for (let i = 0; i < n ; i++) {
        
        let transaction = r.message.data[i];
        workbook += `<Row>`;
        
        Object.keys(transaction).forEach(key => {
            
            if (key === '_index') return; 
    
            const value = transaction[key] || '';  // Get the value or an empty string if undefined
            const cellType = typeof value === 'number' ? 'Number' : 'String'; // Determine cell type based on value type
            workbook += `<Cell><Data ss:Type="${cellType}">${value}</Data></Cell>`;
        });
        
        workbook += `</Row>`;
    }

    workbook += `
        </Table>
    </Worksheet>
    </Workbook>`;

    const blob = new Blob([workbook], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });

    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'transactions.xls';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}


function generatePdfHtml(type, transactions,from_date,to_date,report_names) {
    let html = `
    <style>
          body::after {
            content: '';
            position: fixed; /* Ensures the logo stays fixed and centered */
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background-image: url('/files/logo2fb107.png');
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
            background: #D8BFD8;
        }
        #header {
            margin-bottom: 20px;
            display: flex;
            justify-content: space-between;
            font-size: 14px;
            color: #555;
        }
        .table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
        }
        .table th, .table td {
                border: 1px solid #000;
                text-align: center;
                padding: 8px;
                font-size: 12px;
        }
        .table th {
                background-color: #f2f2f2;
                font-weight: bold;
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
        .highlight {
            background-color: #FFB400;
        }
    </style>
    <body>
        <h1>${report_names} Report</h1>
        <div id="header">
            
            <p class="highlight">Collection Date:${formatDateToDDMMYYYY(from_date)} To ${formatDateToDDMMYYYY(to_date)}</p>
        </div>
        
        <table class="table">
            <thead>
                <tr>`;

        transactions.columns.forEach(column => {
            html += `<th>${column || ''}</th>`
        })
        html += `</tr> </thead></tbody>`
        
        transactions.data.forEach(transaction => {
            data_table_column = ['ULB Code','Ward','Zone','Receipt Number','Receipt Date','Amount','Connection ID', 'Consumer Name','Address','Mobile Number']
       
            html += `<tr>
                    <td>${transaction.ulb || ''}</td>
                    <td>${transaction.ward}</td>
                    <td>${transaction.zone || ''}</td>
                    <td>${transaction.receipt_number || ''}</td>
                    <td>${transaction.receipt_date || ''}</td>
                    <td>${transaction.amount}</td>
                    <td>${transaction.water || ''}</td>
                    <td>${transaction.applicant_name_english}</td>
                    <td>${transaction.address}</td>
                    <td>${transaction.mobile_number}</td>
                
                    
                </tr>`;
    });

    html += `</tbody></table>`;
    return html;
}
function render_pdf(html, opts = {}) {
    var formData = new FormData();
    formData.append("html", html);
    if (opts.orientation) {
        formData.append("orientation", opts.orientation);
    }

    var xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/method/frappe.utils.print_format.report_to_pdf");
    xhr.setRequestHeader("X-Frappe-CSRF-Token", frappe.csrf_token);
    xhr.responseType = "arraybuffer";

    xhr.onload = function (success) {
        if (this.status === 200) {
            var blob = new Blob([success.currentTarget.response], { type: "application/pdf" });
            var objectUrl = URL.createObjectURL(blob);

            let link = document.createElement("a");
            link.href = objectUrl;
            link.download = opts.report_name || "Transaction_Report.pdf";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }
    };

    xhr.send(formData);
}

function formatDateToDDMMYYYY(date) {
    return new Date(date).toLocaleDateString('en-GB').replace(/\//g, '-');
}