import frappe
from frappe.utils import flt
from water_tax.utils.common_utils import get_demand_table_name
from frappe import _
from frappe.utils.pdf import get_pdf
from datetime import datetime
from frappe.utils.xlsxutils import make_xlsx
from frappe.query_builder import DocType
from pypika.terms import Case
from pypika.functions import Sum, Coalesce
from pypika import Case
import frappe
from functools import reduce
from frappe.query_builder.functions import Count
from frappe.utils import get_datetime
from frappe.utils import today
from frappe.query_builder import functions as fn
from functools import reduce
from erpnext.accounts.utils import get_fiscal_year


@frappe.whitelist()
def search_report(ulb, month=None, ward=None, for_pdf=False, for_excel=False):
    fiscal_years = get_fiscal_year(today(), as_dict=True)
    assessment_year = assessment_year = fiscal_years.get("name")
    demand_doc = get_demand_table_name(ulb)
    credit = DocType("Water Credit")
    Demand = DocType(demand_doc)
    Water = DocType("Water")

    # Dynamic filters
    credit_conditions = [credit.ulb == ulb]
    demand_conditions = [Demand.ulb == ulb]
    water_conditions = [Water.ulb == ulb]

    if month:
        credit_conditions.append(credit.month == month)
        demand_conditions.append(Demand.month == month)
    if ward:
        credit_conditions.append(credit.ward == ward)
        demand_conditions.append(Demand.ward == ward)
        water_conditions.append(Water.ward == ward)

    cash_desk_collections = get_collection(credit, credit_conditions, assessment_year)
    demands = get_demands(Demand, demand_conditions, assessment_year)
    connections = get_connection_count(Water, water_conditions)

    # Prepare summary
    summary_data = {}
    for conn in connections:
        key = f"{conn.get('ward', '-')}"
        summary_data[key] = {
            "zone": conn.get("zone", "-"),
            "ward": conn.get("ward", "-"),
            "total_connection": conn.get("total_connection", 0),
            "demand": 0.0,
            "current_year_demand": 0.0,
            "arrear_year_demand": 0.0,
            "collection": 0.0,
            "current_year_collection": 0.0,
            "arrear_year_collection": 0.0,
        }

    for demand in demands:
        key = f"{demand.get('ward', '-')}"
        if key in summary_data:
            summary_data[key]["demand"] = demand.get("demand", 0.0)
            summary_data[key]["current_year_demand"] = demand.get(
                "current_year_demand", 0.0
            )
            summary_data[key]["arrear_year_demand"] = demand.get(
                "arrear_year_demand", 0.0
            )

        else:
            summary_data[key] = {
                "zone": demand.get("zone", "-"),
                "ward": demand.get("ward", "-"),
                "total_connection": 0,
                "demand": demand.get("demand", 0.0),
                "current_year_demand": 0,
                "arrear_year_demand": 0,
                "collection": 0.0,
                "current_year_collection": 0.0,
                "arrear_year_collection": 0.0,
            }

    for collection in cash_desk_collections:
        key = f"{collection.get('ward', '-')}"
        if key in summary_data:
            summary_data[key]["collection"] = collection.get("collection", 0.0)
            summary_data[key]["current_year_collection"] = collection.get(
                "current_year_collection", 0.0
            )
            summary_data[key]["arrear_year_collection"] = collection.get(
                "arrear_year_collection", 0.0
            )

        else:
            summary_data[key] = {
                "zone": collection.get("zone", "-"),
                "ward": collection.get("ward", "-"),
                "total_connection": 0,
                "demand": 0.0,
                "current_year_demand": 0.0,
                "arrear_year_demand": 0.0,
                "collection": collection.get("collection", 0.0),
                "current_year_collection": 0.0,
                "arrear_year_collection": 0.0,
            }

    # Prepare final result
    summary_results = []
    total_demand = total_collection = total_connections = total_current_year_demand = (
        total_arrear_year_demand
    ) = total_current_year_collection = total_arrear_year_collection = 0
    for row in summary_data.values():
        demand_val = row.get("demand", 0)
        current_year_demand = row.get("current_year_demand", 0)
        arrear_year_demand = row.get("arrear_year_demand", 0)
        collection_val = row.get("collection", 0)
        current_year_collection = row.get("current_year_collection", 0)
        arrear_year_collection = row.get("arrear_year_collection", 0)
        connection_val = row.get("total_connection", 0)
        percentage = (collection_val / demand_val * 100) if demand_val else 0
        total_demand += demand_val
        total_current_year_demand += current_year_demand
        total_arrear_year_demand += arrear_year_demand
        total_collection += collection_val
        total_current_year_collection += current_year_collection
        total_arrear_year_collection += arrear_year_collection
        total_connections += connection_val
        summary_results.append(
            {
                "zone": row["zone"],
                "ward": row["ward"],
                "total_connection": connection_val,
                "demand": demand_val,
                "current_year_demand": current_year_demand,
                "arrear_year_demand": arrear_year_demand,
                "collection": collection_val,
                "current_year_collection": current_year_collection,
                "arrear_year_collection": arrear_year_collection,
                "percentage": percentage,
            }
        )
    if summary_results:
        summary_results.append(
            {
                "ward": "Total",
                "total_connection": total_connections,
                "current_year_demand": total_current_year_demand,
                "arrear_year_demand": total_arrear_year_demand,
                "demand": total_demand,
                "collection": total_collection,
                "current_year_collection": total_current_year_collection,
                "arrear_year_collection": total_arrear_year_collection,
                "percentage": (
                    (total_collection / total_demand * 100) if total_demand else 0
                ),
            }
        )

    if for_excel:
        return generate_excel(
            summary_results, "Demand Vs Collection Summary", "collection_summary"
        )

    if for_pdf:
        return generate_pdf(
            summary_results,
            assessment_year,
            "Demand Vs Collection Summary",
            "collection_summary",
        )

    return {
        "summary": summary_results,
    }


def get_collection(Credit, credit_conditions, assessment_year):
    demand_query = (
        frappe.qb.from_(Credit)
        .select(
            fn.Sum(
                Case()
                .when(Credit.assessment_year == assessment_year, Credit.amount)
                .else_(0)
            ).as_("current_year_collection"),
            fn.Sum(
                Case()
                .when(Credit.assessment_year != assessment_year, Credit.amount)
                .else_(0)
            ).as_("arrear_year_collection"),
            Credit.assessment_year,
            fn.Sum(Credit.amount).as_("collection"),
            fn.Coalesce(Credit.month, "-").as_("month"),
            fn.Coalesce(Credit.zone, "-").as_("zone"),
            fn.Coalesce(Credit.ward, "-").as_("ward"),
        )
        .where(reduce(lambda a, b: a & b, credit_conditions))
        .groupby(Credit.ward)
    )
    return demand_query.run(as_dict=True)


def get_demands(Demand, demand_conditions, assessment_year):
    demand_query = (
        frappe.qb.from_(Demand)
        .select(
            fn.Sum(
                Case()
                .when(Demand.assessment_year == assessment_year, Demand.amount)
                .else_(0)
            ).as_("current_year_demand"),
            fn.Sum(
                Case()
                .when(Demand.assessment_year != assessment_year, Demand.amount)
                .else_(0)
            ).as_("arrear_year_demand"),
            Demand.assessment_year,
            fn.Sum(Demand.amount).as_("demand"),
            fn.Coalesce(Demand.month, "-").as_("month"),
            fn.Coalesce(Demand.zone, "-").as_("zone"),
            fn.Coalesce(Demand.ward, "-").as_("ward"),
        )
        .where(reduce(lambda a, b: a & b, demand_conditions))
        .groupby(Demand.ward)
    )
    return demand_query.run(as_dict=True)


def get_connection_count(Water, water_conditions):
    # Water Connection Query (grouped count)
    connection_query = (
        frappe.qb.from_(Water)
        .select(
            Count(Water.name).as_("total_connection"),
            Coalesce(Water.ward, "-").as_("ward"),
        )
        .where(reduce(lambda a, b: a & b, water_conditions))
        .groupby(Water.ward)
    )
    return connection_query.run(as_dict=True)


@frappe.whitelist()
def get_ward_wise_transactions(
    page=1, page_size=20, for_excel=False, for_pdf=False, **filters
):
    page = int(page)
    page_size = int(page_size)
    start = 0 if for_excel or for_pdf else (page - 1) * page_size
    limit_page_length = None if for_excel or for_pdf else page_size
    fiscal_years = get_fiscal_year(today(), as_dict=True)
    assessment_year = assessment_year = fiscal_years.get("name")
    filter_conditions = {"bill_canceled": 0, "payment_status": "Completed"}
    if filters.get("ward_no"):
        filter_conditions["ward"] = filters["ward_no"]
    if filters.get("ulb"):
        filter_conditions["ulb"] = filters["ulb"]

    records = frappe.get_list(
        "Water Tax Cash Desk",
        filters=filter_conditions,
        fields=[
            "name",
            "ward",
            "zone",
            "creation",
            "total_payable",
            "ulb",
            "payment_received",
            "partial_payment",
            "cash",
            "cheque",
            "pos",
            "upi",
            "creation",
            "owner",
            "billing_type",
        ],
        order_by="ward desc",
    )
    collection_type_map = {
        "cash": "Cash",
        "cheque": "Cheque",
        "pos": "POS",
        "upi": "UPI",
    }
    for record in records:
        if record["partial_payment"]:
            record["total_payable"] = record["payment_received"]
        record["collection_type"] = next(
            (v for k, v in collection_type_map.items() if record.get(k) == 1), None
        )

    total_results = len(records)
    if for_excel:
        return generate_excel(records, "Ward Wise Transactions", "ward_transactions")
    if for_pdf:
        return generate_pdf(
            records,
            assessment_year,
            "Ward Wise Transactions",
            "ward_transactions",
        )

    return {"results": records, "total_results": min(total_results, 500)}


def generate_excel(results, report_title, type_of_report):
    data = []

    if results and type_of_report == "collection_summary":
        headers = [
            _("Ward"),
            _("Total Connection"),
            _("Current Year Demand"),
            _("Arrear Year Demand"),
            _("Total Demand"),
            _("Current Year Collection"),
            _("Arrear Year Collection"),
            _("Total Collection"),
            _("Percentage"),
        ]
        for result in results:
            data.append(
                [
                    result.get("ward"),
                    result.get("total_connection"),
                    result.get("current_year_demand"),
                    result.get("arrear_year_demand"),
                    result.get("demand"),
                    result.get("collection"),
                    result.get("current_year_collection"),
                    result.get("arrear_year_collection"),
                    result.get("percentage"),
                ]
            )

    elif results and type_of_report == "ward_transactions":
        headers = [
            _("Transaction ID"),
            _("Ward"),
            _("Zone"),
            _("Total Payable"),
            _("Collection Type"),
            _("Billing Type"),
            _("Collected_By"),
            _("Date"),
        ]
        for result in results:
            data.append(
                [
                    result.get("name"),
                    result.get("ward"),
                    result.get("zone"),
                    result.get("total_payable"),
                    result.get("collection_type"),
                    result.get("billing_type"),
                    result.get("owner"),
                    result.get("creation"),
                ]
            )

    xlsx_file = make_xlsx(
        [headers] + data, report_title or _("Demand Vs Collection Report")
    )
    frappe.local.response.filename = "DemandVsCollection.xlsx"
    frappe.local.response.filecontent = xlsx_file.getvalue()
    frappe.local.response.type = "download"
    return frappe.local.response


def generate_pdf(results, assessment_year, report_title, title):

    html_content = frappe.render_template(
        "water_tax/templates/print_formats/water_demand_vs_collection.html",
        {
            "transactions": results,
            "assessment_year": assessment_year,
            "title": title,
            "report_title": report_title,
        },
    )

    pdf = get_pdf(html_content, {"orientation": "Landscape"})
    frappe.local.response.filename = f"{report_title}.pdf"
    frappe.local.response.filecontent = pdf
    frappe.local.response.type = "download"
    return frappe.local.response
