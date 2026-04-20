from __future__ import unicode_literals
import frappe, json
from frappe import _
from frappe.utils.pdf import get_pdf
from frappe.utils.jinja import render_template
from datetime import datetime


@frappe.whitelist()
def get_collection_transactions(from_date, to_date, ulb, billing_type=None,additional_filters=None):
        if not (from_date and to_date):
            frappe.throw(_("From Date, To Date are required"))
        if not ulb:
            frappe.throw(_("ULB is required"))

        filters = {
            'ulb':ulb,
            'creation': ['between', [from_date, to_date]],
            'bill_canceled':0,
            "payment_status":"Completed",
            "katta_posting":0,
        }
        catta_filters = {
            'ulb':ulb,
            'katta_receipt_date': ['between', [from_date, to_date]],
            'bill_canceled':0,
            "payment_status":"Completed",
            "katta_posting":1,
        }

        credit_filters = {
            'ulb':ulb,
            'deletion_status':0,
            'posting_date': ['between', [from_date, to_date]],
            'reference_document_type': ['in', ['Water Connection', 'Water Disconnection', 'Water Reconnection', 'Water Missing Connection']]
        }
        if billing_type:
            filters["billing_type"] = billing_type
            catta_filters["billing_type"] = billing_type
            credit_filters["billing_type"] = billing_type

        has_additional_filters = False

        if additional_filters:
            has_additional_filters = True
            if isinstance(additional_filters, str):
                additional_filters = json.loads(additional_filters)

            user = additional_filters.get("user")
            credit_type = additional_filters.get("credit_type")
            if user:
                filters["owner"] = user
                catta_filters["owner"] = user
                credit_filters["created_by"] = user

            if credit_type:
                if credit_type == "Cash Payment":
                    filters['cash'] = 1
                    catta_filters['cash'] = 1
                    credit_filters["credit_type"] = "Cash Payment"
                elif credit_type == "Online Mobile Payment":
                    filters['upi'] = 1
                    catta_filters['upi'] = 1
                    credit_filters["credit_type"] = ["in", ["Online Web Payment", "Online Mobile Payment"]]  
                elif credit_type == "Cheque Payment":
                    filters['cheque'] = 1
                    catta_filters['cheque'] = 1
                    credit_filters["credit_type"] = "Cheque Payment"
                elif credit_type == "POS Payment":
                    filters['pos'] = 1
                    catta_filters['pos'] = 1
                    credit_filters["credit_type"] = "POS Payment"
                elif credit_type == "Other Payment":
                    filters['other'] = 1
                    catta_filters['other'] = 1
                    credit_filters["credit_type"] = "Other"

        if not has_additional_filters:
            filters["owner"] = frappe.session.user
            catta_filters["owner"] = frappe.session.user
            credit_filters["created_by"] = frappe.session.user

        record = frappe.get_list('Water Tax Cash Desk', filters=filters, fields=[
            'name','cash','cheque','pos','upi','other','other_payment_type','total_payable', "advance", "payment_received",
            "partial_payment","cheque_issue_date","cheque_number",
            "account_holder_name","bank_name","cheque_status", "connection_size",
            'mobile_number','consumer_name','water_connection','creation','ward','zone',
            'address','remarks',"total_current_amount","total_current_amount_arrear","advance",
            "penalty","fees_amount","fees_amount_arrear","penalty_arrear","discount_amount","rebate_amount",
            "billing_type","current_year_amount","old_water_id",
            "payment_transaction_id as transaction_id", "bank_name_for_other_payment as bank_name",
            "acc_holder_for_other_payment as account_holder_name"
        ])
        catta_records = frappe.get_list('Water Tax Cash Desk', filters=catta_filters, fields=[
            'name','cash','cheque','pos','upi','other','other_payment_type','total_payable', "advance", 
            "payment_received","partial_payment", "cheque_issue_date","cheque_number",
            "account_holder_name","bank_name","cheque_status","katta_posting","katta_receipt_date", "connection_size",
            'mobile_number','consumer_name','water_connection','creation','ward','zone','address','remarks',
            "total_current_amount","total_current_amount_arrear","advance","penalty","fees_amount","fees_amount_arrear",
            "penalty_arrear","discount_amount","rebate_amount",
            "billing_type","current_year_amount","old_water_id",
            "payment_transaction_id as transaction_id", "bank_name", "account_holder_name"
        ])
        records=record+catta_records
        for item in records:
          if item.katta_posting:
              item['creation']=item['katta_receipt_date']
          if item.partial_payment:
            paid_amount=item['payment_received']
            item['tax_amount'] = paid_amount
            arrear_penalty=item['penalty_arrear']
            current_penalty=item['penalty']
            if paid_amount <= item['total_current_amount_arrear']:
                if paid_amount<=arrear_penalty:
                    item['penalty_arrear']=paid_amount
                    item['penalty']=0.00
                    item['fees_amount']=0.00
                    item['fees_amount_arrear']=0.00
                else:
                    settle_arrear_amt=paid_amount-arrear_penalty
                    item['penalty_arrear']=arrear_penalty
                    item['fees_amount_arrear']=settle_arrear_amt
                    item['penalty']=0.00
                    item['fees_amount']=0.00
            else:
                current_amt_penalty=paid_amount - item['total_current_amount_arrear']
                if current_amt_penalty<=current_penalty:
                    item['penalty']=current_amt_penalty
                    item['fees_amount']=0.00
                else:
                    settle_current_amt=current_amt_penalty-current_penalty
                    item['fees_amount']=settle_current_amt

          else:
            item['tax_amount'] = item['total_payable']
                     
        credit_records = frappe.get_list('Water Credit', filters=credit_filters, fields=[
           'name','water_id','posting_date','amount','ward','zone','credit_type','reference_document_type','reference_document','remark',
           "billing_type","old_id as old_water_id", "other_payment_method as other_payment_type", "transaction_id", "bank_name", "account_holder_name"
        ])
        for item in credit_records:
            records.append(item)
            item['water_connection'] = item['water_id']
            item['creation'] = item['posting_date']
            item['tax_amount'] = item['amount']
            item['remarks'] = item['remark']
            
            if item['reference_document_type'] == "Water Connection":
                item['newc_amt']= item['amount']
                water_connection_doc = frappe.get_doc("Water Connection", item['reference_document'])
            
                water_cheque_payment_docs = frappe.get_all(
                        "Water Cheque Payment", 
                        filters={"source_id": item['reference_document']},  
                        fields=["status"]  
                    )
                
            
                # Add additional fields from Water Connection document
                item['name'] = water_connection_doc.name
                item['consumer_name'] = water_connection_doc.details_of_applicant[0].applicant_name_english
                item['mobile_number'] = water_connection_doc.details_of_applicant[0].mobile_number
                item['address'] = "Ward : " + water_connection_doc.ward + ",Zone : " + water_connection_doc.zone
                item['connection_size'] = water_connection_doc.connection_size
                if item['credit_type'] == "Cash Payment":
                    item['cash'] = 1
                elif item['credit_type'] == "Cheque Payment":
                    item['cheque'] = 1
                    item['cheque_issue_date'] = water_connection_doc.cheque_issue_date
                    item['cheque_number'] = water_connection_doc.cheque_number
                    item['account_holder_name'] = water_connection_doc.account_holder_name
                    item['bank_name'] = water_connection_doc.bank_name
                    item['cheque_status'] = water_cheque_payment_docs[0].status if water_cheque_payment_docs else ""
                elif item['credit_type'] == "Other":
                    item['other'] = 1
                    
            #For Water Disconnection        
            if item['reference_document_type'] == "Water Disconnection":
                item['disc_amt']= item['amount']
                water_disconnection_doc = frappe.get_doc("Water Disconnection", item['reference_document'])
                water_cheque_payment_docs = frappe.get_all(
                        "Water Cheque Payment", 
                        filters={"source_id": item['reference_document']},  
                        fields=["status"]  
                    )
                 
                item['name'] = water_disconnection_doc.name 
                item['consumer_name'] = water_disconnection_doc.consumer_name
                item['mobile_number'] = water_disconnection_doc.mobile_number
                item['address'] = water_disconnection_doc.address +",Ward : " + water_disconnection_doc.ward + ",Zone : " + water_disconnection_doc.zone 
                item['connection_size'] = water_disconnection_doc.connection_size

                if item['credit_type'] == "Cash Payment":
                    item['cash'] = 1
                elif item['credit_type'] == "Cheque Payment":
                    item['cheque'] = 1
                    item['cheque_issue_date'] = water_disconnection_doc.cheque_date
                    item['cheque_number'] = water_disconnection_doc.cheque_number
                    item['account_holder_name'] = water_disconnection_doc.cheque_drawer_name
                    item['bank_name'] = water_disconnection_doc.cheque_bank_name
                    item['cheque_status'] = water_cheque_payment_docs[0].status if water_cheque_payment_docs else ""
                elif item['credit_type'] == "Other":
                    item['other'] = 1
                    
            #For Water Reconnection        
            if item['reference_document_type'] == "Water Reconnection":
                item['rec_amt']= item['amount']
                water_reconnection_doc = frappe.get_doc("Water Reconnection", item['reference_document'])
                 
                water_cheque_payment_docs = frappe.get_all(
                        "Water Cheque Payment", 
                        filters={"source_id": item['reference_document']},  
                        fields=["status"]  
                    )
                
                item['name'] = water_reconnection_doc.name 
                item['consumer_name'] = water_reconnection_doc.applicant_details[0].applicant_name_english
                item['mobile_number'] = water_reconnection_doc.applicant_details[0].mobile_number
                item['address'] = "Ward : " + water_reconnection_doc.ward + ",Zone : " + water_reconnection_doc.zone
                item['connection_size'] = water_reconnection_doc.connection_size
                 
                if item['credit_type'] == "Cash Payment":
                    item['cash'] = 1
                elif item['credit_type'] == "Cheque Payment":
                    item['cheque'] = 1
                    item['cheque_issue_date'] = water_reconnection_doc.cheque_date
                    item['cheque_number'] = water_reconnection_doc.cheque_number
                    item['account_holder_name'] = water_reconnection_doc.cheque_drawer_name
                    item['bank_name'] = water_reconnection_doc.cheque_bank_name
                    item['cheque_status'] = water_cheque_payment_docs[0].status if water_cheque_payment_docs else ""
                elif item['credit_type'] == "Other":
                    item['other'] = 1
                    
             #For Water Missing Connection        
            if item['reference_document_type'] == "Water Missing Connection":
                water_missing_doc = frappe.get_doc("Water Missing Connection Creation", item['reference_document'])
                 
                item['name'] = water_missing_doc.name 
                item['consumer_name'] = water_missing_doc.details_of_applicant[0].applicant_name_english
                item['mobile_number'] = water_missing_doc.details_of_applicant[0].mobile_number
                item['address'] = "Ward : " + water_missing_doc.ward + ",Zone : " + water_missing_doc.zone
                item['cash'] = 1
                item["connection_size"] = water_missing_doc.connection_size
            
        if not records:
            return []
        
        result = {
            "records": records,
            "credit_records": credit_records,
        }
        
        
        return result
 
@frappe.whitelist()
def download_pdf_files(ulb, user_id,from_date, to_date, transactions,type,total_sum,disTransactionSum,totalcurrentSum,totalarrearSum,totalRecSum,totalNewcSum,totalAdvanceSum,totalPenaltySum,totalArrearPenaltySum,totaLokadalatSum,totalRebateSum
    ,total_current_year_tax_sum):

    ulb = frappe.get_doc('ULB', ulb)
    current_date = datetime.now().strftime('%d-%m-%Y') 
    report_pdf = generate_pdf(ulb.ulb_name, user_id,from_date, to_date, transactions,type,total_sum,current_date,disTransactionSum,totalcurrentSum,totalarrearSum,totalRecSum,totalNewcSum,totalAdvanceSum,totalPenaltySum,totalArrearPenaltySum,totaLokadalatSum,totalRebateSum
        ,total_current_year_tax_sum)
    
    if report_pdf:
        filename = f"Collection_Report_{type}.pdf"
        frappe.local.response.filename = filename
        frappe.local.response.filecontent = report_pdf
        frappe.local.response.type = "download"
    else:
        frappe.throw(_("Could not generate PDF for the selected report type."))


def generate_pdf(ulb, user_id,from_date, to_date, transactions,type,total_sum,current_date,disTransactionSum,totalcurrentSum,totalarrearSum,totalRecSum,totalNewcSum,totalAdvanceSum,totalPenaltySum,totalArrearPenaltySum,totaLokadalatSum,totalRebateSum,
                 total_current_year_tax_sum):
    from_date = datetime.strptime(from_date, "%Y-%m-%d").strftime("%d-%m-%Y")
    to_date = datetime.strptime(to_date, "%Y-%m-%d").strftime("%d-%m-%Y")
    cash_desk_html = render_template("water_tax/templates/print_formats/water_my_collectionreport.html", {
        "ulb": ulb,
        "user_id": user_id,
        "user":frappe.db.get_value("User", user_id, "username"),
		"from_date": from_date,
		"to_date": to_date,
		"transactions": transactions,
		"total_sum":total_sum,
		"type": type,
        "current_date": current_date,
        "disTransactionSum":disTransactionSum,
        "totalcurrentSum":totalcurrentSum,
        "totalarrearSum":totalarrearSum,
        "totalRecSum":totalRecSum,
        "totalNewcSum":totalNewcSum,
        "totalAdvanceSum":totalAdvanceSum,
        "totalPenaltySum":totalPenaltySum,
        "totalArrearPenaltySum":totalArrearPenaltySum,
        "totaLokadalatSum":totaLokadalatSum,
        "totalRebateSum":totalRebateSum,
        "total_current_year_tax_sum":total_current_year_tax_sum

    })

    if not cash_desk_html:
        return False

    pdf = get_pdf(cash_desk_html, {"orientation": "Landscape"})
    return pdf

