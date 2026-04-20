import frappe
from frappe.utils import now


@frappe.whitelist()
def get_action(doctype, docname):
    from frappe.model.workflow import get_transitions

    doc = frappe.get_doc(doctype, docname)
    transitions = get_transitions(doc)
    actions = []
    for row in transitions:
        actions.append(row.get("action"))
    return actions


@frappe.whitelist()
def update_document_status(
    doctype,
    doc_name,
    action,
    attachment=None,
    remarks=None,
    current_status=None,
):
    from frappe.model.workflow import apply_workflow
    if not remarks:
        frappe.throw("Remarks required for updation")

    if not attachment and doctype in ["Water Reconnection", "Water Disconnection"]:
        frappe.throw("Attachment required for updation")    

    doc = frappe.get_doc(doctype, doc_name)
    
    if not attachment and doc.workflow_state=="Document Verified":
        frappe.throw("attachment required for updation")
        
    ver_type = ""    
    if doc.workflow_state == "Returned L2":
        ver_type = "Document Verified"
    elif doc.workflow_state == "Returned L3":
        ver_type = "Document Verified"
    elif doc.workflow_state == "Returned L4":
        ver_type = "Site Inspected"
    elif doc.workflow_state == "Returned L5":
        ver_type = "Demand Approved"
    else:
        ver_type = doc.workflow_state
        
        
    apply_workflow(doc, action)
    doc.append(
        "approval_attachment",
        {
            "attachment": attachment,
            "remark": remarks,
            "action_by": frappe.session.user,
            "submittedcomment_datetime": now(),
            "status": action,
            "verification_type": ver_type,
        },
    )
    doc.save()
    
    
