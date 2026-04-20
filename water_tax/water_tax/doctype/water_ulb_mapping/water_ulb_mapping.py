# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document

class WaterULBMapping(Document):
	def validate(self):
		duplicates = self.validate_exact_duplicates()
		wrong_and_duplicates = self.validate_penalty_table()
		msg= ''
		if len(duplicates):
			msg = _("Duplicates Found for Water Rate Config mapping: ")
			for duplicate in duplicates:
				msg += _(f"Row ({duplicate[0]}, {duplicate[1]})  ") 

		if len(wrong_and_duplicates.duplicates):
			msg += "<br>"
			msg += _("Duplicates Found for Water Penalty Configuration: ")
			for duplicate in wrong_and_duplicates.duplicates:
				msg += _(f"Row ({duplicate[0]}, {duplicate[1]})  ") 

		if len(wrong_and_duplicates.wrong_config):
			msg += "<br>"
			for wrong_config in wrong_and_duplicates.wrong_config:
				msg += _(f"Row {wrong_config.get('idx')}: {wrong_config.get('message')}")

		if msg:
			frappe.throw(msg)

	def validate_exact_duplicates(self):
		duplicates = []  

		for index, record in enumerate(self.water_rate_config_mapping): 
			for idx in range(index + 1, len(self.water_rate_config_mapping)):
				
				if (record.usage_type == self.water_rate_config_mapping[idx].usage_type and 
					record.water_sub_usage_type == self.water_rate_config_mapping[idx].water_sub_usage_type and 
					record.connection_size == self.water_rate_config_mapping[idx].connection_size and
					record.billing_type == self.water_rate_config_mapping[idx].billing_type and 
					record.connection_type == self.water_rate_config_mapping[idx].connection_type and
					record.serial_number == self.water_rate_config_mapping[idx].serial_number and
					record.type == self.water_rate_config_mapping[idx].type):
					
					duplicates.append([record.idx, self.water_rate_config_mapping[idx].idx])

		return duplicates
	
	def validate_penalty_table(self):
		duplicates =[]
		wrong_config = []
		msg_cumulative = _("Penalty Type Cumulative Cannot be Fixed")
		msg_repeat = _("Penalty Type Repeat Cannot be Percentage")
		msg_based_on_cumulative = _('Only Penalty Type Cumulative can be Based on "Total(Fees and Penalty)"')

		for index, record in enumerate(self.water_penalty_configuration): 
			if record.penalty_type != "Cumulative" and record.based_on == "Total":
				wrong_config.append({"idx": record.idx, "message": msg_based_on_cumulative})

			if record.penalty_type == "Cumulative" and  record.calculation_type == "Fixed":
				wrong_config.append({"idx": record.idx, "message": msg_cumulative})

			if record.penalty_type == "Repeat" and  record.calculation_type == "Percentage":
				wrong_config.append({"idx": record.idx, "message": msg_repeat})

			for idx in range(index + 1, len(self.water_penalty_configuration)):

				if record.usage_type == self.water_penalty_configuration[idx].usage_type:
					duplicates.append([record.idx, self.water_penalty_configuration[idx].idx])

		return frappe._dict({
			"wrong_config": wrong_config,
			"duplicates": duplicates
		})
