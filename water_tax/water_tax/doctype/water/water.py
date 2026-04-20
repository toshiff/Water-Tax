# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
import json
from water_tax.water_tax.doctype.water_track_log.water_track_log import (
    create_water_track_log,
)
from frappe.model.document import Document
from water_tax.utils.common_utils import water_error_log


class Water(Document):
    def validate(self):
        if (not self.get("__islocal") 
            and self.get("__onload", None) 
            and self.get("__onload").get("change_reference_document")
        ):
            doc_before_save = self.get_doc_before_save()
            try:
                diff = self.get_diffrence_log(self, doc_before_save, update=True)
                create_water_track_log(
                    self.name,
                    diff,
                    self.get("__onload").get("change_reference_document"),
                    self.get("__onload").get("change_reference_document_type"),
                )
            except Exception as e:
                water_error_log(
                    "Water Track Log",
                    "Error in Water Document",
                    self.name,
                    self.ulb,
                    self.get("__onload").get("change_reference_document"),
                )
                frappe.throw("Consumer Details not updated...")

    def get_diffrence_log(self, doc, old_doc, update=False):
        diff = []
        invalid_fields = [
            "creation",
            "modified",
            "modified_by",
            "owner",
            "docstatus",
            "Section Break",
            "Column Break",
            "Button",
            "Tab Break",
            "HTML",
            "approval_attachment",
        ]
        for field in doc.meta.fields:
            if field.fieldname not in invalid_fields:
                if field.fieldtype == "Table":
                    child_meta = frappe.get_meta(field.options)
                    for child_field in child_meta.fields:
                        if child_field.fieldname not in invalid_fields:
                            self._get_diffrence_log(
                                child_field,
                                doc.get(field.fieldname)[0],
                                old_doc.get(field.fieldname)[0],
                                diff,
                            )
                else:
                    self._get_diffrence_log(field, doc, old_doc, diff)
        return diff

    def _get_diffrence_log(self, field, doc, old_doc, diff):

        if doc.get(field.fieldname) != old_doc.get(field.fieldname):
            diff.append(
                frappe._dict(
                    {
                        "field": field.fieldname,
                        "field_name": field.label,
                        "old_value": str(old_doc.get(field.fieldname)),
                        "new_value": str(doc.get(field.fieldname)),
                    }
                )
            )
