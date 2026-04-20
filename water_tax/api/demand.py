import frappe
from frappe import _
from frappe.utils import cint
from water_tax.utils.common_utils import get_water_failed_demand_log, get_water_failed_penalty_log, get_demand_table_name

import json

@frappe.whitelist()
def check_logs_fees(**kwargs): 
    return get_penalty_or_fees_log("Demand Billing ULB Wise", **kwargs)
    
@frappe.whitelist()
def check_logs_penalty(**kwargs):
    return get_penalty_or_fees_log("Demand Penalty ULB Wise", **kwargs)
    
def get_penalty_or_fees_log(billing_master, **kwargs):
    if kwargs:
        #updating filters accordingly we can refactor it soon
        applied_filters = kwargs
        filters = {
            "ulb": applied_filters.get('ulb'),
            "year": applied_filters.get('year'),
        }    
        if applied_filters.get("month"):
            filters["month"] = applied_filters.get('month')
        if filters.get('year') and billing_master == "Demand Penalty ULB Wise":
            filters = update_filters_for_penalty_logs(filters)

        try:  
            billing_doc = frappe.get_last_doc(billing_master, filters=filters)
            tot_consumer = billing_doc.total_consumer

            # get_error_log
            if billing_master == "Demand Penalty ULB Wise":
                failed_billing = get_water_failed_penalty_log(billing_doc.name)
            elif billing_master == "Demand Billing ULB Wise":
                failed_billing = get_water_failed_demand_log(billing_doc.name)

        except Exception as e:
            # no need to Log error becouse it show, resource not found
            # Means no data available, hnadled at ui side.
            return

        return {
            "count": {
                "total": cint(tot_consumer),
                "success": cint(tot_consumer) - len(failed_billing),
                "pending": 0, #not tracking now
                "error": len(failed_billing)
            },
            "logs": failed_billing
        }
    
def update_filters_for_penalty_logs(filters):
    start_end_date = frappe.db.get_value("Fiscal Year", filters.get('year'), ["year_start_date", "year_end_date"], as_dict=True)
    del filters["year"]
    filters["posting_date"] = ["between", [start_end_date.year_start_date, start_end_date.year_end_date]]

    return filters


@frappe.whitelist()
def check_billing_demands_for_reverse(**kwargs):
    if kwargs:
        applied_filters = kwargs

        if not applied_filters.get('ulb', None):
            frappe.throw(_("Please select ULB"))

        filters = {
            "ulb": applied_filters.get('ulb'),
            "assessment_year": applied_filters.get('year'),
            "type": "Fees",
            "cancelled": 0,
            "reason": "Automated"
        }   

        if applied_filters.get("month"):
            filters["month"] = applied_filters.get('month')
            
        if applied_filters.get("water_connection"):
            filters["water_id"] = applied_filters.get('water_connection')
            
        if applied_filters.get("zone"):
            filters["zone"] = applied_filters.get('zone')
            
        if applied_filters.get("ward"):
            filters["ward"] = applied_filters.get('ward')
            
        try:  
            water_demand_table_name = get_demand_table_name(filters.get('ulb'))
            billing_doc = frappe.get_all(water_demand_table_name, filters=filters)
                  
            tot_consumer = len(billing_doc)

        except Exception as e:
            return

        return {
            "count": {
                "success": cint(tot_consumer)
            }
        }        

@frappe.whitelist()
def reverse_billing_demand(**kwargs):
    response = {
        "status": "success",
        "updated_count": 0,
        "error_message": None
    }
    
    if kwargs:
        applied_filters = kwargs

        if not applied_filters.get('ulb', None):
            frappe.throw(_("Please select ULB"))

        filters = {
            "ulb": applied_filters.get('ulb'),
            "assessment_year": applied_filters.get('year'),
            "type": "Fees"
        }

        if applied_filters.get("month"):
            filters["month"] = applied_filters.get('month')
            
        if applied_filters.get("water_connection"):
            filters["water_id"] = applied_filters.get('water_connection')
            
        if applied_filters.get("zone"):
            filters["zone"] = applied_filters.get('zone')
            
        if applied_filters.get("ward"):
            filters["ward"] = applied_filters.get('ward')
            
        try:
            # Update the 'cancelled' field to 1
            water_demand_table_name = get_demand_table_name(filters.get('ulb'))
            frappe.db.set_value(
                water_demand_table_name,  
                filters,         
                "cancelled",     
                1                
            )
            water_bill_filters = filters.copy()
            water_bill_filters.pop("type")
            frappe.db.set_value(
                "Water Bill",  
                water_bill_filters,         
                "reversed",     
                1                
            )
            # Get the count of updated records
            updated_count = frappe.db.count("water_demand_table_name", filters=filters)
            response["updated_count"] = updated_count  # Set the updated count
            response["error_message"] = "0"
        except Exception as e:
            water_id = frappe.db.get_value("water_demand_table_name", filters, "water_id")
            # If an exception occurs, log the error in the Reverse Billing Error Log DocType
            exception_log = frappe.get_doc({
                "doctype": "Reverse Billing Error Log",
                "water_id": water_id,
                "error_message": str(e),
                "failed_at": frappe.utils.now()
            })
            exception_log.insert(ignore_permissions=True)

            # Set the error message in the response
            response["status"] = "error"
            response["error_message"] = f"Error occurred while processing records: {str(e)}. Logged in Exception Log." #need to handle later based on error scenarios as now the possibility is 0
    
    return response


@frappe.whitelist()
def check_penalty_demands_for_reverse(**kwargs):
    if kwargs:
        applied_filters = kwargs

        if not applied_filters.get('ulb', None):
            frappe.throw(_("Please select ULB"))

        filters = {
            "ulb": applied_filters.get('ulb'),
            "assessment_year": applied_filters.get('year'),
        }

        log_filters = {
            "ulb": applied_filters.get('ulb'),
            "year": applied_filters.get('year'),
        }
 
        filters.update({
            "type": "Penalty",
            "cancelled": 0,
            "reason": "Automated"
        })

        if applied_filters.get("month"):
            filters["month"] = applied_filters.get('month')
            log_filters["month"] = applied_filters.get('month')
            
        if applied_filters.get("water_connection"):
            filters["water_id"] = applied_filters.get('water_connection')
            log_filters["water_id"] = applied_filters.get('water_connection')
        try: 

            water_demand_table_name = get_demand_table_name(filters.get('ulb'))

            return {
                "count": {
                    "success": frappe.db.count(water_demand_table_name, filters=filters),
                },
                "reverse_log" : frappe.get_all("Reverse Penalty Error Log", filters=log_filters,
                    fields=["status", "updated_count", "error_message"], order_by="creation desc", limit=1)
            }  
        except Exception as e:
            return
        
@frappe.whitelist()
def reverse_penalty_demand(**kwargs):
    if kwargs:

        applied_filters = kwargs
        if not applied_filters.get('ulb', None):
            frappe.throw(_("Please select ULB"))
        filters = {
            "ulb": applied_filters.get('ulb'),
            "assessment_year": applied_filters.get('year'),
            "type": "Penalty",
            "reason": "Automated"
        }    
        if applied_filters.get("month"):
            filters["month"] = applied_filters.get('month')
            
        if applied_filters.get("water_connection"):
            filters["water_id"] = applied_filters.get('water_connection')
                
        try:
            # Update the 'cancelled' field to 1
            penalty_reverse_status = create_penalty_reverse_log(applied_filters)
            frappe.enqueue(_reverse_penalty_demand, filters=filters, penalty_reverse_status=penalty_reverse_status)

        except Exception as e:
            penalty_reverse_status.status = "Failed"
            penalty_reverse_status.error = frappe.get_traceback()
            penalty_reverse_status.save(ignore_permissions=True)

        
def create_penalty_reverse_log(applied_filters):
    bill_reverse_status = frappe.new_doc("Reverse Penalty Error Log")
    bill_reverse_status.ulb =  applied_filters.get('ulb')
    bill_reverse_status.year = applied_filters.get('year')
    bill_reverse_status.month = applied_filters.get('month', None)
    bill_reverse_status.water_id = applied_filters.get('water_connection')

    bill_reverse_status.save(ignore_permissions=True)

    return bill_reverse_status 

def _reverse_penalty_demand(filters, penalty_reverse_status):
    try:
        water_demand_table_name = get_demand_table_name(filters.get('ulb'))
        frappe.db.set_value(
            water_demand_table_name,  
            filters,         
            "cancelled",     
            1                
        )

        updated_count = frappe.db.count(water_demand_table_name, filters=filters)
        penalty_reverse_status.updated_count = updated_count
        penalty_reverse_status.status = "Completed"
        penalty_reverse_status.save(ignore_permissions=True)
    except Exception as e:
        penalty_reverse_status.status = "Failed"
        penalty_reverse_status.error = frappe.get_traceback()
        penalty_reverse_status.save(ignore_permissions=True)

