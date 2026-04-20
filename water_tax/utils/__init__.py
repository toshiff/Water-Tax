import frappe
from property_tax.utils.common import default_logged_in_user_permissions
from frappe.utils import flt, cint
from water_tax.utils.water_tax_calculation import get_tax_amount_v2, get_period_months, get_current_month_and_fiscal_year
from water_tax.utils.common_utils import get_demand_table_name
from water_tax.constants.message import MESSAGE
from datetime import datetime
from calendar import monthrange
from erpnext.accounts.utils import get_fiscal_year

@frappe.whitelist()
def get_user_ulb_permissions(user=None):
    """
    Fetch ULB permissions for the given user.
    """
    if not user:
        user = frappe.session.user

    user_permissions = default_logged_in_user_permissions(user=user)

    ulb_list = user_permissions.get("ulb_list", [])
    zone_list = user_permissions.get("zone_list", [])
    ward_list = user_permissions.get("ward_list", [])

    return {"ulb_list": ulb_list, "zone_list": zone_list, "ward_list": ward_list}


@frappe.whitelist()
def get_data_bill_print_v2(
    page=1,
    page_size=10,
    from_amount=0,
    to_amount=0,
    update_all=False,
    **kwargs,
):
    """
    Fetches bulk water bill data with demand, arrears, and cleared amounts.
    Ending Index: Handles Custom pagination for From and To amount Filters, if applicable.
    """
    from_amount = float(from_amount)
    to_amount = float(to_amount)
    if not kwargs.get("ulb"):
        frappe.throw(MESSAGE.get("ULB_MANDATORY"))
    if not kwargs.get("month"):
        frappe.throw(MESSAGE.get("MONTH_MANDATORY"))
    if not kwargs.get("assessment_year"):
        frappe.throw(MESSAGE.get("YEAR_MANDATORY"))
    try:
        applied_filters = preprocess_filters(kwargs)
        if applied_filters.get("bills"):
            bills = applied_filters.get("bills")
        else:
            _update_all = False
            custom_page = None
            custom_page_size = None
            if from_amount or to_amount:
                _update_all = True
                custom_page = page
                custom_page_size = page_size

            applied_filters["reversed"] = 0
            bills = fetch_bills(
                applied_filters, page, page_size, update_all=_update_all
            )
        if not bills:
            return []

        # Extract unique water_ids, months, and years
        water_ids, months, years = extract_unique_bill_identifiers(bills)
        monthly_amount_map = {}
        arrear_setting = (
            frappe.db.get_value(
                "Water Admin Settings",
                "Water Admin Settings",
                "bill_print_from_mis_summary",
            )
            or False
        )
        arrears_map = {}
        demand_map = {}
        if update_all == True:
            arrears_map = fetch_arrears_data(water_ids, applied_filters, arrear_setting)
            demand_map = fetch_demand_data(water_ids, months, years)

        # Update bills with calculated amounts
        filtered_bills = update_bills_with_demand(
            bills,
            arrears_map,
            demand_map,
            monthly_amount_map,
            from_amount=from_amount,
            to_amount=to_amount,
            custom_page=custom_page,
            custom_page_size=custom_page_size,
            update_all=update_all,
            applied_filters=applied_filters,
            arrear_setting=arrear_setting,
        )
        return filtered_bills
    except Exception as e:
        frappe.log_error(title="Bill Generation", message=frappe.get_traceback())
        frappe.throw("Error in bill generation")


def get_monthly_amount_map(ulb, month, assessment_year):

    year = int(assessment_year.split("-")[0])
    last_day = monthrange(year, int(month))[1]
    end_of_month_date = datetime(year, int(month), last_day).date()

    ulb_doc = frappe.get_doc("Water ULB Mapping", ulb)
    rate_details = {}

    for row in ulb_doc.get("water_rate_config_mapping"):
        if row.start_date <= end_of_month_date <= row.end_date:
            key = (
                row.usage_type,
                row.water_sub_usage_type,
                row.connection_size,
                row.connection_type,
                row.billing_type,
            )
            rate_details[key] = row.get("fixed_value")

    return rate_details


def preprocess_filters(kwargs):
    """Cleans up and processes input filters. Only water_id is used as filter condition."""
    applied_filters = frappe.parse_json(kwargs)
    applied_filters.pop("cmd", None)

    # Extract and parse water_id from applied filters
    water_id = applied_filters.get("water_id", "")
    water_ids = (
        [w.strip() for w in water_id.split(",") if w.strip()] if water_id else []
    )

    # Replace water_id with condition if any valid IDs found
    if water_ids:
        applied_filters["water_id"] = ["in", water_ids]
    else:
        applied_filters.pop("water_id", None)

    # Remove empty/falsy filter values except water_id (now a condition)
    return {
        k: v
        for k, v in applied_filters.items()
        if k == "water_id" or v not in [None, "", [], "0"]
    }


def fetch_bills(filters, page, page_size, update_all=False):
    """Fetch water bills based on filters."""
    start = None
    if page and page_size:
        page = int(page)
        page_size = int(page_size)
        start = (page - 1) * page_size

    if update_all:
        return frappe.get_all("Water Bill", filters=filters, fields=["*"])
    else:
        return frappe.get_all(
            "Water Bill",
            filters=filters,
            fields=["*"],
            limit_start=start,
            limit_page_length=page_size,
        )


def extract_unique_bill_identifiers(bills):
    """Extracts unique water IDs, months, and years from bills."""
    water_ids, months, years = set(), set(), set()

    for row in bills:
        water_ids.add(row["water_id"])
        months.add(row["month"])
        years.add(row["assessment_year"])

    return list(water_ids), list(months), list(years)


def fetch_demand_data(water_ids, months, years, ulb):
    """Fetch demand data and organize it in a dictionary."""
    water_demand_table_name = get_demand_table_name(ulb)
    demand_data = frappe.db.sql(
        """SELECT water_id, month, assessment_year, SUM(amount) AS total_amount, type 
        FROM `tab%(water_demand_table_name)s` 
        WHERE water_id IN %(water_ids)s 
        AND month IN %(months)s 
        AND assessment_year IN %(years)s
        AND cancelled = 0
        AND cleared != 1
        GROUP BY water_id, month, assessment_year, type""",
        {
            "water_demand_table_name": water_demand_table_name,
            "water_ids": water_ids,
            "months": months,
            "years": years,
        },
        as_dict=True,
    )

    return organize_demand_data(demand_data)


def fetch_demand_data_water_id_wise(water_id, month, year, ulb):
    """Fetch demand data and organize it in a dictionary."""
    water_demand_table_name = get_demand_table_name(ulb)
    query = f"""
        SELECT water_id, month, assessment_year, SUM(amount) AS total_amount, type 
        FROM `tab{water_demand_table_name}` 
        WHERE water_id="{water_id}"
        AND month in {format_sql_list(month)}
        AND assessment_year in {format_sql_list(year)} 
        AND cancelled = 0 
        AND cleared != 1
        GROUP BY water_id, month, assessment_year, type
    """

    demand_data = frappe.db.sql(
        query,
        as_dict=True,
    )
    return organize_demand_data(demand_data)

def format_sql_list(values):
    return "(" + ", ".join(f"'{v}'" for v in values) + ")"


def fetch_cleared_demand_data(water_ids, months, years, ulb):
    """Fetch cleared demand data and organize it in a dictionary."""
    water_demand_table_name = get_demand_table_name(ulb)
    clear_demand_data = frappe.db.sql(
        """SELECT water_id, month, assessment_year, SUM(amount) AS total_amount, type 
        FROM `tab%(water_demand_table_name)s`
        WHERE water_id IN %(water_ids)s 
        AND month IN %(months)s 
        AND assessment_year IN %(years)s 
        AND cancelled = 0 
        AND cleared = 1 
        GROUP BY water_id, month, assessment_year, type""",
        {
            "water_demand_table_name": water_demand_table_name,
            "water_ids": water_ids,
            "months": months,
            "years": years,
        },
        as_dict=True,
    )

    return organize_demand_data(clear_demand_data)


def organize_demand_data(demand_data):
    """Organizes demand data into a dictionary for quick lookup."""
    demand_map = {}
    for row in demand_data:
        key = (row["water_id"], row["month"], row["assessment_year"])
        if key not in demand_map:
            demand_map[key] = {}
        demand_map[key][row["type"]] = row["total_amount"]
    return demand_map

def fetch_previous_month_arrear(water_id, arrears_excluded_month, ulb, assessment_year, month):
    ulb_doc = frappe.get_doc("Water ULB Mapping", ulb)
    arrears_map = {}
    from water_tax.utils.water_tax_calculation import get_arrears_fees
    water_demand_table_name = get_demand_table_name(ulb)
    current_period_months, current_fiscal_years = get_period_months(
        month, billing_period="Monthly", current_fiscal_year=assessment_year # setting monthly because monthly is only on scope
    )
    current_assessment_year = get_fiscal_year(frappe.utils.get_datetime(), as_dict=True).name
    if cint(month)<4 and assessment_year != current_assessment_year:
        # this will handle only previous year
        current_fiscal_years.append(current_assessment_year)

    arrears_for_old_months = get_arrears_fees(
        water_id,
        arrears_excluded_month,
        current_fiscal_years,
        ulb_doc,
        water_demand_table_name
    )
    arrear_fees = arrear_penalty = 0
    for row in arrears_for_old_months:
        if row.get("type") == "Fees":
            arrear_fees += flt(row.get("total_amount"))
        if row.get("type") == "Penalty":
            arrear_penalty += flt(row.get("total_amount"))
    arrears_map[water_id] = {
        "arrear_fees": arrear_fees,
        "arrear_penalty": arrear_penalty,
    }
    return arrears_map
    

def fetch_arrears_data(water_ids, filters, arrear_mis=False):
    """Fetches arrears and organizes the data in a dictionary."""

    arrears_map = {}
    if not arrear_mis or cint(arrear_mis) == 0:
        for water_id in water_ids:
            tax_amounts, current_period_months, current_fiscal_years = (
                get_tax_amount_v2(water_id, filters.get("ulb"), only_arrear=True)
            )
            arrear_fees = arrear_penalty = 0
            for row in tax_amounts:
                if row.get("type") == "Fees":
                    arrear_fees += flt(row.get("total_amount"))
                if row.get("type") == "Penalty":
                    arrear_penalty += flt(row.get("total_amount"))
            arrears_map[water_id] = {
                "arrear_fees": arrear_fees,
                "arrear_penalty": arrear_penalty,
            }
        return arrears_map
    else:
        water_filters = [
            ["ulb", "=", filters.get("ulb")],
            ["water_id", "in", water_ids],
        ]
        data = frappe.get_all("Water MIS Summary", filters=water_filters, fields=["*"])
        for row in data:
            arrears_map[row.water_id] = row
        return arrears_map


def update_bills_with_demand(
    bills: list,
    arrears_map: dict,
    demand_map: dict,
    monthly_amount_map: dict,
    from_amount: float = 0,
    to_amount: float = 0,
    custom_page: int = None,
    custom_page_size: int = None,
    update_all=None,
    applied_filters=None,
    arrear_setting=None,
) -> list:
    """
    Updates a list of bills with demand and arrear values, and applies optional amount filtering and custom pagination.
    Supports early loop exit for performance on large datasets.

    Args:
        bills (list): List of bill dictionaries.
        arrears_map (dict): Arrear data mapped by water_id.
        demand_map (dict): Demand data mapped by (water_id, month, assessment_year).
        from_amount (float): Minimum total amount.
        to_amount (float): Maximum total amount.
        custom_page (int): Page number for pagination (1-indexed).
        custom_page_size (int): Number of items per page.

    Returns:
        list: Filtered bills based on amount and pagination.
    """
    from_amount = float(from_amount or 0)
    to_amount = float(to_amount or 0)

    filtered_bills = []

    page = int(custom_page) if custom_page else None
    page_size = int(custom_page_size) if custom_page_size else None
    start_index = (page - 1) * page_size if page and page_size else 0
    end_index = page * page_size if page and page_size else None
    is_previous_month = False
    is_future_month = False
    previous_month_arrears_map = {}

    match_count = 0  # To track how many matching bills we’ve collected
    for bill in bills:
        key = (bill["water_id"], bill["month"], bill["assessment_year"])
        if update_all:
            arrear_info = arrears_map.get(bill.get("water_id"), {})
            current_fees = demand_map.get(key, {}).get("Fees", 0)
            current_penalty = demand_map.get(key, {}).get("Penalty", 0)
            arrear_fees = arrear_info.get("arrear_fees", 0)
            arrear_penalty = arrear_info.get("arrear_penalty", 0)
        else:
            if cint(frappe.utils.get_datetime().month) <= cint(bill["month"]): # for future month billing
                is_future_month = True
                current_period_months, current_fiscal_years = get_period_months(
                    bill["month"], billing_period="Monthly", current_fiscal_year=bill["assessment_year"] # setting monthly because monthly is only on scope
                )
                bill["month"] = current_period_months
                bill["assessment_year"] = current_fiscal_years
            elif cint(frappe.utils.get_datetime().month) - 1 == cint(bill["month"]): # for current month billing
                bill["month"] = [bill["month"]]
                bill["assessment_year"] = [bill["assessment_year"]] 
            else:  # for previous month
                is_previous_month = True
                arrears_excluded_month = [str(m) for m in range(cint(bill["month"]), cint(frappe.utils.get_datetime().month) + 1)]
                previous_month_arrears_map = fetch_previous_month_arrear(
                    bill["water_id"], arrears_excluded_month,
                    bill["ulb"], bill["assessment_year"], bill["month"]
                )
                bill["month"] = [bill["month"]]
                bill["assessment_year"] = [bill["assessment_year"]]

            arrears_map = previous_month_arrears_map if is_previous_month else  fetch_arrears_data(
                [bill.get("water_id")], applied_filters, arrear_setting
            )
            arrear_info = arrears_map.get(bill.get("water_id"), {})
            demand_map = fetch_demand_data_water_id_wise(
                bill["water_id"], bill["month"], bill["assessment_year"], bill["ulb"]
            )

            current_fees = current_penalty = 0
            for month in bill["month"]:
                for year in bill["assessment_year"]:
                    key = (bill.get("water_id"), month, year)
                    current_fees += demand_map.get(key, {}).get("Fees", 0)
                    current_penalty += demand_map.get(key, {}).get("Penalty", 0)

            arrear_fees = arrear_info.get("arrear_fees", 0)
            arrear_penalty = arrear_info.get("arrear_penalty", 0)
            advance = arrear_info.get("advance_amount", 0) 

        total_amount = current_fees + current_penalty + arrear_fees + arrear_penalty

        if _passes_amount_filter(total_amount, from_amount, to_amount):
            match_count += 1
            if page and page_size:
                if match_count <= start_index:
                    continue  # Skip until we reach the start of the current page
                if match_count > end_index:
                    break  # Stop after collectingtotal_amount enough records for current page
            bill.update(
                {
                    "current_fees_paid": 0,
                    "current_penalty_paid": 0,
                    "current_fees": current_fees,
                    "current_penalty": current_penalty,
                    "arrear_fees": arrear_fees,
                    "arrear_penalty": arrear_penalty,
                    "advance": advance,
                }
            )
            filtered_bills.append(bill)

    return filtered_bills


def _passes_amount_filter(total: float, from_amt: float, to_amt: float) -> bool:
    """
    Determines if the total amount is within the given range.

    Args:
        total (float): Total calculated amount.
        from_amt (float): Minimum threshold.
        to_amt (float): Maximum threshold.

    Returns:
        bool: True if within range, False otherwise.
    """
    if from_amt and to_amt:
        return from_amt <= total <= to_amt
    if from_amt:
        return total >= from_amt
    if to_amt:
        return total <= to_amt
    return True


def update_mis_log(water_id, ulb, advance_amount=0):
    tax_amounts = get_tax_amount_v2(water_id, ulb)
    tot_current_amt = tot_arear_amt = 0
    current_fees = current_penalty = 0
    arrear_fees = arrear_penalty = 0
    for row in tax_amounts.get("current_fees_data"):
        if row.get("type") == "Fees":
            current_fees += flt(row.get("total_amount"))
        if row.get("type") == "Penalty":
            current_penalty += flt(row.get("total_amount"))
        tot_current_amt += flt(row.get("total_amount"))
    for row in tax_amounts.get("arrears_fees_data"):
        if row.get("type") == "Fees":
            arrear_fees += flt(row.get("total_amount"))
        if row.get("type") == "Penalty":
            arrear_penalty += flt(row.get("total_amount"))
        tot_arear_amt += flt(row.get("total_amount"))
    tot_dues = tot_current_amt + tot_arear_amt
    set_outstanding_dues(
        water_id,
        ulb,
        tot_current_amt,
        tot_arear_amt,
        tot_dues,
        current_fees,
        current_penalty,
        arrear_fees,
        arrear_penalty,
        advance_amount,
    )


def set_outstanding_dues(
    water_id,
    ulb,
    tot_current_amt,
    tot_arear_amt,
    tot_dues,
    current_fees,
    current_penalty,
    arrear_fees,
    arrear_penalty,
    advance_amount=0,
):
    mis_summary_id = frappe.db.get_value(
        "Water MIS Summary", {"ulb": ulb, "water_id": water_id}, "name"
    )
    if mis_summary_id:
        wod = frappe.get_doc("Water MIS Summary", mis_summary_id)
    else:
        wod = frappe.new_doc("Water MIS Summary")
    wod.ulb = ulb
    wod.water_id = water_id
    wod.total_dues = tot_dues
    wod.total_current_amount = tot_current_amt
    wod.total_arrear_amount = tot_arear_amt
    wod.current_fees = current_fees
    wod.current_penalty = current_penalty
    wod.arrear_fees = arrear_fees
    wod.arrear_penalty = arrear_penalty
    wod.advance_amount = advance_amount
    wod.save(ignore_permissions=True)

# Data Masking Requirement Date: 29-JUL-2025, especially for sensitive data like Aadhaar, PAN, Samagra, etc.
def get_masked_data(data, show_last_char_count =4):
    """
    Masks sensitive data in the provided dictionary.
    If show_last_digits is True, it retains the last 4 digits of sensitive fields.
    """
    masked_data = {}
    for key, value in data.items():
        if not value:
            continue

        if not isinstance(value, str):
            masked_data[key] = str(value)

        if len(value) > 4:
            masked_data[key] =  '*' * (len(value) - 4) + value[-4:]
        else:
            masked_data[key] = '*' * (len(value))

    return masked_data
