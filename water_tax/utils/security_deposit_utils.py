import frappe
from frappe import _
from frappe.utils import flt

def create_water_security_return_log(doc):
    sdl = frappe.new_doc("Security Deposit Log")
    sdl.ulb = doc.ulb
    sdl.ward = doc.ward
    sdl.zone = doc.zone
    sdl.colony = doc.colony
    sdl.connection_type = doc.connection_type
    sdl.usage_type = doc.water_usage_type
    sdl.usage_sub_type = doc.water_usage_sub_type
    sdl.connection_size = doc.connection_size
    sdl.deposit_amount = doc.security_deposit
    # if doc.doctype == "Water Return Security Deposit":
    #     set_details_from_return_security_deposit(sdl, doc)
    if doc.doctype == "Water Connection":
        set_details_from_water_connection(sdl, doc)

def set_details_from_water_connection(sdl, doc):
    if len(doc.details_of_applicant):
        sdl.set("consumer_name", doc.details_of_applicant[0].applicant_name_english, None)
        sdl.set_onload("samagra_id", doc.details_of_applicant[0].samagra_id)
        sdl.set_onload("mobile_number", doc.details_of_applicant[0].mobile_number)

    sdl.address = get_address(doc)
    sdl.application_number = doc.name
    sdl.property = doc.get("property", None)
    sdl.rental = doc.get("rental", None)
    sdl.insert(ignore_permissions = True)
     

# def set_details_from_return_security_deposit(sdl, doc):
#     #We can trigger if security deposit is not been updated during water connection(this will fix the old data)
#     sdl.water_id = doc.water_id
#     sdl.old_water_id = doc.old_water_id
#     sdl.address = doc.address
#     sdl.application_number = doc.application_number
#     sdl.mobile_number = doc.get("__onload").get("mobile_number")
#     sdl.property = doc.get("__onload").get("property")
#     sdl.rental = doc.get("__onload").get("rental")
#     sdl.samagra_id = doc.get("__onload").get("samagra_id")
#     sdl.consumer_name = doc.consumer_name
#     sdl.insert(ignore_permissions = True)

def update_security_return_data(reference, payment_method, deposit_returned, connection_id = None, water_id = None):
    sdl = check_security_log(connection_id=connection_id, water_id=water_id)
    if sdl:
        log = frappe.get_doc("Security Deposit Log", sdl)
        log.returned = 1
        log.reference = reference
        log.payment_method = payment_method
        log.deposit_returned = deposit_returned
        log.save(ignore_permissions = True)

def check_security_log(connection_id = None, water_id = None, return_doc = False):
    filters = {}
    if not (connection_id or water_id):
        frappe.throw(_("Cannot find Water ID"))

    if connection_id:
        filters = {"application_number": connection_id}
    if water_id:
        filters = {"water_id": water_id}
        
    sdl = frappe.get_all("Security Deposit Log", filters = filters, limit=1, order_by="creation desc")
    if len(sdl):
        if return_doc:
            return frappe.get_doc("Security Deposit Log", sdl[0].name)
        return sdl[0].name
    else:
        return None

def get_address(doc):
	address = ''
	if doc.house_no_english:
		address += f"{doc.house_no_english}, "
	
	if doc.locality_english:
		address += f"{doc.locality_english}, "

	return address

@frappe.whitelist()
def get_security_deposite_data(page=1, page_size=20, **filters):

    #seprate filters for owner and connection
    if "cmd" in filters:
        del filters["cmd"]
    filters['deposit_amount'] = [">", 0]
    if 'applicant_name_english' in filters:
        filters['consumer_name'] = ["like", filters['applicant_name_english'] + "%"]
        del filters["applicant_name_english"]
    
    filters['returned'] = 0
    #set pagination
    start = None
    if page and page_size:
        page = int(page)
        start = (page - 1) * page_size
        page_size = int(page_size)

    security_deposit = frappe.get_list(
        'Security Deposit Log',
        fields= [ 
            'ulb', 'application_number', 'ward', 'zone', 'colony', 'connection_type',
            'consumer_name as applicant_name_english', 'mobile_number',
            'connection_size', 'usage_sub_type as water_usage_sub_type', 'usage_type as water_usage_type',
            'property','rental','old_water_id', 'water_id', "application_numner", 'deposit_amount'
        ],
        filters=filters,
        limit_start=start,
        limit_page_length=page_size
    )

    for row in security_deposit:
        deposit = flt(row.get("deposit_amount", 0.00))
        row["deposit_amount"] = "{:.2f}".format(deposit)

    security_deposit = update_ward_zone_colony_from_record(security_deposit)

    return {
            "results": security_deposit,
        }


def update_ward_zone_colony_from_record(data):
    from water_tax.utils.common_utils import get_ward_zone_and_colony_names_map
    ward_ids = []
    colony_ids = []
    zone_ids = []

    for record in data:
        ward_ids.append(record.ward)
        zone_ids.append(record.zone)
        colony_ids.append(record.colony)

    colony_names_lookup, ward_names_lookup, zone_names_lookup = get_ward_zone_and_colony_names_map(colony_ids,
            ward_ids, zone_ids)
    
    for record in data:
            record['colony'] = colony_names_lookup.get(record['colony'], '')
            record['ward'] = ward_names_lookup.get(record['ward'], '')
            record['zone'] = zone_names_lookup.get(record['zone'], '')

    return data
