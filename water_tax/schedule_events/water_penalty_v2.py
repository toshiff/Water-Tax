import frappe
from water_tax.api.tax_calculation import settle_water_demand
from erpnext.accounts.utils import get_fiscal_year
from frappe import _
from frappe.utils import cstr, cint, flt, today
from water_tax.utils.common_utils import water_error_log
from water_tax.utils.common_utils import water_error_log, get_demand_table_name


class PenaltyManager:
    def __init__(
        self,
        ulb_settings,
        penalty_details,
        demand_doc,
        month=None,
        date=None,
        fiscal_year=None,
        penalty_calculator=False,
    ):
        self.ulb_settings = ulb_settings
        self.penalty_details = penalty_details
        self.demand_doc = demand_doc
        self.month = month
        self.date = date
        self.fiscal_year = fiscal_year
        self.water_demand_table_name = get_demand_table_name(self.ulb_settings.name)
        self.penalty_calculator = penalty_calculator
        self.penalty_amount = 0

    def create_penalty_entry(self):
        if self._penalty_exists():
            if self.penalty_calculator:
                frappe.throw(_("Penalty already exists for this month and year"))
            return
        penalty_type = self.penalty_details.get("penalty_type")

        if penalty_type == "Simple":
            self._handle_one_time_penalty()
        elif penalty_type == "Repeat":
            self._handle_repetitive_penalty()
        elif penalty_type == "Cumulative":
            self._handle_cumulative_penalty()

    def create_penalty_entry_per_day(self):
        if self._penalty_exists_per_day(for_today=True):
            return
        penalty_type = self.penalty_details.get("penalty_type")
        if penalty_type == "Per Day":
            self._handle_per_day_penalty()

    def _penalty_exists_per_day(self, for_today=False):

        filters = [
            [self.water_demand_table_name, "ulb", "=", self.ulb],
            [self.water_demand_table_name, "type", "=", "PENALTY"],
            [self.water_demand_table_name, "water_id", "=", self.demand_doc.water_id],
        ]
        filters.append([self.water_demand_table_name, "cancelled", "=", 0])
        # If checking for Per Day penalty, add the date filter for today
        if for_today:
            filters.append([self.water_demand_table_name, "posting_date", "=", today()])

        return (
            len(
                frappe.get_all(
                    self.water_demand_table_name, filters=filters, fields=["name"]
                )
            )
            >= 1
        )

    def _penalty_exists(self, for_today=False):
        filters = [
            [self.water_demand_table_name, "ulb", "=", self.ulb_settings.name],
            [self.water_demand_table_name, "type", "=", "PENALTY"],
            [self.water_demand_table_name, "water_id", "=", self.demand_doc.water_id],
        ]
        filters.append([self.water_demand_table_name, "month", "=", self.month])
        filters.append(
            [self.water_demand_table_name, "assessment_year", "=", self.fiscal_year]
        )
        filters.append([self.water_demand_table_name, "cancelled", "=", 0])
        if for_today:
            filters.append([self.water_demand_table_name, "posting_date", "=", today()])
        penalty_demands = frappe.get_all(
            self.water_demand_table_name, filters=filters, fields=["name"]
        )
        return len(penalty_demands) >= 1

    def _handle_one_time_penalty(self):
        penalty_amount = self._calculate_penalty(
            self.penalty_details, total_due_amount=self.demand_doc.amount
        )
        if self.penalty_calculator:
            self.penalty_amount = penalty_amount
            return
        if penalty_amount > 0:
            self._create_penalty_demand(penalty_amount)

    def _handle_repetitive_penalty(self):
        water_penalty = self.penalty_details.get("value")
        if water_penalty:
            number_of_months, total_due_amount = self._aggregate_overdue_fees()
            penalty_amount = self._calculate_penalty(
                self.penalty_details, number_of_months, total_due_amount
            )
            if self.penalty_calculator:
                self.penalty_amount = penalty_amount
                return
            if penalty_amount > 0:
                self._create_penalty_demand(penalty_amount)
        else:
            if self.penalty_calculator:
                frappe.throw(_("Penalty value is missing"))

    def _handle_cumulative_penalty(self):
        water_penalty = self.penalty_details
        if water_penalty:
            fees_type = True
            if water_penalty.get("based_on") == "Total":
                fees_type = False
            number_of_months, total_due_amount = self._aggregate_overdue_fees(
                fees_type=fees_type
            )
            penalty_amount = self._calculate_penalty(
                self.penalty_details, number_of_months, total_due_amount
            )
            if self.penalty_calculator:
                self.penalty_amount = penalty_amount
                return
            if penalty_amount > 0:
                self._create_penalty_demand(penalty_amount)

    def _handle_per_day_penalty(self):
        # Check if today's penalty already exists
        if not self._penalty_exists(for_today=True):
            water_penalty = self.penalty_details
            if water_penalty:
                number_of_months, total_due_amount = self._aggregate_overdue_fees()
                penalty_amount = self._calculate_penalty(
                    self.penalty_details, number_of_months, total_due_amount
                )
                if self.penalty_calculator:
                    self.penalty_amount = penalty_amount
                    return
                if penalty_amount > 0:
                    self._create_penalty_demand(penalty_amount)

    def _calculate_penalty(
        self, penalty_details, number_of_months=1, total_due_amount=0
    ):
        penalty_amount = 0
        if total_due_amount > 0:
            if penalty_details.get("calculation_type") == "Percentage":
                penalty_amount = (total_due_amount * penalty_details.get("value")) / 100
                return penalty_amount
            elif penalty_details.get("calculation_type") == "Fixed":
                penalty_amount = penalty_details.get("value") * flt(number_of_months)
                return penalty_amount
        return penalty_amount

    def _create_penalty_demand(self, amt):
        demand_doc = frappe.get_doc(
            {
                "doctype": self.water_demand_table_name,
                "ulb": self.demand_doc.get("ulb"),
                "water_id": self.demand_doc.get("water_id"),
                "posting_date": self.date,
                "due_date": "2099-01-01",
                "zone": self.demand_doc.get("zone"),
                "ward": self.demand_doc.get("ward"),
                "type": "Penalty",
                "tax_type": "LT",
                "amount": amt,
                "assessment_year": self.fiscal_year,
                "month": self.month,
                "reason": "Automated",
                "is_system_generated": 1,
            }
        )

        demand_doc.flags.ignore_links = True
        demand_doc.save(ignore_permissions=True)
        return demand_doc.name

    def _aggregate_overdue_fees(self, fees_type=True):
        include_assessment_year = (
            cint(self.ulb_settings.get("include_previous_year_arrears_in_penalty")) == 0
        )

        fees_type_condition = " AND type = %s" if fees_type else ""
        assessment_year_condition = (
            " AND assessment_year = %s" if include_assessment_year else ""
        )

        query = f"""
            SELECT COUNT(DISTINCT month) AS unique_month_count, 
                SUM(amount) AS total_outstanding_fees
            FROM `tab{self.water_demand_table_name}`
            WHERE water_id = %s 
            AND amount > 0 
            AND (due_date < %s OR due_date = '0000-00-00' OR due_date = '2099-01-01' OR due_date = '01-01-2099' OR due_date IS NULL)
            AND cleared = 0 
            AND cancelled = 0
            {assessment_year_condition}
            {fees_type_condition}
        """
        params = [self.demand_doc.water_id, self.date]
        if include_assessment_year:
            params.append(self.fiscal_year)
        if fees_type:
            params.append("Fees")
        result = frappe.db.sql(query, tuple(params), as_dict=True)

        unique_month_count = result[0].unique_month_count if result else 0
        total_outstanding_fees = (
            result[0].total_outstanding_fees
            if result and result[0].total_outstanding_fees
            else 0
        )

        return unique_month_count, total_outstanding_fees


def apply_water_penalty(ulb=None, month=None, year=None, date=None):
    penalty_details = get_penalty_configuration(ulb, date)
    if not penalty_details:
        frappe.throw(_("Penalty configuration missing"))


def process_water(
    waters,
    ulb_name,
    fiscal_year,
    month,
    date,
    ref_document,
    job_doc=None,
    penalty_calculator=False,
):
    penalty_done, penalty_pending = 0, 0

    ulb_settings = frappe.get_doc("Water ULB Mapping", ulb_name)
    for row in waters:
        try:
            if not row.get("water_usage_type"):
                frappe.throw(f"{row.water_id} does not have water usage type")
            penalty_details = get_penalty_configuration(
                ulb_name, row.get("water_usage_type"), date
            )
            if not penalty_details:
                frappe.throw(f"{row.water_usage_type} rate missing in configuration")
            penalty_type = penalty_details.get("penalty_type")
            penalty_manager = PenaltyManager(
                ulb_settings,
                penalty_details,
                row,
                month=month,
                date=date,
                fiscal_year=fiscal_year,
                penalty_calculator=penalty_calculator,
            )
            if frappe.db.exists("Water", row.get("water_id")):
                if penalty_type == "Per Day":
                    penalty_manager.create_penalty_entry_per_day()
                else:
                    penalty_manager.create_penalty_entry()

                penalty_done += 1

                # Trigger cleaning after penalty entry is created
                if penalty_calculator:
                    return penalty_manager.penalty_amount
                settle_water_demand(row.water_id)
            else:
                frappe.throw("Water id does not exists")
        except Exception as e:
            create_penalty_status_log_for_demand_generation(
                row,
                month,
                date,
                fiscal_year,
                error="Water Penalty Generation",
                traceback=frappe.get_traceback(),
                ref_document=ref_document,
            )
            penalty_pending += 1
    job_doc.penalty_done = penalty_done
    job_doc.penalty_pending = penalty_pending
    job_doc.status = "Completed"
    job_doc.save()
    return penalty_done, penalty_pending


def create_penalty_manually(
    ulb=None, date=None, month=None, penalty_document_no=None, fiscal_year=None
):
    try:
        if not fiscal_year:
            fiscal_year = get_fiscal_year(date, as_dict=True).name

        def fetch_waters_demands(month, date, fiscal_year):
            water_demand_table_name = get_demand_table_name(ulb)
            query = f"""
				SELECT 
					wd.water_id,
					wd.ulb,
					wd.month,
					wd.assessment_year,
					w.water_usage_type,
					wd.zone,
					wd.ward,
					SUM(wd.amount) AS amount
				FROM `tab{water_demand_table_name}` wd
				JOIN `tabWater` w ON w.name = wd.water_id
				WHERE wd.ulb = %s 
					AND wd.amount > 0 
					AND wd.due_date < %s 
					AND wd.month = %s
					AND wd.cleared = 0 
					AND wd.cancelled = 0
					AND wd.assessment_year = %s
					AND wd.type = 'Fees'
				GROUP BY wd.type, wd.water_id
			"""

            demand_details = frappe.db.sql(
                query, (ulb, date, month, fiscal_year), as_dict=True
            )
            return demand_details

        def fetch_waters():
            query = f"""
				SELECT 
					w.name as 'water_id',
					w.ulb as 'ulb',
					w.water_usage_type,
					w.zone,
					w.ward
				FROM `tabWater` as w WHERE w.ulb = %s 
			"""

            water_ids = frappe.db.sql(query, ulb, as_dict=True)
            return water_ids

        penalty_details = get_penalty_configuration(ulb)
        if not penalty_details:
            frappe.throw("ULB Penalty Configuration missing")
        penalty_type = penalty_details.get("penalty_type")
        if penalty_type == "Simple":
            waters = fetch_waters_demands(month, date, fiscal_year)
        else:
            waters = fetch_waters()
        if penalty_document_no:
            frappe.db.set_value(
                "Demand Penalty ULB Wise",
                penalty_document_no,
                "total_consumer",
                len(waters),
            )
        batch_size = 1000
        for i in range(0, len(waters), batch_size):
            batch = waters[i : i + batch_size]
            job_name = f"Water Penalty Processing - {ulb} - {month} - {len(batch)}"
            job_doc = create_job_log(job_name, penalty_document_no, ulb)
            frappe.enqueue(
                "water_tax.schedule_events.water_penalty_v2.process_water",
                queue="long",
                timeout=4500,  # timeout in seconds (25 min), adjust based on expected runtime
                job_name=job_name,
                waters=batch,
                ulb_name=ulb,
                fiscal_year=fiscal_year,
                month=month,
                date=date,
                ref_document=penalty_document_no,
                job_doc=job_doc,
            )

    except Exception as e:
        water_error_log(
            "create_penalty",
            ulb=ulb,
            reference_name=penalty_document_no,
            error=frappe.get_traceback(),
        )


def create_job_log(job_name, penalty_document_no, ulb):
    return frappe.get_doc(
        dict(
            doctype="Water Penalty Job Log",
            job_name=job_name,
            ulb=ulb,
            demand_billing_document=penalty_document_no,
            status="Pending",
        )
    ).insert(ignore_permissions=True)


def get_previous_month(month):
    return 12 if cint(month) == 1 else cint(month) - 1


def get_penalty_configuration(ulb=None, usage_type=None, date=None):
    filters = []
    if ulb:
        filters.append(["parent", "=", ulb])
    if date:
        filters.append(["start_date", "<=", date])
        filters.append(["end_date", ">=", date])
    if usage_type:
        filters.append(["usage_type", "=", usage_type])

    results = frappe.get_all(
        "Water Penatly Rate",
        filters=filters,
        fields=[
            "parent",
            "usage_type",
            "penalty_type",
            "calculation_type",
            "value",
            "start_date",
            "end_date",
            "based_on",
        ],
    )
    if len(results) >= 1:
        return results[0]
    else:
        return False


def create_penalty_status_log_for_demand_generation(
    demand_doc, month, date, fiscal_year, error="", traceback="", ref_document=None
):
    water_penalty_status = frappe.get_doc(
        {
            "doctype": "Water Penalty Log",
            "status": "Failed",
            "error": None,
            "traceback": None,
            "water_id": demand_doc.water_id,
            "demand_id": None,
            "month": month,
            "posting_date": date,
            "fiscal_year": fiscal_year,
            "ref_document": ref_document,
        }
    )
    water_penalty_status.error = error
    water_penalty_status.traceback = traceback
    water_penalty_status.save(ignore_permissions=True)


@frappe.whitelist()
def penalty_calculator(
    ulb=None,
    water=None,
    date=None,
    month=None,
    penalty_document_no=None,
    fiscal_year=None,
):
    try:
        if not fiscal_year:
            fiscal_year = get_fiscal_year(date, as_dict=True).name

        def fetch_waters_demands(month, date, fiscal_year):
            water_demand_table_name = get_demand_table_name(ulb)
            query = f"""
				SELECT 
					wd.water_id,
					wd.ulb,
					wd.month,
					wd.assessment_year,
					w.water_usage_type,
					wd.zone,
					wd.ward,
					SUM(wd.amount) AS amount
				FROM `tab{water_demand_table_name}` wd
				JOIN `tabWater` w ON w.name = wd.water_id
				WHERE wd.ulb = %s 
					AND wd.amount > 0 
					AND wd.due_date < %s 
					AND wd.month = %s
					AND wd.cleared = 0 
					AND wd.cancelled = 0
					AND wd.assessment_year = %s
					AND wd.type = 'Fees'
                    AND wd.water_id = %s
				GROUP BY wd.type, wd.water_id
			"""

            demand_details = frappe.db.sql(
                query, (ulb, date, month, fiscal_year, water), as_dict=True
            )
            return demand_details

        def fetch_waters():
            query = f"""
				SELECT 
					w.name as 'water_id',
					w.ulb as 'ulb',
					w.water_usage_type,
					w.zone,
					w.ward
				FROM `tabWater` as w WHERE w.ulb = %s and w.name=%s
			"""

            water_ids = frappe.db.sql(query, (ulb, water), as_dict=True)
            return water_ids

        penalty_details = get_penalty_configuration(ulb)
        if not penalty_details:
            frappe.throw("ULB Penalty Configuration missing")
        penalty_type = penalty_details.get("penalty_type")
        if penalty_type == "Simple":
            waters = fetch_waters_demands(month, date, fiscal_year)
        else:
            waters = fetch_waters()
        amount = process_water(
            waters=waters,
            ulb_name=ulb,
            fiscal_year=fiscal_year,
            month=month,
            date=date,
            ref_document=penalty_document_no,
            penalty_calculator=True,
        )
        return amount

    except Exception as e:
        water_error_log(
            "create_penalty",
            ulb=ulb,
            reference_name=penalty_document_no,
            error=frappe.get_traceback(),
        )
