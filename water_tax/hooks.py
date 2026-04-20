app_name = "water_tax"
app_title = "Water Tax"
app_publisher = "SRIT"
app_description = "Water Tax Development"
app_email = "info@sritindia.com"
app_license = "mit"
# required_apps = []

# Includes in <head>
# ------------------

# include js, css files in header of desk.html
# app_include_css = "/assets/water_tax/css/water_tax.css"
# app_include_js = "/assets/water_tax/js/water_tax.js"
app_include_js = "/assets/water_tax/js/common_filter.js"
app_include_js = "/assets/water_tax/js/excel.js"
app_include_js = "/assets/water_tax/js/event_listner.js"
app_include_js = ["water_tax.bundle.js"]

# include js, css files in header of web template
# web_include_css = "/assets/water_tax/css/water_tax.css"
# web_include_js = "/assets/water_tax/js/water_tax.js"

# include custom scss in every website theme (without file extension ".scss")
# website_theme_scss = "water_tax/public/scss/website"

# include js, css files in header of web form
# webform_include_js = {"doctype": "public/js/doctype.js"}
# webform_include_css = {"doctype": "public/css/doctype.css"}

# include js in page
# page_js = {"page" : "public/js/file.js"}

# include js in doctype views
# doctype_js = {"doctype" : "public/js/doctype.js"}
# doctype_list_js = {"doctype" : "public/js/doctype_list.js"}
# doctype_tree_js = {"doctype" : "public/js/doctype_tree.js"}
# doctype_calendar_js = {"doctype" : "public/js/doctype_calendar.js"}

# Svg Icons
# ------------------
# include app icons in desk
# app_include_icons = "water_tax/public/icons.svg"

# Home Pages
# ----------

# application home page (will override Website Settings)
# home_page = "login"

# website user home page (by Role)
# role_home_page = {
# 	"Role": "home_page"
# }

# Generators
# ----------

# automatically create page for each record of this doctype
# website_generators = ["Web Page"]

# Jinja
# ----------

# add methods and filters to jinja environment
# jinja = {
# 	"methods": "water_tax.utils.jinja_methods",
# 	"filters": "water_tax.utils.jinja_filters"
# }

# Installation
# ------------

# before_install = "water_tax.install.before_install"
# after_install = "water_tax.install.after_install"

# Uninstallation
# ------------

# before_uninstall = "water_tax.uninstall.before_uninstall"
# after_uninstall = "water_tax.uninstall.after_uninstall"

# Integration Setup
# ------------------
# To set up dependencies/integrations with other apps
# Name of the app being installed is passed as an argument

# before_app_install = "water_tax.utils.before_app_install"
# after_app_install = "water_tax.utils.after_app_install"

# Integration Cleanup
# -------------------
# To clean up dependencies/integrations with other apps
# Name of the app being uninstalled is passed as an argument

# before_app_uninstall = "water_tax.utils.before_app_uninstall"
# after_app_uninstall = "water_tax.utils.after_app_uninstall"

# Desk Notifications
# ------------------
# See frappe.core.notifications.get_notification_config

# notification_config = "water_tax.notifications.get_notification_config"

# Permissions
# -----------
# Permissions evaluated in scripted ways

# permission_query_conditions = {
# 	"Event": "frappe.desk.doctype.event.event.get_permission_query_conditions",
# }
#
# has_permission = {
# 	"Event": "frappe.desk.doctype.event.event.has_permission",
# }

# DocType Class
# ---------------
# Override standard doctype classes

# override_doctype_class = {
# 	"ToDo": "custom_app.overrides.CustomToDo"
# }

# Document Events
# ---------------
# Hook on document methods and events

# doc_events = {
# 	"*": {
# 		"on_update": "method",
# 		"on_cancel": "method",
# 		"on_trash": "method"
# 	}
# }

# Scheduled Tasks
# ---------------

scheduler_events = {
    "daily_long": ["water_tax.water_tax.page.water_day_closure.water_day_closure.set_automatic_day_closure"],
    # this is for running the demand billing automation, comment/uncomment as needed
    "cron": {
        "30 0 1 * *": [
            "water_tax.water_tax.doctype.water_procedure.water_procedure._run_water_demand_procedure",
        ]
    }
}

# Testing
# -------

# before_tests = "water_tax.install.before_tests"

# Overriding Methods
# ------------------------------
#
# override_whitelisted_methods = {
# 	"frappe.desk.doctype.event.event.get_events": "water_tax.event.get_events"
# }
#
# each overriding function accepts a `data` argument;
# generated from the base implementation of the doctype dashboard,
# along with any modifications made in other Frappe apps
# override_doctype_dashboards = {
# 	"Task": "water_tax.task.get_dashboard_data"
# }

# exempt linked doctypes from being automatically cancelled
#
# auto_cancel_exempted_doctypes = ["Auto Repeat"]

# Ignore links to specified DocTypes when deleting documents
# -----------------------------------------------------------

# ignore_links_on_delete = ["Communication", "ToDo"]

# Request Events
# ----------------
# before_request = ["water_tax.utils.before_request"]
# after_request = ["water_tax.utils.after_request"]

# Job Events
# ----------
# before_job = ["water_tax.utils.before_job"]
# after_job = ["water_tax.utils.after_job"]

# User Data Protection
# --------------------

# user_data_fields = [
# 	{
# 		"doctype": "{doctype_1}",
# 		"filter_by": "{filter_by}",
# 		"redact_fields": ["{field_1}", "{field_2}"],
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_2}",
# 		"filter_by": "{filter_by}",
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_3}",
# 		"strict": False,
# 	},
# 	{
# 		"doctype": "{doctype_4}"
# 	}
# ]

# Authentication and authorization
# --------------------------------

# auth_hooks = [
# 	"water_tax.auth.validate"
# ]

# Automatically update python controller files with type annotations for this app.
# export_python_type_annotations = True

# default_log_clearing_doctypes = {
# 	"Logging DocType Name": 30  # days to retain logs
# }

fixtures = [ 
    {
        "doctype": "Role",
        "filters": [
            [
                "name",
                "in",
                [
                    "Water Application Reviewer",
                    "Water Application Creator",
                    "Water Application Approver L1",
                    "Water Application Approver L2",
                    "Water Application Approver",
                ],
            ]
        ],
    },
    {
        "doctype": "Workflow",
        "filters": [
            [
                "document_type",
                "in",
                [
                    "Water Disconnection",
                    "Water Connection",
                    "Water Charges Apply for NOC",
                    "Water Reconnection",
                    "Water Missing Connection Creation"
                ],
            ]
        ],
    },
    {
        "doctype": "Workflow State",
        "filters": [
            [
                "name",
                "in",
                [
                    "Document Verified",
                    "Inspection Done/Demand Generated",
                    "Payment Collected",
                    "Returned",
                    "Returned L2",
                    "Payment Approval"
                ],
            ]
        ],
    },
]

# after_migrate = ["water_tax.migrate.after_migrate"]
