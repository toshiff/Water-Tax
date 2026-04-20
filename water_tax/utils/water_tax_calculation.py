import frappe
from frappe.utils import today, getdate, cint, cstr
from rental.utils.demand import _get_current_fiscal_year
from rental.utils import _get_last_fiscal_year
from erpnext.accounts.utils import get_fiscal_year
from water_tax.utils.common_utils import get_demand_table_name
from water_tax.utils.common_utils import water_error_log
# from water_tax.api.tax_calculation import settle_water_demand
import datetime


def get_tax_amount_v2(water_connection, ulb, only_arrear=False):
    # Get the current period months and fiscal year
    ulb_map = frappe.get_cached_value(
        "Water ULB Mapping",
        ulb,
        ["billing_period", "ulb", "enable_seva_sulk"],
        as_dict=1,
    )
    demand_table_name = get_demand_table_name(ulb)
    current_month, current_fiscal_year = get_current_month_and_fiscal_year()
    current_period_months, current_fiscal_years = get_period_months(
        current_month, billing_period=ulb_map.billing_period, current_fiscal_year=current_fiscal_year
    )
    # Get current fees and arrears fees using SQL queries
    arrears_fees_data = get_arrears_fees(
        water_connection,
        current_period_months,
        current_fiscal_years,
        ulb_map,
        demand_table_name,
    )
    if only_arrear:
        return arrears_fees_data, current_period_months, current_fiscal_years
    current_fees_data = get_current_fees(
        water_connection, current_period_months, current_fiscal_years, demand_table_name
    )
    # If seva sulk is enabled, fetch seva sulk data
    if ulb_map.get("enable_seva_sulk"):
        seva_sulk_data = get_service_charges(water_connection, demand_table_name)
    else:
        seva_sulk_data = []

    current_year_amount_data = get_current_year_amount(
        water_connection, demand_table_name
    )

    return {
        "current_fees_data": current_fees_data,
        "arrears_fees_data": arrears_fees_data,
        "seva_sulk": seva_sulk_data,
        "current_year_amount_data": current_year_amount_data,
    }


def get_current_month_and_fiscal_year():
    current_month = getdate(today()).month
    current_fiscal_year = _get_current_fiscal_year(today())
    return current_month, current_fiscal_year


def get_period_months(month, billing_period, current_fiscal_year):
    """Returns the applicable months and fiscal years based on rental contract and demand generation settings."""
    month = cint(month)
    demand_generate = "End of Period"

    if billing_period == "Monthly":
        return _get_monthly_periods(month, demand_generate, current_fiscal_year)
    elif billing_period == "Quarterly":
        return _get_quarterly_periods(month, demand_generate, current_fiscal_year)
    else:  # Default to Annual
        return _get_annual_periods(demand_generate, current_fiscal_year)


def _get_monthly_periods(month, demand_generate, current_fiscal_year):
    """Handles monthly periods."""
    if demand_generate == "End of Period":
        if month == 4:  # Special handling for April
            last_fiscal_year = _get_last_fiscal_year()
            return [cstr(month - 1)], [current_fiscal_year, last_fiscal_year]
        if cint(month) == 1:
            return [cstr(month), "12"], [current_fiscal_year]
        else:
            return [cstr(month), cstr(month - 1)], [current_fiscal_year]
    return [cstr(month)], [current_fiscal_year]


def _get_quarterly_periods(month, demand_generate, current_fiscal_year):
    """Handles quarterly periods."""
    current_quarter = get_quarter_number_from_month(month)
    last_quarter = 4 if current_quarter == 1 else current_quarter - 1

    current_quarter_months = get_quarter_months(current_quarter)
    if demand_generate == "End of Period":
        last_quarter_months = get_quarter_months(last_quarter)
        all_months = current_quarter_months + last_quarter_months
        if current_quarter == 1:  # Handle fiscal year transition
            last_fiscal_year = _get_last_fiscal_year()
            return all_months, [current_fiscal_year, last_fiscal_year]
        return all_months, [current_fiscal_year]
    return current_quarter_months, [current_fiscal_year]


def _get_annual_periods(demand_generate, current_fiscal_year):
    """Handles annual periods."""
    months = [cstr(i) for i in range(1, 13)]
    if demand_generate == "End of Period":
        last_fiscal_year = _get_last_fiscal_year()
        return months, [current_fiscal_year, last_fiscal_year]
    return months, [current_fiscal_year]


def get_quarter_number_from_month(month):
    """Returns the quarter number (1-4) for a given month."""
    quarter_mapping = {
        1: range(4, 7),  # April to June
        2: range(7, 10),  # July to September
        3: range(10, 13),  # October to December
        4: range(1, 4),  # January to March
    }
    for quarter, months in quarter_mapping.items():
        if month in months:
            return quarter
    frappe.throw(f"Invalid month '{month}'. Expected a valid month (1-12).")


def get_quarter_months(quarter):
    """Returns the months for a given quarter."""
    quarter_mapping = {
        1: ["4", "5", "6"],  # Q1: April to June
        2: ["7", "8", "9"],  # Q2: July to September
        3: ["10", "11", "12"],  # Q3: October to December
        4: ["1", "2", "3"],  # Q4: January to March
    }
    return quarter_mapping.get(quarter, [])


def get_service_charges(water_id, demand_table_name):
    """Fetches service Charges for the given water ID and period.
    arg water_id: Water connection ID
    arg demand_table_name: Name of the demand table
    """
    query = f"""
        SELECT type, SUM(amount) AS total_amount
        FROM `tab{demand_table_name}`
        WHERE water_id = '{water_id}' AND cleared = 0 AND cancelled = 0 AND type = 'Seva Sulk'
        GROUP BY type
    """
    return frappe.db.sql(
        query,
        as_dict=True,
    )


# Fetch fees for the current period
def get_current_fees(
    water_id, current_period_months, current_fiscal_year, demand_table_name
):
    """Fetches current fees for the given water ID and period.
    arg water_id: Water connection ID
    arg current_period_months: List of months in the current period
    arg current_fiscal_year: List of fiscal years in the current period
    arg demand_table_name: Name of the demand table
    """
    query = f"""
        SELECT type, SUM(amount) AS total_amount
        FROM `tab{demand_table_name}`
        WHERE water_id = %s AND month IN %s AND assessment_year IN %s AND cleared = 0 AND cancelled = 0 AND type != 'Seva Sulk'
        GROUP BY type
    """
    return frappe.db.sql(
        query,
        (water_id, tuple(current_period_months), tuple(current_fiscal_year)),
        as_dict=True,
    )


# Fetch arrears fees
def get_arrears_fees(
    water_id, current_period_months, current_fiscal_year, ulb_doc, demand_table_name
):
    """Fetches arrears fees for the given water ID and period.
    arg water_id: Water connection ID
    arg current_period_months: List of months in the current period
    arg current_fiscal_year: List of fiscal years in the current period
    arg ulb_doc: ULB document
    arg demand_table_name: Name of the demand table
    """
    assessment_year = get_fiscal_year(today(), as_dict=True).name
    base_query = f"""
        SELECT type, SUM(amount) AS total_amount,
        SUM(CASE WHEN assessment_year = '{assessment_year}' AND type = "Penalty" THEN amount ELSE 0 END) AS current_lok_adalat_penalty,
        SUM(CASE WHEN assessment_year = '{assessment_year}' THEN amount ELSE 0 END) AS current_year_amount
        FROM `tab{demand_table_name}`
        WHERE water_id = '{water_id}' AND cleared = 0 AND cancelled = 0 AND type != 'Seva Sulk'
    """
    # Additional conditions based on rental_contract type
    params = ()
    if ulb_doc.get("billing_period") != "Yearly":
        conditions = "AND (month NOT IN %s OR assessment_year NOT IN %s)"
        params += (tuple(current_period_months), tuple(current_fiscal_year))
    else:
        conditions = "AND assessment_year NOT IN %s"
        params += (tuple(current_fiscal_year))

    query = f"{base_query} {conditions} GROUP BY type"
    return frappe.db.sql(query, params, as_dict=True)

def get_current_year_amount(water_id, demand_table_name):
    """Fetches the total amount for the current year for a given water ID."""
    assessment_year = get_fiscal_year(today(), as_dict=True).name
    query = f"""
        SELECT SUM(amount) AS current_year_amount
        FROM `tab{demand_table_name}`
        WHERE water_id = '{water_id}' AND assessment_year = '{assessment_year}' AND cancelled = 0
    """
    return frappe.db.sql(query, as_dict=True)


def bulk_water_bill_create(batch, bill_date, due_date, month, year, use_deferred_autoname):
    for conn in batch:
        water_bill_create(conn, bill_date, due_date, month, year, use_deferred_autoname)

def get_water_fees_amount(conn, posting_date, month, year):
    """Calculate water fees amount based on connection and billing type."""
    from water_tax.utils.meter_reading_utils import (
        get_last_meter_reading_or_initial_reading as get_current_meter_reading,
    )
    from water_tax.api.tax_calculation import get_charges_data
    from water_tax.utils.common_utils import water_error_log

    # Default fees
    try:
        fees = 0

        # Fetch charges data
        total_fees = get_charges_data(
            name=conn.name,
            billing_type=conn.billing_type,
            connection_type=conn.connection_type,
            water_usage_type=conn.water_usage_type,
            ulb=conn.ulb,
            connection_size=conn.connection_size,
            posting_date=posting_date,
            water_usage_sub_type=conn.water_usage_sub_type,
            serial_number=conn.serial_number or None,
            get_meter_details=True if conn.billing_type == "Metered" else None,
            for_fees=True,
        )

        # Metered billing
        if conn.billing_type == "Metered":
            if total_fees.total_fees > 0:
                actual_reading = get_current_meter_reading(
                    conn.ulb,
                    conn.name,
                    month=month,
                    fiscal_year=year,
                    get_actual_reading=True,
                )
                total_metered_fees = (
                    actual_reading * total_fees.total_fees
                ) + total_fees.minimum_amount_metered

                if total_metered_fees > 0:
                    fees = total_metered_fees
        else:
            # For non-metered connections
            fees = total_fees
    except Exception as e:
        water_error_log(
            "get_water_fees_amount",
            frappe.get_traceback(),
            conn.name,
            conn.ulb,
            "Error calculating water fees"
        )

    return fees


def water_bill_create(water_fields, bill_date, due_date, month, year, use_deferred_autoname=0):
    # Create Water Bill document
    try:
        advance = 0
        water_id = water_fields["name"]
        current_year = str(datetime.datetime.now().year)
        water_bill = frappe.db.get_value(
            "Water Bill",
            {
                "month": month,
                "assessment_year": year,
                "water_id": water_id,
                "ulb": water_fields["ulb"],
                "reversed": 0,
            },
            "name",
        )

        if water_bill:
            wb = frappe.get_doc("Water Bill", water_bill)
        else:
            wb = frappe.new_doc("Water Bill")
        fees = get_water_fees_amount(water_fields, bill_date, month, year)
        advance = settle_demand_and_get_advance_amount(water_id)
        water_owner = frappe.db.sql(
            """
            SELECT applicant_name_english, mobile_number, aadhar_number
            FROM `tabWater Applicant Details`
            WHERE parent = %s
            ORDER BY idx ASC
            LIMIT 1
        """,
            (water_id),
            as_dict=True,
        )
        surcharge_conn = get_config_penalty_note(water_fields["ulb"],water_fields["water_usage_type"])
        wb.update(
            {
                "ulb": water_fields["ulb"],
                "water_id": water_fields["name"],
                "old_water_id": water_fields.get("old_water_id", None),
                "month": month,
                "assessment_year": year,
                "bill_date": bill_date,
                "due_date": due_date,
                "billing_type": water_fields["billing_type"],
                "connection_size": water_fields["connection_size"],
                "connection_type": water_fields["connection_type"],
                "colony": water_fields["colony"],
                "ward": water_fields["ward"],
                "zone": water_fields["zone"],
                "meter_consumption": "NA",
                "water_usage_type": water_fields["water_usage_type"],
                "water_usage_sub_type": water_fields["water_usage_sub_type"],
                "current_fees": fees,
                "use_deferred_autoname" : use_deferred_autoname,
                "bill_no": f"WB-{month}/{current_year}/{water_id}",
                "advance": advance
            }
        )

        if isinstance(surcharge_conn, dict):
            if surcharge_conn.get("value", 0) > 0:
                wb.update(
                {
                    "surcharge_note": surcharge_conn.get("value", 0),
                    "surcharge_percentage": surcharge_conn.get("percentage", 0),
                    "surcharge_fixed": surcharge_conn.get("fixed"),
                }
            )

        # Add applicant details if available
        if water_owner:
            wb.update(
                {
                    "consumer_name": water_owner[0]["applicant_name_english"],
                    "mobile_number": water_owner[0]["mobile_number"],
                    "aadhar_number": water_owner[0]["aadhar_number"],
                }
            )

        # Generate address dynamically
        wb.address = ", ".join(
            filter(
                None,
                [
                    water_fields["house_no_english"],
                    water_fields["locality_english"],
                    water_fields["ward"],
                    water_fields["zone"],
                    water_fields["city"],
                    water_fields["postal_code"],
                ],
            )
        )

        # Insert Water Bill record
        wb.save(ignore_permissions=True)
        return wb
    except Exception as e:
        trace = frappe.get_traceback()
        water_error_log("water_bill_create", trace, water_fields["name"], water_fields["ulb"], str(e))

def settle_demand_and_get_advance_amount(water_id):
    # Settle water demand and return advance amount
    from water_tax.api.tax_calculation import settle_water_demand
    advance = 0
    water_demand_settlement = settle_water_demand(
        water_id = water_id, ignore_mis_summary_update=True
    )
    if water_demand_settlement:
        water_demand_settlement.process_demand_clearing()
        water_demand_settlement.reload()
        if water_demand_settlement.get("remaining_payable"):
            # Create water bill only if settlement is successful
            advance = water_demand_settlement.get("remaining_payable", 0)
    return advance

def get_water_bill_details(
    water_id=None, month=None, year=None, ward=None, zone=None, colony=None, ulb=None
):
    filters = []

    if water_id:
        filters.append(["water_id", "=", water_id])
    if month:
        filters.append(["month", "=", month])
    if year:
        filters.append(["year", "=", year])
    if ward:
        filters.append(["ward", "=", ward])
    if zone:
        filters.append(["zone", "=", zone])
    if colony:
        filters.append(["colony", "=", colony])
    if ulb:
        filters.append(["ulb", "=", ulb])

    water_bill_details = frappe.get_all("Water Bill", filters=filters, fields=["*"])
    return water_bill_details


def synchronize_cloned_doctypes():
    base_fields = frappe.get_all(
        "DocField", filters={"parent": "Water Demand"}, fields="*"
    )

    # Get all cloned doctypes
    cloned_doctypes = frappe.db.get_all(
        "DocType",
        filters=[["name", "!=", "Water Demand"], ["name", "like", "Water Demand%"]],
        pluck="name",
    )

    for clone_name in cloned_doctypes:
        for base_field in base_fields:
            fieldname = base_field["fieldname"]

            # Check if field exists in cloned Doctype
            existing = frappe.db.get_value(
                "DocField", {"parent": clone_name, "fieldname": fieldname}, "name"
            )

            if existing:
                # Update existing field
                field_doc = frappe.get_doc("DocField", existing)
                for key in [
                    "label",
                    "fieldtype",
                    "options",
                    "reqd",
                    "default",
                    "description",
                    "hidden",
                    "read_only",
                    "length",
                    "precision",
                    "columns",
                ]:
                    if key in base_field:
                        setattr(field_doc, key, base_field[key])
                field_doc.save(ignore_permissions=True)
            else:
                # Create new field in clone
                new_field = frappe.get_doc(
                    {
                        "doctype": "DocField",
                        "parent": clone_name,
                        "parenttype": "DocType",
                        "parentfield": "fields",
                        **{
                            k: base_field[k]
                            for k in base_field
                            if k
                            not in (
                                "name",
                                "owner",
                                "creation",
                                "modified",
                                "modified_by",
                                "idx",
                                "docstatus",
                                "parent",
                                "parenttype",
                                "parentfield",
                            )
                        },
                    }
                )
                new_field.insert(ignore_permissions=True)

        # Reload Doctype structure
        frappe.clear_cache(doctype=clone_name)
        frappe.reload_doc("water_tax", "doctype", clone_name)
def get_config_penalty_note(ulb=None, usage_type=None):
    try:
        if not ulb or not usage_type:
            return None
        penalty_rates = frappe.db.get_all(
            "Water Penatly Rate",
            filters={"parent": ulb, "usage_type": usage_type},
            fields=["calculation_type", "value"],
            limit=1 
        )
        if not penalty_rates:
            return None
        rate = penalty_rates[0]
        data={"value":0,"percentage":0,"fixed":0}
        if rate["calculation_type"] == "Percentage":
            data["percentage"] = 1
            data["value"] = float(rate["value"])
        elif rate["calculation_type"] == "Fixed":
            data["fixed"] = 1
            data["value"] = float(rate["value"])
        return data
    except Exception as e:
            trace = frappe.get_traceback()
            water_error_log("set config penalty note", trace, "", ulb)
          
  


