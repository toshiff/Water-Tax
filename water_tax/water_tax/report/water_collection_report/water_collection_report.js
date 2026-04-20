// Copyright (c) 2024, SRIT and contributors
// For license information, please see license.txt

frappe.query_reports["Water Collection Report"] = {
	"filters": [
		{
			fieldname: "from_date",
			reqd: 1,
			label: __("From Date"),
			fieldtype: "Date",
			default: frappe.datetime.add_months(frappe.datetime.get_today(), -1),
		},
		{
			fieldname: "to_date",
			reqd: 1,
			default: frappe.datetime.get_today(),
			label: __("To Date"),
			fieldtype: "Date",
		},
		{
			fieldname: "credit_type",
			label: __("Mode of Payment"),
			fieldtype: "Select",
			options: "\nCash Payment\nOnline Mobile Payment\nPOS Payment\nCheque Payment",
		},
		{
			fieldname: "water_id",
			label: __("Water ID"),
			fieldtype: "Link",
			options: "Water Credit",
		},
	]
};
