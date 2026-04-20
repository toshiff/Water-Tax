# Copyright (c) 2025, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe import rename_doc
from frappe.utils.background_jobs import enqueue
class ENPUserRename(Document):
    def after_insert(self):
        # Enqueue the rename process in the background
        self.status = "Pending"
        self.save()
        enqueue(
            rename_user,
            queue="long",
            docname=self.name,
            user=self.user,
            new_user=self.new_user,
            timeout=30000,
        )

def rename_user(docname, user, new_user):
    try:
        # Rename the user
        rename_doc(doctype="User", old=user, new=new_user)

        # Update the status of the document to "Completed"
        frappe.db.set_value("ENP User Rename", docname, "status", "Completed")
        frappe.db.commit()  # Commit the transaction
    except Exception as e:
        # If an error occurs, update status as "Failed" and log the error
        frappe.db.set_value("ENP User Rename", docname, "status", "Failed")
        frappe.db.commit()
        frappe.log_error(
            title=f"Error renaming user {user} to {new_user}",
            message=frappe.get_traceback(),
        )
