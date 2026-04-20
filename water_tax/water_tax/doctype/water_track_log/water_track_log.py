# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from water_tax.utils.common_utils import water_error_log
import pprint


class WaterTrackLog(Document):
    def after_insert(self):
        "update all bill prints if details are changed"
        # Requirement Date: 04-AUG-2025
        # If any water tax details are changed, we need to update the old water bill with the new data
        frappe.enqueue(
            sync_old_water_bill_with_updated_data,
            queue="long",
            timeout=5000,
            water_id=self.water_id,
        )
        
        
def sync_old_water_bill_with_updated_data(water_id):
    """Sync old water bill with updated data."""
    try:
        changed_data_dict = {}

        #fetching water details and applicant details
        water_details = frappe.get_all("Water", filters={"name": water_id}, fields=["*"], limit=1)
        applicant_details = frappe.get_all(
            "Water Applicant Details",
            filters={"parent": water_id},
            fields=["*"],
            limit=1,
        )
        if len(water_details) > 0 and len(applicant_details) > 0:
            #prepareing changed data dict
            water_details = water_details[0]
            water_applicants_details = applicant_details[0]
            changed_data_dict['consumer_name'] = water_applicants_details.get('applicant_name_english', '')
            changed_data_dict['aadhar_number'] = water_applicants_details.get('aadhar_number', '')
            changed_data_dict['mobile_number'] = water_applicants_details.get('mobile_number', '')
            changed_data_dict['ward'] =  water_details.get('ward')
            changed_data_dict['zone'] =  water_details.get('zone')
            changed_data_dict['old_water_id'] = water_details.get('old_water_id')
            changed_data_dict['colony'] = water_details.get('colony_english')

            # feild is not present in water Bill right now and commented for future use
            # changed_data_dict['house_no'] = water_details.get('house_no_english')
            # changed_data_dict['locality'] = water_details.get('locality_english')
            # changed_data_dict['property_id'] = water_details.get('property_id')
            

            # construct adress
            address = []
            if water_details.get('house_no_english'):
                address.append(water_details.get('house_no_english'))
            if water_details.get('locality_english'):
                address.append(water_details.get('locality_english'))
            if water_details.get('colony'):
                colony_name =frappe.db.get_value("Colony", water_details.get('colony'), "colony")
                colony_name = colony_name if colony_name else water_details.get('colony')
                address.append(colony_name)
            if water_details.get("ward"):
                address.append(water_details.get("ward"))
            if water_details.get("zone"):
                address.append(water_details.get("zone"))
            if water_details.get("city"):
                address.append(water_details.get("city"))
            if water_details.get("postal_code"):
                address.append(water_details.get("postal_code"))
            if len(address) > 0:
                changed_data_dict['address'] = ', '.join(address)


            # build query to update water bill
            set_clause = ', '.join(f"`{key}` = %s" for key in changed_data_dict.keys())
            values = list(changed_data_dict.values())
            
            query = f"""
                UPDATE `tabWater Bill`
                SET {set_clause}
                WHERE water_id = '{water_id}'
            """ 
            frappe.db.sql(query, values, debug=1)
            frappe.db.commit()
    except Exception as e:
        water_error_log(
            "sync_old_water_bill_with_updated_data",
            frappe.get_traceback(),
            water_id,
            water_details.get("ulb", ""),
            water_id
        )


def create_water_track_log(water_id, diff, change_reference_document, change_reference_document_type):
    """Create a WaterTrackLog document when a WaterTax document is created."""

    if water_id and change_reference_document and diff:
        log = frappe.new_doc("Water Track Log")
        log.water_id = water_id
        log.reference_document = change_reference_document
        log.reference_document_type = change_reference_document_type
        log.date = frappe.utils.now()
        for field in diff:
            log.append("water_track_log_details", {
                "field": field.get("field"),
                "field_name": field.get("field_name", None),
                "old_value": field.get("old_value", None),
                "new_value": field.get("new_value", None),
            })
        log.save(ignore_permissions=True)


