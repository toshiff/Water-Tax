import frappe
from frappe.utils import cstr, getdate
import json
from frappe import _

@frappe.whitelist()
def get_report_data(date=None, user=None, credit_type=None, ulb=None):
    # Initialize variables
    table_data = {}
    filters = {
        "docstatus": 0,  # Only fetch active records
        "deletion_status": 0  # Ensure records are not deleted
    }
    summary_filters = {}

    # Add filter for date if provided
    if date:
        filters["posting_date"] =  date
        summary_filters.update({"posting_date": date})

    # Add filter for credit_type if provided
    if credit_type:
        filters["credit_type"] = credit_type
        summary_filters.update({"credit_type": credit_type})

    # Add filter for ulb if provided
    if ulb:
        filters["ulb"] = ulb

    # Add filter for user if provided
    if user:
        filters["owner"] = user
        summary_filters.update({"owner": user})

    # Define the columns for the table
    data_table_column = [
        'Transaction ID', 'Connection ID', 'Owner Name', 'Mobile No.',
        'Total Amount', 'Transaction Date', 'Transaction Time', 'Day Closure Status', 'Closure Date'
    ]
    table_data['columns'] = data_table_column

    # Define fields for the query
    fields = [
        "name as name",
        "reference_document",
        "water_id",   
        "amount",
        "ulb",
        "credit_type",
        "creation",
        "is_day_closed",
        "owner"
    ]

    # Get the list of results from the database using the filters (using frappe.get_all instead of frappe.get_list)
    result = get_credits(filters, fields)

    # Post-process the results (mask mobile number, format amounts, etc.)
    for item in result:
        water_id = item.get('water_id')
        
        applicant_details = frappe.get_all(
            "Water Applicant Details",
            filters={"parent": water_id},
            fields=["applicant_name_english as consumer_name", "mobile_number as mobile_number"]
        )
        
        if applicant_details[0]['mobile_number']:
            # Mask mobile number
            item["mobile_number"] = f"{'*' * (len(applicant_details[0]['mobile_number']) - 4)}{applicant_details[0]['mobile_number'][-4:]}"
        else:
            item["mobile_number"] = ""
        
        item["consumer_name"] = applicant_details[0]["consumer_name"]
        
        # Format the total amount (add commas and 2 decimal places)
        item["total_current_amount_arrear"] = "{:,.2f}".format(item["amount"])
        
        # Format transaction date and time
        item["transaction_date"] = item["creation"].strftime("%d-%m-%Y")
        item["transaction_time"] = item["creation"].strftime("%H:%M:%S")
        
        # Determine day closure status
        item["day_closure_status"] = 'Pending' if item["is_day_closed"] in [0, None, ''] else 'Completed'
        
        # Set closure date (same as transaction date)
        item["closure_date"] = item["transaction_date"]

    # Prepare the data for display in the table
    data_to_show = []
    for data in result:
        data_to_show.append({
            'name': data.get("name"),
            'reference_document': data.get("reference_document"),
            'water_id': data.get("water_id"),
            'consumer_name': data.get("consumer_name"),
            'mobile_number': data.get("mobile_number"),
            'total_current_amount_arrear': data.get("total_current_amount_arrear"),
            'transaction_date': data.get("transaction_date"),
            'transaction_time': data.get("transaction_time"),
            'day_closure_status': data.get("day_closure_status"),
            'closure_date': data.get("closure_date"),
            'owner': data.get("owner")
        })

    table_data['data'] = data_to_show

    # Calculate payment totals from the summary filters
    data_for_summary = frappe.get_all(
        "Water Credit", 
        filters=summary_filters, 
        fields=['reference_document', 'amount', 'credit_type']
    )
    totals = calculate_payment_totals(data_for_summary)

    # Return the calculated totals and table data
    return totals, table_data


def calculate_payment_totals(data):
    total_amount_data = []
    formatted_totals, totals = {}, {}
    credit_type_mapping = {
        "Cash Payment": "Cash Payment",
        "Cheque Payment": "Cheque Payment"
    }

    totals = {
        'Cash Payment': 0.0,
        'Cheque Payment': 0.0
    }

    for row in data:
        amount = row.get('amount', 0.0)
        amount = round(amount, 2)
        if row['credit_type']=="Cash Payment":
            totals['Cash Payment'] += amount
        if row['credit_type']=="Cheque Payment":
            totals['Cheque Payment'] += amount
    formatted_totals = {key: f"{float(value):.2f}" for key, value in totals.items() if value > 0}
    total_amount_data = [
        {
            "total_amount": f"{float(value):.2f}",
            "credit_type": credit_type_mapping.get(key, "Unknown Collection")
        }
        for key, value in formatted_totals.items()
    ]
    return total_amount_data

# Set Day Closure

def set_day_closed(filters, collections, ulb=None):
    if len(collections):
        try: 
            day_closure_log = get_day_closure_log(filters, collections, ulb)

            transaction_ids = [d.get("name") for d in collections]
            transaction_ids_str = "', '".join(transaction_ids)

            frappe.db.sql(f"""
                UPDATE `tabWater Credit`
                SET is_day_closed = 1
                WHERE name IN ('{transaction_ids_str}')
            """)

            day_closure_log.day_closure_status = "Completed"
            day_closure_log.insert(ignore_permissions=True)
            frappe.msgprint(_("Day Closure Confirmed Sucessfully"))

        except Exception as e:
            day_closure_log.error = frappe.get_traceback()
            day_closure_log.day_closure_status = "Failed"
            day_closure_log.save(ignore_permissions=True)

def get_day_closure_log(filters, collections, ulb=None):
    dcl = frappe.new_doc("Water Day Closure Log")
    dcl.ulb = ulb if ulb else filters.get("ulb")
    dcl.day_closure_date = getdate()
    dcl.day_closure_status = "Pending"
    dcl.day_closed_by = frappe.session.user
    dcl.cash_desk_ids = json.dumps(collections)

    return dcl

@frappe.whitelist()
def _set_day_closed(filters, collections, ulb=None):

    if isinstance(filters, str):
        filters = json.loads(filters)

    if isinstance(collections, str):
        collections = json.loads(collections)

    if collections and len(collections) > 10:
        batch_size = 1500
        for i in range(0, len(collections), batch_size):
            batch = collections[i : i + batch_size]
            frappe.enqueue(
                set_day_closed,
                filters=filters,
                collections=batch,
                timeout=10000,
                queue="long",
            )
        return
    
    set_day_closed(filters, collections)

@frappe.whitelist()
def set_automatic_day_closure(ulb=None):
    filters =  {
        "posting_date" : ["<", frappe.utils.getdate()],
        "is_day_closed": 0
    }
    if ulb:
        filters["ulb"] = ulb

    collection = get_credits(filters, ["name"])
    _set_day_closed(filters, collection)


def get_credits(filters, fields):
    return frappe.get_all(
        "Water Credit", 
        filters=filters, 
        fields=fields
    )

