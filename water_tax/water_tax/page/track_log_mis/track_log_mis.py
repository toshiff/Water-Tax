import frappe
from frappe import _

@frappe.whitelist()
def get_track_log_mis(**kwargs):
    

    if isinstance(kwargs, str):
        kwargs = frappe.parse_json(kwargs)
    kwargs = frappe._dict(kwargs)

    missing_fields = check_mandatory_fields(kwargs)

    if len(missing_fields) > 0:
        frappe.throw(_("Mandatory filters are missing"))

    kwargs.date = [
        "between",
        [kwargs.from_date, kwargs.to_date],
    ]
    kwargs.pop("cmd", None)
    kwargs.pop("from_date", None)
    kwargs.pop("to_date", None)

    return frappe.get_all(
        "Water Track Log",
        filters=kwargs,
        fields=["*"]
    )

@frappe.whitelist()
def get_changes(log_id):
    if not log_id:
        frappe.throw(_(f"Changes not found for {log_id}"))

    return frappe.get_all(
        "Water Track Log Details",
        filters={"parent": log_id},
        fields=["*"],
    )
    

def check_mandatory_fields(kwargs):
    required_fields = []
    mandatory_fields = ["from_date", "to_date", "water_id"]

    for field in mandatory_fields:
        if field not in kwargs:
            required_fields.append(field)

    return required_fields