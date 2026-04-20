# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe import _
import re
from water_tax.api.water_connection import get_connections
from water_tax.utils import get_masked_data


class UpdateConsumerDetails(Document):

	def validate(self):
		self.validate_email()
		self.validate_mobile()
  
	@frappe.whitelist()
	def confirm(self):
		self.validate_email()
		self.validate_mobile()

	def validate_email(self):
		for child in self.details_of_applicant:
			if child.email_id:
				email_regex = r'^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,6}$'
				if not re.match(email_regex,child.email_id):
					frappe.throw(_('Invalid email address. Please provide a valid email.'))
	
	def validate_mobile(self):
		for child in self.details_of_applicant:
			if child.mobile_number:
				mobile_regex = r'^[0-9]{10}$'
				if not re.match(mobile_regex, child.mobile_number):
					frappe.throw(_('Invalid mobile number. Please provide a valid mobile number.'))
    

	@frappe.whitelist()
	def update_water_consumer_details(self):
		self.save()
		water_doc = frappe.get_doc("Water", self.water_connection)
		# connection address
		water_doc.house_no_english = self.house_no_english
		water_doc.locality_english = self.locality_english
		water_doc.zone = self.zone
		water_doc.ward = self.ward
		water_doc.colony = self.colony
		water_doc.city = self.city
		water_doc.postal_code = self.postal_code
		# correspondence address
		water_doc.same_as_connection_address=self.same_as_connection_address
		water_doc.house_no_english_corres = self.house_no_english_corres
		water_doc.locality_english_corres = self.locality_english_corres
		water_doc.zone_corres = self.zone_corres
		water_doc.ward_corres = self.ward_corres
		water_doc.colony_corres = self.colony_corres
		water_doc.city_corres = self.city_corres
		water_doc.postal_code_corres = self.postal_code_corres
		# water usage details
		water_doc.property_type = self.property_type
		water_doc.old_water_id = self.old_water_id
		water_doc.connection_type = self.connection_type
		water_doc.water_usage_type = self.water_usage_type
		water_doc.water_usage_sub_type = self.water_usage_sub_type
		water_doc.billing_type = self.billing_type
		water_doc.connection_size = self.connection_size
		water_doc.rate = self.rate
		# applicant details
		water_doc.details_of_applicant = []
		water_doc.details_of_applicant = self.details_of_applicant
		water_doc.set_onload("change_reference_document", self.name)
		water_doc.set_onload("change_reference_document_type", "Update Consumer Details")
		water_doc.save(ignore_permissions=True)
		return water_doc.name
	

	@frappe.whitelist()
	def get_water_details(self):
		water_detail = get_connections(water_connection= self.water_connection)
		if water_detail:
			water = water_detail[0]            
			if water.colony:
				colony_name = frappe.db.get_value("Colony", water.colony, "colony")
				if colony_name:
					self.set("colony_corres_name",colony_name)
			if water.property_type:
				property_name = frappe.db.get_value("Usage Type", water.property_type, "usage_type_name")
				if property_name:
					self.set("property_type_name",property_name)
				

			self.set("ulb", water.ulb,"read_only")
			self.set("house_no_english",water.house_no_english)
			self.set("locality_english",water.locality_english)
			self.set("old_water_id",water.old_water_id)
			self.set("zone", water.zone)
			self.set("ward", water.ward)
			self.set("colony", water.colony)
			self.set("colony_corres",water.colony_corres)
			self.set("city",water.city)
			self.set("postal_code",water.postal_code)
			self.set("same_as_connection_address",water.same_as_connection_address)
			self.set("house_no_english_corres",water.house_no_english_corres)
			self.set("locality_english_corres",water.locality_english_corres)
			self.set("ward_corres",water.ward_corres)
			self.set("zone_corres",water.zone_corres)
			self.set("city_corres",water.city_corres)
			self.set("postal_code_corres",water.postal_code_corres)
			self.set("property_type",water.property_type)
			self.set("connection_type", water.connection_type)
			self.set("water_usage_type", water.water_usage_type)
			self.set("water_usage_sub_type", water.water_usage_sub_type)
			self.set("connection_size", water.connection_size)
			self.set("rate",water.rate)
			self.set("billing_type", water.billing_type)
			if water.get("details_of_applicant"):
				water_owner = water.details_of_applicant[0]
				masked_data = get_masked_data({
                    "mobile_number": water_owner.mobile_number,
                    "email_id": water_owner.email_id,
                    "samagra_id": water_owner.samagra_id,
                    "aadhar_number": water_owner.aadhar_number
                })
				child_row = self.append("details_of_applicant", {})
				child_row.applicant_name_english=water_owner.applicant_name_english
				child_row.applicant_name_hindi=water_owner.applicant_name_hindi
				child_row.father_husband_name_english=water_owner.father_husband_name_english
				child_row.father_husband_name_hindi=water_owner.father_husband_name_hindi
				child_row.relation=water_owner.relation
				child_row.mobile_number=water_owner.mobile_number
				child_row.email_id=water_owner.email_id
				child_row.samagra_id=masked_data.get("samagra_id", "")
				child_row.aadhar_number=masked_data.get("aadhar_number", "")
               