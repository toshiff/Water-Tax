import frappe

def execute():
    water_credits = frappe.get_all("Water Credit", filters={
        "reference_document_type": "Water Tax Cash Desk"
    }, fields=["name", "reference_document_type", "reference_document"])

    for credit in water_credits:
        name = credit.get("name")
        correct_reference  = "-".join(name.split('-')[:3])

        if correct_reference !=  credit.get("reference_document") and (not "new-water-tax-cash-desk" in credit.get("name")):
            frappe.db.set_value("Water Credit", credit.get("name"), "reference_document", correct_reference)


