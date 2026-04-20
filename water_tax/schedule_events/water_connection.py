import frappe
from frappe.utils import add_days, get_first_day, today, getdate, cint
from water_tax.api.tax_calculation import get_charges_data
from water_tax.utils.common_utils import (
    water_error_log,
    water_failed_demand_log,
    get_demand_table_name,
)
from water_tax.utils.meter_reading_utils import (
    get_last_meter_reading_or_initial_reading as get_current_meter_reading,
)
from water_tax.utils.water_tax_calculation import (
    water_bill_create,
    get_water_fees_amount,
)
from water_tax.api.tax_calculation import settle_water_demand
from frappe.utils import flt


class TaxCalculator:
    def __init__(
        self, ulb_list=[], month_date=None, month=None, year=None, reference=None
    ) -> None:
        self.today_date = month_date if month_date else getdate(today())
        self.month = month
        self.year = year
        self.ulb_list = ulb_list
        self.ulb = ulb_list[0]
        self.ulb_map_doc = {}
        self.total_consumer = 0
        self.reference = reference

        self.water_demand_table_name = get_demand_table_name(self.ulb)
        self.check_ulb_billing_cycle()

    def check_ulb_billing_cycle(self):
        billing_cycles = {
            "Bi-Monthly": [2, 4, 6, 8, 10, 12],  # Bi-monthly months
            "Quarterly": [4, 7, 10, 1],  # Quarterly months
            "Yearly": [4],  # Yearly billing in April
            "Monthly": [
                1,
                2,
                3,
                4,
                5,
                6,
                7,
                8,
                9,
                10,
                11,
                12,
            ],  # Monthly for all months
        }

        billing_cycle_wise_multiplier = self.get_fees_multiplier()

        filters_water = {}
        filters_ulb = {}

        if len(self.ulb_list):
            filters_water["ulb"] = ["in", self.ulb_list]
            filters_ulb["name"] = ["in", self.ulb_list]

        ulb_mappings = frappe.get_all(
            "Water ULB Mapping",
            fields=["name", "billing_period", "billing_due_date"],
            filters=filters_ulb,
        )
        filters_water["disconnect"] = ["!=", 1]

        for ulb in ulb_mappings:
            self.ulb_map_doc[ulb.name] = ulb
        self.process_water_connections(filters_water)

    def process_water_connections(self, filters_water):
        # Fetch all water connections for the given ULB
        water_connection = batch_process(batch_size=2500, filters_water=filters_water)
        self.total_consumer = len(water_connection)

        posting_date = add_days(
            get_first_day(self.today_date, d_months=0, as_str=1), -1
        )
        due_date = add_days(
            posting_date,
            cint(self.ulb_map_doc[self.ulb].get("billing_due_date")),
        )
        batch_size = 1500
        for i in range(0, len(water_connection), batch_size):
            batch = water_connection[i : i + batch_size]
            frappe.enqueue(
                self._initiate_demand_and_bill_creation,
                water_batch=batch,
                posting_date=posting_date,
                due_date=due_date,
                timeout=10000,
                queue="long",
            )
            # self._initiate_demand_and_bill_creation(batch, posting_date, due_date)

    def _initiate_demand_and_bill_creation(
        self, water_batch, posting_date, due_date
    ):
        for conn in water_batch:
            try:
                if not frappe.db.exists(
                    self.water_demand_table_name,
                    {
                        "ulb": conn.ulb,
                        "water_id": conn.name,
                        "month": self.month,
                        "assessment_year": self.year,
                        "is_system_generated": 1,
                    },
                ):
                    fees = get_water_fees_amount(
                        conn, posting_date, self.month, self.year
                    )
                    if conn.billing_type == "Metered":
                        if fees > 0:
                            self.create_demand(
                                conn,
                                fees,
                                posting_date,
                                due_date,
                            )
                    elif flt(fees) > 0:
                        self.create_demand(
                            conn,
                            fees,
                            posting_date,
                            due_date,
                        )
                    else:
                        water_failed_demand_log(
                            {
                                "ulb": conn.ulb,
                                "water_id": conn.name,
                                "type": "Fees",
                                "reference_name": self.reference,
                                "posting_date": posting_date,
                                "month": self.month,
                                "fiscal_error": self.year,
                                "status": "Failed",
                                "error": "Zero fees",
                                "traceback": "Zero fees: Configuration not found",
                            }
                        )
                self.create_water_bills(posting_date, due_date, conn)
            except Exception as e:
                water_error_log(
                    "_initiate_demand_creation",
                    frappe.get_traceback(),
                    conn.name,
                    conn.ulb,
                    self.reference,
                )
    
    def create_water_bills(self, posting_date, due_date, conn):
        create_water_bill_in_demand_job = frappe.db.get_value(
            "Water Admin Settings",
            "Water Admin Settings",
            "create_water_bill_in_demand_job",
        )
        if cint(create_water_bill_in_demand_job) == 1:
            try:
                wb = water_bill_create(
                    conn, posting_date, due_date, self.month, self.year, 1
                )
            except Exception as e:
                water_error_log(
                    "create_water_bills",
                    frappe.get_traceback(),
                    conn.name,
                    conn.ulb,
                    self.reference,
                )

    def create_demand(self, conn, total_fees, posting_date, due_date):
        try:
            demand_doc = frappe.get_doc(
                {
                    "doctype": self.water_demand_table_name,
                    "ulb": conn.ulb,
                    "water_id": conn.name,
                    "posting_date": posting_date,
                    "due_date": due_date,
                    "zone": conn.zone,
                    "ward": conn.ward,
                    "type": "Fees",
                    "tax_type": "FA",
                    "amount": total_fees,
                    "assessment_year": self.year,
                    "month": self.month,
                    "reason": "Automated",
                    "is_system_generated": 1,
                    "remark": f"Water charges, Month:{self.month} Year:{self.year}"
                }
            )
            demand_doc.flags.ignore_links = True
            demand_doc.insert(ignore_permissions=True)
            frappe.db.commit()
        except Exception as e:
            water_failed_demand_log(
                {
                    "ulb": conn.ulb,
                    "water_id": conn.name,
                    "type": "Fees",
                    "reference_name": self.reference,
                    "posting_date": posting_date,
                    "month": self.month,
                    "fiscal_error": self.year,
                    "status": "Failed",
                    "error": str(e),
                    "traceback": frappe.get_traceback(),
                }
            )

    def get_fees_multiplier(self):
        # the fess defined in configuration table is a monthly for cases like Bimonthly, quaterly. we have to work on this, if data rate is flat monthly
        return {
            "Bi-Monthly": 2,  # Bi-monthly months
            "Quarterly": 4,  # Quarterly months
            "Yearly": 12,  # Yearly billing in April
            "Monthly": 1,  # Monthly for all months
        }


@frappe.whitelist()
def calculate_bill_logs():
    TaxCalculator()


@frappe.whitelist()
def calculate_bill_logs_on_ulbs(ulb_list, date, month=None, year=None, reference=None):
    tax_obj = TaxCalculator(ulb_list, date, month, year, reference)
    return {
        "total_consumer": tax_obj.total_consumer,
    }


def batch_process(batch_size=2500, filters_water={}):
    # Fetch all the data at once
    data = frappe.get_all(
        "Water",
        filters=filters_water,
        fields=[
            "name",
            "billing_type",
            "connection_size",
            "connection_type",
            "water_usage_sub_type",
            "water_usage_type",
            "ulb",
            "connection_size",
            "zone",
            "ward",
            "serial_number",
            "house_no_english",
            "locality_english",
            "city",
            "postal_code",
            "colony",
            "old_water_id"
        ],
    )
    return data
