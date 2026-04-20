# Copyright (c) 2024, SRIT and contributors
# For license information, please see license.txt

import frappe
import math
from frappe import _, bold
from frappe.model.document import Document
from frappe.utils import nowdate, getdate, today, flt, cint
from erpnext.accounts.utils import get_fiscal_year
from water_tax.utils.water_tax_calculation import get_tax_amount_v2
from frappe import render_template
from frappe.utils.pdf import get_pdf
from water_tax.api.tax_calculation import (
    settle_water_demand,
    get_rebate_config,
    get_tax_rate,
)
from water_tax.api.water_connection import get_connections
from water_tax.utils.common_utils import water_error_log, get_current_period_details
from datetime import datetime
from enp_integration.modules.payment import create_payment_request
from water_tax.utils import get_data_bill_print_v2, update_mis_log
from frappe.utils import nowdate, getdate, cstr, format_datetime
from water_tax.constants.signature import SIGNATURE_MAP
from water_tax.utils.common_utils import get_demand_table_name, enp_round
from water_tax.utils.print_utils import get_logo_base64
from water_tax.utils import get_masked_data
from water_tax.water_tax.doctype.water_tax_sms_utility.water_tax_sms_utility import get_first_valid_mobile_number


class WaterTaxCashDesk(Document):
    def after_insert(self):
        try:
            sms_template = frappe.get_all(
                    "ENP SMS Template",
                    filters={"template_id": "1007500145833182241"},
                    fields=["name", "template_id", "message"]
            )
            if len(sms_template):
                self.send_collection_sms(sms_template)
        except Exception as e:
            water_error_log(
                    f"{self.name} - Payment Acknowledgement: SMS Error",
                    "SMS Acknowledgement Error",
                    water_id=self.water_connection,
                    ulb=self.ulb,
                    reference_name=self.name,
                )

    def validate(self):
        if self.mode_of_collection != "POS":
            #avoid recalulating for Pos rebate
            self.calculate_and_set_total_payable()
        self.validate_total_payable()
        self.validate_payment_methods()
        self.validate_payment_logic()
        self.validate_upi_payment_request()

    def validate_total_payable(self):
        if self.total_payable <= 0:
            frappe.throw(_("Payment Amount should be greater than zero"))

    def validate_payment_methods(self):
        if not (self.cash or self.upi or self.cheque or self.pos or self.other):
            frappe.throw(_("Select Payment Method to Proceed"))

        # if self.cheque:
        #     duplicate_cheque_number = frappe.db.get_value(
        #         "Water Tax Cash Desk",
        #         filters={"bill_canceled": 0, "cheque_number": self.cheque_number},
        #         fieldname=["cheque_number"],
        #     )

        #     if duplicate_cheque_number:
        #         frappe.throw(
        #             _(
        #                 "Provided Cheque Number {0}, already used for different transaction."
        #             ).format(duplicate_cheque_number)
        #         )

    def validate_payment_logic(self):
        if self.partial_payment:
            if self.payment_received <= 0:
                frappe.throw(_("Payment Amount should be greater than zero"))
            if self.payment_received >= self.total_current_dues:
                frappe.throw(
                    _(
                        "Payment received cannot be greater than the total payable amount."
                    )
                )
            if self.advance_payment:
                frappe.throw(
                    _(
                        "Partial Payment and Advance Payment is not allowed at the same time"
                    )
                )
        if self.advance_payment:
            frappe.throw(_("Please enter advance amount in full payment"))

    def validate_upi_payment_request(self):
        if self.is_new() and self.upi and self.mode_of_collection == "ULB":
            payment_request = create_payment_request(
                self.enp_payment_gateway,
                self.consumer_name,
                self.epay_mobile_number,
                self.total_payable,
                self.email_id,
                "Water",
                self.water_connection,
                self.doctype,
                self.name,
            )
            if payment_request.get("status") == "Failed":
                self.set("upi", 0)
                frappe.throw(payment_request.get("message"))

    @frappe.whitelist()
    def calculate_total_payable_for_partial_payment(self):
        if (
            self.get("partial_payment", 0)
            and self.get("payment_received", 0.0)
            and self.payment_received >= self.total_current_dues
        ):
            self.set("total_payable", 0.0)
            self.set("payment_received", 0.0)
            frappe.msgprint(
                _("Payment received cannot be greater than the total current dues.")
            )
        else:
            self.calculate_and_set_total_payable(raise_excep=False)

    def calculate_and_set_total_payable(self, raise_excep=True):

        if self.get("partial_payment", 0):
            self.set("total_payable", self.get("payment_received", 0.0))
            self.set("advance", 0.0)
            return
        else:
            self.set("payment_received", 0.0)

        total_current_dues = flt(self.total_current_dues)
        advance = flt(self.get("advance", 0.0))
        discount = flt(self.get("discount_amount", 0.0))
        rebate = flt(self.get("rebate_amount", 0.0))

        total_deductions = discount + rebate
        total_payable = (
            total_current_dues + (advance if advance >= 1 else 0) - total_deductions
        )

        if total_payable <= 0 and raise_excep:
            frappe.throw(_("Total Payable cannot be zero"))

        if rebate:
            # set current_year_amount, to be ignored while calculating rebate amount requirement date: 2-jun-2025
            current_year_amount = flt(self.get("current_year_amount", 0.0))
            adjusted_total = total_payable - current_year_amount
            self.set("total_payable_advance", adjusted_total)
            total_payable = adjusted_total
        rounded_total_payable = math.ceil(total_payable)
        self.set(
            "advance",
            rounded_total_payable - total_payable + (advance if advance >= 1 else 0),
        )
        self.set("total_payable", rounded_total_payable)

        return rounded_total_payable

    @frappe.whitelist()
    def collect_water_charges(self, date=None):
        try:
            if not date:
                date = nowdate()
            self.create_credit_log_for_remaining_balance(date=date)
            total_advance = 0.0
            if self.get("total_payable", 0.0) > self.get("total_current_dues", 0.0):
                total_advance = (
                    self.get("total_payable", 0.0)
                    - self.get("total_current_dues", 0.0)
                    + self.get("adv_paid", 0.0)
                    + self.get("rebate_amount", 0.0)
                )

            # update Mis summary log for water bill syncing 
            update_mis_log(
                self.water_connection,
                self.ulb,
                advance_amount=total_advance
            )

            # SMS Automation for Payment Confirmation Requiremnt Date: 30-jul-2025
            sms_template = frappe.get_all(
                "ENP SMS Template",
                filters={"template_id": "1007529747256579245"},
                fields=["name", "template_id", "message"]
            )
            if len(sms_template):
                self.send_collection_sms(sms_template)
        except Exception as e:
            water_error_log(
                "collect_water_charges",
                frappe.get_traceback(),
                water_id=self.water_connection,
                ulb=self.ulb,
                reference_name=self.name,
            )

    def send_collection_sms(self, sms_template):
        try:
            from enp_integration.sms import send_sms
            owner_mobile = get_first_valid_mobile_number(self.mobile_number)
            if not owner_mobile:
                water_error_log(
                    f"{self.name}: SMS Error",
                    "Wrong Mobile Number",
                    water_id=self.water_connection,
                    ulb=self.ulb,
                    reference_name=self.name,
                )
                return

            if len(sms_template) and sms_template[0].template_id and sms_template[0].message:
                sms_template_id = sms_template[0].template_id
                sms_content = sms_template[0].message
            else:
                water_error_log(
                    "{self.name}: SMS Error",
                    "SMS Template not found for Payment Confirmation",
                    water_id=self.water_connection,
                    ulb=self.ulb,
                    reference_name=self.name,
                )
                return

            message = sms_content.format(
                    water_id=self.water_connection,
                    id=self.water_connection,
                    total_payable=self.total_payable,
                    date=format_datetime(nowdate(), "dd-MM-yyyy"),
                    module = "Water Charges",
                    receipt_number = self.name
            )

            send_sms(self.mobile_number, message, sms_template_id, "Water Tax Cash Desk", self.name, "Payment Confirmation", self.ulb)

        except Exception as e:
            water_error_log(
                f"{self.name}: SMS Error",
                frappe.get_traceback(),
                water_id=self.water_connection,
                ulb=self.ulb,
                reference_name=self.name,
            )


    @frappe.whitelist()
    def get_water_details(self):
        # Get water connection details
        water_detail = get_connections(water_connection=self.water_connection)
        if not water_detail:
            return

        water = water_detail[0]

        # Construct the address
        address = [water.house_no_english] if water.house_no_english else []
        colony_name = frappe.db.get_value("Colony", water.colony, "colony")
        ward_name = frappe.db.get_value("Ward", water.ward, "ward_name")
        zone_name = frappe.db.get_value("Zone", water.zone, "zone_name")

        colony_name = colony_name if colony_name else water.colony
        ward_name = (
            self.set("ward_name", ward_name)
            if ward_name
            else self.set("ward_name", water.ward)
        )
        zone_name = (
            self.set("zone_name", zone_name)
            if zone_name
            else self.set("zone_name", water.zone)
        )

        if water.locality_english:
            address.append(water.locality_english)

        if colony_name:
            address.append(colony_name)
            self.set("colony_name", colony_name)
        self.set("address", ", ".join(address) if address else "")
        self.set("ulb", water.ulb)
        self.set("property_id", water.property)
        self.set("old_water_id", water.old_water_id)
        self.set("rental_id", water.rental)
        self.set("zone", water.zone)
        self.set("ward", water.ward)
        self.set("colony", water.colony)
        self.set("connection_type", water.connection_type)
        self.set("connection_usage_type", water.water_usage_type)
        self.set("connection_usage_sub_type", water.water_usage_sub_type)
        self.set("connection_size", water.connection_size)
        self.set("meter_number", water.meter_number)
        self.set("billing_type", water.billing_type)
        self.set_onload("serial_number", water.serial_number)
        if water.get("details_of_applicant"):
            water_owner = water.details_of_applicant[0]
            masked_data = get_masked_data({
                "mobile_number": water_owner.mobile_number,
                "email_id": water_owner.email_id,
                "samagra_id": water_owner.samagra_id,
                "aadhar_number": water_owner.aadhar_number
            })
            self.set("consumer_name", water_owner.applicant_name_english)
            self.set("mobile_number", water_owner.mobile_number)
            self.set("email_id", water_owner.email_id)
            self.set("samagra_unmasked", water_owner.get("samagra_id", ""))
            self.set("samgra", masked_data.get("samagra_id", ""))
            self.set("aadhar_unmasked", water_owner.get("aadhar_number", ""))
            self.set("aadhar", masked_data.get("aadhar_number", ""))
            

        self.tax_amount()

    def tax_amount(self):
        water_demand_settlement = settle_water_demand(
            self.water_connection, ignore_mis_summary_update=True
        )
        data = get_tax_amount_v2(self.water_connection, self.ulb)
        self.set_amount(data, water_demand_settlement)
        self.check_katta_posting_vissiblilty()
        self.check_other_payment_vissiblilty()
        self.is_lok_adalat_adalat_applicable()
        self.set_rebate_data()

    def check_katta_posting_vissiblilty(self):
        config_values = frappe.db.get_value(
            "Water ULB Mapping",
            self.ulb,
            ["enable_katta_posting", "post_collection_as_katta_date"],
        ) or (False, False)
        enable_for_ulb, post_collection_as_katta_date = config_values
        self.show_katta_posting = enable_for_ulb
        self.post_collection_as_katta_date = post_collection_as_katta_date
        self.set_onload("show_katta_posting", enable_for_ulb)

    def check_other_payment_vissiblilty(self):
        try: 
            config_values = frappe.get_doc(
                "Water ULB Mapping",
                self.ulb,
            ) 
        except Exception as e:
            #if configuration not found, set default values
            config_values = None
        if config_values:
            self.set("show_other_payments", config_values.get("enable_other_payment_type", 0))
            self.set_onload("other_payment_details", config_values.other_payment_details)

    @frappe.whitelist()
    def reset_lok_adalat(self):
        self.set("total_penalty", 0)
        self.set("discount_percentage_applicable", 0)
        self.set("discount_amount", 0)
        self.set("total_payable_after_discount", 0)
        self.calculate_and_set_total_payable(raise_excep=False)

    def set_amount(self, amt_data, settlement_log):
        # Now, use desk_amt_dict in place of resp.set_amount to set values in the form
        current_amt_data = amt_data.get("current_fees_data", [])
        arrear_amt_data = amt_data.get("arrears_fees_data", [])
        seva_sulk_amt_data = amt_data.get("seva_sulk", [])
        current_year_amount_data = amt_data.get("current_year_amount_data", [])

        current_lok_adalat_penalty = current_year_amount = 0

        self.set("seva_sulk", 0)
        self.set("penalty", 0)
        self.set("fees_amount", 0)
        self.set("penalty_arrear", 0)
        self.set("fees_amount_arrear", 0)

        if len(current_amt_data):
            current_fees = 0
            current_penalty = 0
            for data in current_amt_data:
                entry_type = data.get("type")
                amount = flt(data.get("total_amount", 0))
                if entry_type == "Fees":
                    current_fees += amount
                elif entry_type == "Penalty":
                    current_penalty += amount
            current_lok_adalat_penalty += current_penalty
            self.set("penalty", current_penalty)
            self.set("fees_amount", current_fees)

        if len(seva_sulk_amt_data):
            seva_sulk = [
                data.total_amount
                for data in seva_sulk_amt_data
                if data["type"] == "Seva Sulk"
            ]
            seva_sulk = seva_sulk[0] if len(seva_sulk) else 0
            self.set("seva_sulk", seva_sulk)

        self.set(
            "total_current_amount",
            (
                self.get("penalty", 0)
                + self.get("fees_amount", 0)
                - flt(settlement_log.get("remaining_payable", 0))
            ),
        )

        if len(arrear_amt_data):
            arrear_fees = arrear_penalty = 0
            for data in arrear_amt_data:
                if data["type"] == "Fees":
                    arrear_fees += data.total_amount
                if data["type"] == "Penalty":
                    arrear_penalty += data.total_amount
                current_lok_adalat_penalty += data.current_lok_adalat_penalty

            self.set("penalty_arrear", arrear_penalty)
            self.set("fees_amount_arrear", arrear_fees)
            self.set_onload("current_lok_adalat_penalty", current_lok_adalat_penalty)

        self.set(
            "total_current_amount_arrear",
            (self.get("penalty_arrear", 0) + self.get("fees_amount_arrear", 0)),
        )

        if len(current_year_amount_data):
            current_year_amount = current_year_amount_data[0].get("current_year_amount", 0.0)

        # set current_year_amount, to be ignored while calculating rebate amount
        self.set("current_year_amount", current_year_amount, 0)
        total_payable = (
            self.total_current_amount
            + self.total_current_amount_arrear
            + self.get("seva_sulk", 0.0)
        )

        if total_payable >= 0:
            self.set("total_current_dues", total_payable, 0)
            self.calculate_and_set_total_payable(raise_excep=False)
            self.set("adv_paid", 0)
        else:
            self.set("total_current_dues", 0)
            self.calculate_and_set_total_payable(raise_excep=False)
            self.set("total_current_amount", 0)
            self.set("adv_paid", abs(total_payable))

    @frappe.whitelist()
    def is_lok_adalat_adalat_applicable(self):
        # Fetch the applicable date from the 'Water Lok Adalat Penalty' doctype
        self.set("total_penalty", 0)
        self.set("discount_percentage_applicable", 0)

        if frappe.db.exists(
            "Water Lok Adalat Penalty",
            {"name": self.ulb, "applicable_date": nowdate(), "enable_for_ulb": 1},
        ):
            self.set_onload("lok_adalat_found", True)
            data = frappe.db.get_value(
                "Water Lok Adalat Penalty",
                filters={
                    "name": self.ulb,
                    "applicable_date": nowdate(),
                    "enable_for_ulb": 1,
                },
                fieldname=["applicable_date", "arrear_penalty", "total_penalty"],
            )
            if not (data and len(data)):
                self.set_onload("lok_adalat_found", False)
                return [None, None, None]
            else:
                return data
        else:
            self.set_onload("lok_adalat_found", False)
            return [None, None, None]

    @frappe.whitelist()
    def get_lok_adalat_data(self):
        applicable_date, arrear_penalty, total_penalty = (
            self.is_lok_adalat_adalat_applicable()
        )

        if applicable_date:
            # Check if the applicable date is today's date
            if getdate(today()) == applicable_date:
                applicable_status = self.apply_lok_adalat(arrear_penalty, total_penalty)

                if applicable_status.get("calculate_lok_adalat_discount"):
                    discount_per = self.get_lok_adalat_slab_and_claculate_discount()

                    if not discount_per:
                        return {"lok_adalat_found": False}

                    self.set_lok_adalat_discount(
                        discount_per, applicable_status.get("applicable_penalty_amt", 0)
                    )

                return {"lok_adalat_found": True}
            else:
                return {"lok_adalat_found": False}
        else:
            return {"lok_adalat_found": False}

    def apply_lok_adalat(self, on_arrear_penalty, on_total_penalty):
        if on_arrear_penalty is None and on_total_penalty is None:
            return {"message": "Water Lok Adalat Penalty not found for the given ULB"}

        total_penalty = float(self.get("penalty_arrear", 0)) + float(
            self.get("penalty", 0)
        )
        arrear_penalty = total_penalty - self.get("__onload").get(
            "current_lok_adalat_penalty", 0
        )
        self.set("total_penalty", float(total_penalty))
        self.set("previous_year_penalty", float(arrear_penalty))

        # Check the conditions based on arrear_penalty value
        if on_arrear_penalty == 1:
            self.set_onload("lok_adalat_on_arrear", True)
            self.set_onload("lok_adalat_on_total", False)
            # If arrear penalty is 1, check if penalty_arrear is greater than 0
            if self.get("previous_year_penalty") == 0:
                return {"message": "Arrear Penalty should be greater than zero"}
            else:
                return {
                    "applicable_penalty_amt": arrear_penalty,
                    "calculate_lok_adalat_discount": True,
                    "message": "lok adalat is calculated based on Arrear Penalty",
                }
        else:
            self.set_onload("lok_adalat_on_arrear", False)
            self.set_onload("lok_adalat_on_total", True)
            # If arrear penalty is not 1, check if both penalty_arrear and penalty are greater than 0
            if total_penalty == 0:
                return {"message": "Total Penalties should be greater than zero"}
            else:
                return {
                    "applicable_penalty_amt": self.total_penalty,
                    "calculate_lok_adalat_discount": True,  # Show the discount field
                    "message": "lok adalat is calculated based on Total Penalty",
                }

    def get_lok_adalat_slab_and_claculate_discount(self):
        doc = frappe.get_doc("Water Lok Adalat Config")
        temp_penalty = flt(self.get("total_current_dues", 0), 2)
        dis_per = 0
        flag = 0

        for i in doc.table_afkp:
            if i.from_rate >= 0:
                if temp_penalty >= i.from_rate:
                    if i.to_rate > i.from_rate:
                        if temp_penalty <= i.to_rate:
                            dis_per = i.discount
                    else:
                        dis_per = i.discount

        return dis_per

    def set_lok_adalat_discount(self, disc_per, applicable_penalty_amt):
        disc_amount = applicable_penalty_amt * (disc_per / 100)
        after_disc_amount = (
            self.total_current_amount + self.total_current_amount_arrear
        ) - disc_amount
        _total_payable = after_disc_amount
        if self.rebate_amount and self.advance:
            _total_payable = (_total_payable + self.advance) - self.rebate_amount

        self.set("discount_percentage_applicable", disc_per)
        self.set("discount_amount", disc_amount if disc_amount else 0)
        self.set("total_payable_after_discount", after_disc_amount)
        self.calculate_and_set_total_payable(raise_excep=False)

    def get_rebate_filter(self):
        return frappe._dict(
            {
                "ulb": self.ulb,
                "connection_type": self.connection_type,
                "water_usage_type": self.connection_usage_type,
                "water_usage_sub_type": self.connection_usage_sub_type,
                "connection_size": self.connection_size,
                "billing_type": self.get("billing_type", None),
                "posting_date": today(),
                "water_connection": self.water_connection,
                "serial_number": self.get("__onload").get("serial_number", None),
            }
        )

    def set_rebate_data(self):
        rebate_config = get_rebate_config(self.ulb)
        rebate_filters = self.get_rebate_filter()
        monthly_charge = get_tax_rate(rebate_filters)

        if len(rebate_config) and monthly_charge:
            half_year_bill_amount = monthly_charge * 6
            year_bill_amount = monthly_charge * 12
            dues_plus_advance = year_bill_amount + self.total_payable

            self.set("monthly_bill_amount", monthly_charge)
            self.set("half_year_bill_amount", half_year_bill_amount, 0)
            self.set("year_bill_amount", year_bill_amount, 0)
            self.set("dues_plus_advance", dues_plus_advance, 0)

            # show zero berfore calculating the rebate
            self.set("total_payable_advance", 0)
            self.set("rebate_amount", 0)
            self.rebate_config = rebate_config
            self.set("rebate_found", 1)
            self.calculate_rebate()
        else:
            advance = self.advance if self.advance else 0
            discount_amount = self.discount_amount if self.discount_amount else 0
            self.set(
                "total_payable", (self.total_current_dues + advance) - discount_amount
            )
            self.set("rebate_found", 0)

    def calculate_rebate(self):
        rebate_config = get_rebate_config(self.ulb)
        if len(rebate_config):
            self.get_rebate_discount(rebate_config)

    def get_rebate_discount(self, rebate_config):
        rebate_amount = 0
        self.set_onload("yearly_rebate_confirmation_msg", "")
        self.set_onload("half_yearly_rebate_confirmation_msg", "")

        self.set_onload("half_yearly_rebate_amount", 0.00)
        self.set_onload("yearly_rebate_amount", 0.00)

        _year_bill_amount = self.get("year_bill_amount", 0.00)
        _monthly_bill_amount = self.get("monthly_bill_amount", 0.00)
        _half_year_bill_amount = self.get("half_year_bill_amount", 0.00)

        # yearly_threshold_amt, half_yearly_threshold_amt = self.get_threshold_amount_for_rebate()

        for item in rebate_config:
            if item.type == "Yearly":
                rebate_amount = (
                    _year_bill_amount * (item.amount / 100)
                    if item.based_on == "Percentage"
                    else (
                        _monthly_bill_amount * cint(item.number_of_month)
                        if item.based_on == "Flat Monthly Discount"
                        else item.amount
                    )
                )
                msg = self.get_msg_based_on_type(
                    item, round(rebate_amount, 2), round(_year_bill_amount, 2)
                )
                self.set_onload("yearly_rebate_amount", round(rebate_amount, 2))
                self.set_onload("yearly_rebate_confirmation_msg", msg)
            elif item.type == "Half Yearly":
                rebate_amount = (
                    _half_year_bill_amount * (item.amount / 100)
                    if item.based_on == "Percentage"
                    else (
                        _monthly_bill_amount * cint(item.number_of_month)
                        if item.based_on == "Flat Monthly Discount"
                        else item.amount
                    )
                )
                self.set_onload("half_yearly_rebate_amount", round(rebate_amount, 2))
                msg = self.get_msg_based_on_type(
                    item, round(rebate_amount, 2), round(_half_year_bill_amount, 2)
                )
                self.set_onload("half_yearly_rebate_confirmation_msg", msg)

    @frappe.whitelist()
    def apply_rebate(self):
        rebate_amount = 0
        self.set("rebate_type", "")
        yaerly_rebate_amount = self.get("__onload").get("yearly_rebate_amount", None)
        half_yearly_rebate_amount = self.get("__onload").get(
            "half_yearly_rebate_amount", None
        )

        rebate_found = self.get("rebate_found", 0)
        advance = self.advance if self.advance else 0.00
        self.set("total_payable_advance", 0.00)

        if self.partial_payment:
            self.set("rebate_amount", 0.0)
            self.set("advance", 0.0)
            self.calculate_and_set_total_payable(raise_excep=False)
            return

        yearly_threshold_amt, half_yearly_threshold_amt = (
            self.get_threshold_amount_for_rebate()
        )

        if (
            rebate_found
            and yearly_threshold_amt > 0
            and advance >= yearly_threshold_amt
            and yaerly_rebate_amount
        ):
            rebate_amount = yaerly_rebate_amount
            self.set("rebate_type", "Yearly")

        if (
            rebate_found
            and half_yearly_threshold_amt > 0
            and advance >= half_yearly_threshold_amt
            and not rebate_amount
            and half_yearly_rebate_amount
        ):
            rebate_amount = half_yearly_rebate_amount
            self.set("rebate_type", "Half Yearly")

        self.set("rebate_amount", rebate_amount)
        self.calculate_and_set_total_payable(raise_excep=False)

        # this is removed for quick fixes
        # if rebate_amount:
        #     self.set("total_payable_advance", (flt(self.total_current_dues) + flt(advance)) - flt(rebate_amount))

    def get_msg_based_on_type(self, item, rebate_amount, threshold_mount):
        """Generate msg to make ui User Friendly"""
        msg_based_on_type = (
            f"({item.amount}%)"
            if item.based_on == "Percentage"
            else (
                f"({cint(item.number_of_month)} month)"
                if item.based_on == "Flat Monthly Discount"
                else ""
            )
        )

        msg = f"[You will receive ₹ {rebate_amount}  {msg_based_on_type} rebate if you deposit ₹ {threshold_mount} or more in advance]"

        return msg

    def get_threshold_amount_for_rebate(self):
        return (
            flt(self.get("year_bill_amount", 0.00)) - flt(self.get("adv_paid", 0.00))
        ), (
            flt(self.get("half_year_bill_amount", 0.00))
            - flt(self.get("adv_paid", 0.00))
        )

    def create_credit_log_for_remaining_balance(self, is_advance=False, date=None):
        if (self.payment_received or 0) <= 0 and (self.total_payable or 0) <= 0:
            frappe.throw(_("Payment Amount should be greater than zero"))

        try:
            remaining_payable = self.calculate_remaining_payable()

            if remaining_payable > 0:
                self.create_credit_log(
                    credit_type=self.get_credit_type(),
                    amount=remaining_payable,
                    remark=self.remarks,
                    date=date,
                )

            if self.rebate_amount and self.rebate_amount > 0:
                self.create_credit_log(
                    credit_type="Rebate",
                    amount=self.rebate_amount,
                    remark="Rebate Amount",
                    date=date,
                )

            if self.discount_amount and self.discount_amount > 0:
                self.create_credit_log(
                    credit_type="Lok Adalat Discount",
                    amount=self.discount_amount,
                    remark="Lok Adalat Discount",
                    date=date,
                )
            self.db_set("payment_status", "Completed")
            if self.cheque == 1:
                create_cheque_log(self)
        except Exception as e:
            water_error_log(
                "_initiating_create_credit_log",
                frappe.get_traceback(),
                water_id=self.water_connection,
                ulb=self.ulb,
                reference_name=self.name,
            )

    def calculate_remaining_payable(self):
        if self.advance_payment:
            frappe.throw(_("Please Enter Advance amount in full payment"))
        if self.mode_of_collection != "POS":
            self.calculate_and_set_total_payable()
        if self.partial_payment:
            if self.payment_received <= 0:
                frappe.throw(_("Payment Amount should be greater than zero"))
            return self.payment_received
        else:
            return self.total_payable

    def create_credit_log(self, credit_type, amount, remark, date=None):
        try:
            date = (
                self.katta_receipt_date
                if (
                    self.show_katta_posting
                    and self.post_collection_as_katta_date
                    and self.katta_posting
                )
                else (date or today())
            )

            fiscal_data = get_fiscal_year(date=date, as_dict=True)
            fiscal_year_name = fiscal_data.get("name")
            month = getdate(date).month

            credit_doc = frappe.get_doc(
                {
                    "doctype": "Water Credit",
                    "ulb": self.ulb,
                    "water_id": self.water_connection,
                    "posting_date": date,
                    "assessment_year": fiscal_year_name,
                    "month": month,
                    "credit_type": credit_type,
                    "amount": amount,
                    "remark": remark,
                    "ward": self.ward,
                    "zone": self.zone,
                    "billing_type": self.billing_type,
                    "reference_document_type": "Water Tax Cash Desk",
                    "reference_document": self.name,
                    "usage_type": self.connection_usage_type if self.connection_usage_type else "",
                }
            )

            if self.other_payment_type:
                credit_doc.update(
                    {
                        "other_payment_method": self.other_payment_type,
                        "transaction_id": self.payment_transaction_id,
                        "payment_date": self.payment_date,
                        "bank_name": self.bank_name_for_other_payment,
                        "account_holder_name": self.acc_holder_for_other_payment
                    }
                )   

            if self.katta_posting and not self.advance_payment:
                credit_doc.update(
                    {
                        "book_number": self.katta_no,
                        "receipt_number": self.katta_receipt_no,
                        "created_by": self.katta_collection_user,
                        "receipt_date": self.katta_receipt_date,
                    }
                )

            credit_doc.flags.ignore_links = True
            credit_doc.save(ignore_permissions=True)

        except Exception as e:
            water_error_log(
                f"create_credit_log({credit_type})",
                frappe.get_traceback(),
                water_id=self.water_connection,
                ulb=self.ulb,
                reference_name=self.name,
            )

    @frappe.whitelist()
    def update_property_id(self):
        if self.property_id:
            frappe.db.sql(
                """
                UPDATE `tabWater`
                SET property = %s
                WHERE name = %s
            """,
                (self.property_id, self.water_connection),
                debug=True,
            )

    @frappe.whitelist()
    def water_id_kyc_through_property_id(self):
        if self.property_id and frappe.db.exists("Property", self.property_id):
            property_to_be_linked = frappe.get_doc("Property", self.property_id)
            main_owner_name = None

            if len(property_to_be_linked.property_owner_details):
                main_owner_details = [
                    owner
                    for owner in property_to_be_linked.property_owner_details
                    if owner.is_main_owner == 1
                ]
                if len(main_owner_details):
                    main_owner_name = main_owner_details[0].owner_name
                else:
                    main_owner_name = property_to_be_linked.property_owner_details[
                        0
                    ].owner_name

            verified_data = {
                "ward": {
                    "water_ward": self.ward,
                    "property_ward": property_to_be_linked.ward_no,
                    "verified": self.ward == property_to_be_linked.ward_no,
                },
                "consumer_name": {
                    "water_consumer_name": self.consumer_name,
                    "property_main_owner_name": main_owner_name,
                    "verified": self.consumer_name == main_owner_name,
                },
            }

            if not verified_data.get("ward").get("verified"):
                verified_data["ward"]["msg"] = _(
                    "Mismatch found for "
                    + bold("Ward")
                    + " in Property and Water Connection"
                )
            else:
                verified_data["ward"]["msg"] = bold("Ward") + _(
                    " Matched for Property and Water Connection"
                )

            if not verified_data.get("consumer_name").get("verified"):
                verified_data["consumer_name"]["msg"] = _(
                    "Mismatch found for "
                    + bold("Consumer Name")
                    + " in Property and Water Connection"
                )
            else:
                verified_data["consumer_name"]["msg"] = bold("Consumer Name") + _(
                    " Matched for Property and Water Connection"
                )

            self.set_onload("water_kyc_data", verified_data)
        else:
            frappe.msgprint(_("Please Enter Correct Property Id"))

    def get_credit_type(self):
        mode_type = ""
        if self.cash:
            credit_type = "Cash Payment"

        elif self.cheque:
            credit_type = "Cheque Payment"

        elif self.pos:
            credit_type = "POS Payment"

        elif self.upi:
            credit_type = "Online Mobile Payment"

        elif self.other:
            credit_type = "Other"

        return credit_type

    @frappe.whitelist()
    def update_data_via_smagara(self):
        update_applicants_details(
            self.water_connection,
            self.consumer_name,
            samgra=self.samgra,
            mobile_number=self.mobile_number,
            email_id=self.email_id,
            aadhar=self.aadhar,
        )

    @frappe.whitelist()
    def update_mobile_number(self, mobile_number):
        try:
            update_applicants_details(
                self.water_connection,
                self.consumer_name,
                mobile_number=mobile_number
            )
            self.set("mobile_number", mobile_number)
        except Exception as e:
            frappe.throw(_("Failed to update mobile number: {0}").format(str(e)))


def get_formatted_month_and_year(month, assessment_year):
    start_year, end_year = assessment_year.split("-")
    start_year = int(start_year)
    end_year = int(end_year)

    date_str = f"{start_year}-{int(month):02d}-01"
    date_obj = datetime.strptime(date_str, "%Y-%m-%d")
    formatted_month = date_obj.strftime("%B")

    if 1 <= int(month) <= 3:
        return formatted_month, str(start_year + 1)
    else:
        return formatted_month, str(start_year)


@frappe.whitelist()
def generate_summary_ledger_pdf(doc, report_based_on, language):
    doc = frappe.parse_json(doc)
    total_demand = 0
    total_collection = 0
    lang = language
    water_demand_table_name = get_demand_table_name(doc.ulb)
    # Fetch demands and collections
    demands = get_for_ledger_data(
        water_demand_table_name,
        "type",
        doc.water_connection,
        report_based_on,
        "cancelled",
        is_demand=True,
    )
    credits = get_for_ledger_data(
        "Water Credit",
        "credit_type",
        doc.water_connection,
        report_based_on,
        "deletion_status",
    )

    # Sort combined data by posting_date and assesment year
    if report_based_on == "posting_date":
        combined_data = sorted(demands + credits, key=lambda x: x["posting_date"])
    if report_based_on == "assessment_year":
        combined_data = sorted(demands + credits, key=lambda x: x["assessment_year"])

    # Prepare ledger data
    total_demand = 0.00
    total_collection = 0.00
    last_balance = 0.00

    # Process sorted data
    for record in combined_data:
        # Extract the period based on the report (either 'assessment_year' or 'month')
        if record.doctype == "Water Demand":
            record["demand_amount"] = round(record.ledger_amount, 2)
            total_demand += round(record.ledger_amount, 2)
            last_balance += record.ledger_amount
            record["balance"] = last_balance
        if record.doctype == "Water Credit":
            record["credit_amount"] = round(record.ledger_amount, 2)
            total_collection += round(record.ledger_amount, 2)
            last_balance -= record.ledger_amount
            record["balance"] = round(last_balance, 2)
            record["type"] = record.get("credit_type")

    if report_based_on == "assessment_year":
        combined_data = update_ledger_data_for_assessment_year(combined_data)

    if lang:
        frappe.local.lang = lang
    if len(combined_data) < 1:
        frappe.throw(_("No data available to generate the PDF."))
    # Render the HTML template based on report period
    if report_based_on == "assessment_year":
        html = render_template(
            "water_tax/water_tax/doctype/water_tax_cash_desk/summary_ledger_template.html",
            {
                "ledger_data": combined_data,
                "total_demand": total_demand,
                "total_collection": total_collection,
                "doc": doc,
            },
            lang,
        )
    else:
        html = render_template(
            "water_tax/water_tax/doctype/water_tax_cash_desk/water_cashdesk_monthalyledger.html",
            {
                "ledger_data": combined_data,
                "total_demand": total_demand,
                "total_collection": total_collection,
                "doc": doc,
            },
            lang,
        )

    # Generate PDF
    pdf = get_pdf(html)

    if pdf:
        # Return PDF as response
        frappe.local.response.filename = "summary_ledger.pdf"
        frappe.local.response.filecontent = pdf
        frappe.local.response.type = "download"
        frappe.local.response.content_type = "application/pdf"
        frappe.local.response.headers = {
            "Content-Disposition": "attachment; filename=summary_ledger.pdf"
        }
    else:
        frappe.throw(_("Pdf Not Generated"))


def update_ledger_data_for_assessment_year(data):
    from collections import defaultdict

    grouped_data = defaultdict(
        lambda: {"demand_amount": 0.0, "credit_amount": 0.0, "balance": 0.0}
    )
    for entry in data:
        year = entry["assessment_year"]

        if "demand_amount" in entry:
            grouped_data[year]["demand_amount"] += entry["demand_amount"]
        if "credit_amount" in entry:
            grouped_data[year]["credit_amount"] += entry["credit_amount"]

        # Update the balance to the latest one encountered
        grouped_data[year]["balance"] = entry["balance"]
        grouped_data[year]["assessment_year"] = year

    # Convert to list
    return list(grouped_data.values())


def get_for_ledger_data(
    doctype, type_field, water_id, report_based_on, delete_field, is_demand=False
):
    if report_based_on == "posting_date":
        group_by_condn = (
            f" group by reference_document, {report_based_on}, {type_field} "
        )
    else:
        group_by_condn = f" group by {report_based_on} "

    query = f"""
        select SUM(amount) as ledger_amount, {report_based_on}, remark,
            {type_field}, "{"Water Demand" if is_demand else doctype}" as doctype
        from `tab{doctype}` 
        WHERE water_id = "{water_id}" 
        and {delete_field} = 0
        and (
                reference_document_type not in (
                    "Water Connection",
                    "Water Reconnection",
                    "Water Disconnection",
                    "Water Missing Connection"
                )  
                or reference_document_type is null 
                or reference_document_type = ''
        )
        {group_by_condn}
        order by {report_based_on} ASC;
    """

    result = frappe.db.sql(query, as_dict=True, debug=True)
    return result


@frappe.whitelist()
def duplicate_receipt_pdf(doc, language, receipt_name=None, office_copy=False):
    lang = language
    if lang:
        frappe.local.lang = lang
    if receipt_name:
        doc = receipt_name
    html = render_template(
        "water_tax/water_tax/doctype/water_tax_cash_desk/water_cashdesk_duplicatereceipt.html",
        {"doc": doc, "office_copy": office_copy},
        lang,
    )

    # Generate PDF
    pdf = get_pdf(html)

    if pdf:
        # Return PDF as response
        frappe.local.response.filename = "water_paymentreceipt.pdf"
        frappe.local.response.filecontent = pdf
        frappe.local.response.type = "download"
    else:
        frappe.throw(_("Pdf Not Generated"))


@frappe.whitelist()
def billgenerate_receipt_pdf(doc, language, bill_format):
    lang = language
    bill_template_map = {
        (
            "173",
            "en",
        ): "water_tax/templates/print_formats/billprint_173_feature.html",
        (
            "174",
            "en",
        ): "water_tax/templates/print_formats/billprint_174_feature.html",
        (
            "173",
            "hi",
        ): "water_tax/templates/print_formats/173_water_hindi_bill.html",
        (
            "174",
            "hi",
        ): "water_tax/templates/print_formats/174_water_hindi_bill.html",
    }
    ulb = doc.get("ulb")
    html = bill_template_map.get((bill_format, lang))
    ulb_name = frappe.db.get_value("ULB", ulb, "ulb_name")
    if frappe.db.exists("Water ULB Representative Signature", {"ulb": ulb}):
        digi_signature = frappe.get_doc(
            "Water ULB Representative Signature", {"ulb": ulb}
        )
        SIGNATURE_MAP["signature_173"] = digi_signature.get("signature_173")
        SIGNATURE_MAP["signature_174"] = digi_signature.get("signature_174")
    current_month, current_year = get_current_period_details()
    logo_base64 = get_logo_base64(frappe.get_site_path("public", "files", "logo.png"))
    bill_data = get_data_bill_print_v2(
        ulb=ulb,
        month=current_month,
        assessment_year=current_year,
        water_id=doc.get("water_connection"),
    )
    
    #update if any things changed in water id
    get_updated_data_for_bill_print(bill_data, doc)

    if bill_data:
        bill_data = bill_data[0]
    else:
        frappe.throw(_("Bill Not Generated for Current Month"))

    html = render_template(
        html,
        {
            "doc": bill_data,
            "ulb_name": ulb_name,
            "digital_signature": SIGNATURE_MAP,
            "logo_base64":logo_base64
        },
    )

    # Generate PDF
    pdf = get_pdf(html)

    if pdf:
        # Return PDF as response
        frappe.local.response.filename = "water_bill.pdf"
        frappe.local.response.filecontent = pdf
        frappe.local.response.type = "download"
    else:
        frappe.throw(_("Pdf Not Generated"))

def get_updated_data_for_bill_print(bill_data, doc):
    # requirement Date: 24-July-2025
    # update the bill data with the latest details from the document
    bill_data[0]['consumer_name'] = doc.get('consumer_name')
    bill_data[0]['aadhar_number'] = doc.get('aadhar')
    bill_data[0]['mobile_number'] = doc.get('mobile_number')
    bill_data[0]['ward'] =  doc.get('ward')
    bill_data[0]['zone'] =  doc.get('zone')
    bill_data[0]['old_water_id'] = doc.get('old_water_id')
    bill_data[0]['address'] = doc.get('address')
    bill_data[0]['property_id'] = doc.get('property_id')

    # update the bill amounts with with the latest values 
    bill_data[0]['current_fees'] = doc.get('fees_amount', 0.00) 
    bill_data[0]['arrear_fees'] = doc.get('fees_amount_arrear', 0.00) 
    bill_data[0]['current_penalty'] = doc.get('penalty', 0.00) 
    bill_data[0]['arrear_penalty'] = doc.get('penalty_arrear', 0.00) 
    bill_data[0]['advance'] = doc.get('adv_paid', 0.00)

        
def create_cheque_log(doc):
    if doc.partial_payment:
        remaining_payable = doc.payment_received
    elif doc.advance_payment:
        frappe.throw(_("Please Enter Advance amount in full payment"))
    else:
        remaining_payable = doc.total_payable

    ccl = frappe.get_doc(
        {
            "doctype": "Water Cheque Payment",
            "cheque_issue_date": doc.cheque_issue_date,
            "cheque_number": doc.cheque_number,
            "account_holder_name": doc.account_holder_name,
            "bank_name": doc.bank_name,
            "status": "Pending",
            "source_doctype": "Water Tax Cash Desk",
            "source_id": doc.name,
            "water_connection": doc.water_connection,
            "user_id": frappe.session.user,
            "amount": remaining_payable,
            "mobile_no": doc.mobile_number,
            "ulb": doc.ulb,
        }
    )

    ccl.save(ignore_permissions=True)


def update_applicants_details(
    water_connection,
    applicant_name=None,
    samgra=None,
    mobile_number=None,
    email_id=None,
    aadhar=None,
):

    filters = {"parent": water_connection, "applicant_name_english": applicant_name}
    if samgra:
        frappe.db.set_value("Water Applicant Details", filters, "samagra_id", samgra)
    if mobile_number:
        frappe.db.set_value(
            "Water Applicant Details", filters, "mobile_number", mobile_number
        )
    if email_id:
        frappe.db.set_value("Water Applicant Details", filters, "email_id", email_id)
    if aadhar:
        frappe.db.set_value("Water Applicant Details", filters, "aadhar_number", aadhar)
    frappe.msgprint(_("Consumer details successfully updated"))


@frappe.whitelist()
def fetch_payment_receipt_data(water_connection):
    if not water_connection:
        frappe.throw(_("Please select a valid Consumer ID before proceeding."))
    data = frappe.get_list(
        "Water Tax Cash Desk",
        filters={
            "water_connection": water_connection,
            "bill_canceled": 0,
            "payment_status": "Completed",
        },
        fields=[
            "ulb",
            "owner",
            "name",
            "water_connection",
            "creation",
            "total_payable",
            "advance",
            "payment_received",
            "partial_payment",
            "zone",
            "ward",
            "consumer_name",
            "connection_type",
            "connection_usage_type",
            "connection_usage_sub_type",
            "connection_size",
            "cash",
            "cheque",
            "pos",
            "upi",
            "address",
            "mobile_number",
            "fees_amount_arrear",
            "fees_amount",
            "penalty",
            "penalty_arrear",
            "rebate_amount",
            "remarks",
            "mode_of_collection",
            "advance",
            "discount_amount",
            "discount_percentage_applicable",
            "previous_year_penalty",
            "total_penalty",
            "katta_posting",
            "katta_collection_user",
            "katta_no",
            "katta_receipt_no",
            "katta_receipt_date",
            "cheque_issue_date",
            "cheque_number",
            "account_holder_name",
            "bank_name",
            "cheque_status",
            "old_water_id",
            "total_current_dues",
            "other",
            "other_payment_type"
        ],
        order_by="creation desc",
    )

    for item in data:
        if item.partial_payment:
            item["amount"] = item["payment_received"]

        else:
            item["amount"] = (
                item["total_payable"]
                if item["total_payable"] > 0
                else (
                    item["payment_received"] + item["advance"]
                    if item["payment_received"] > 0
                    else item["advance"]
                )
            )

        item["formatted_date"] = frappe.utils.formatdate(item["creation"])

    credit_records = frappe.get_list(
        "Water Credit",
        filters={
            "water_id": water_connection,
            "reverse": 0,
            "deletion_status": 0,
            "reference_document_type": [
                "not in",
                [
                    "Water Connection",
                    "Water Disconnection",
                    "Water Reconnection",
                    "Water Missing Connection",
                    "Water Tax Cash Desk",
                    "Water Credit Modification",
                ],
            ],
        },
        fields=[
            "ulb",
            "name",
            "water_id as water_connection",
            "posting_date as creation",
            "amount",
            "ward",
            "zone",
            "credit_type",
            "remark as remarks",
            "owner",
        ],
        order_by="posting_date desc",
    )
    for credit_data in credit_records:
        credit_data["formatted_date"] = frappe.utils.formatdate(credit_data["creation"])
        credit_data["total_payable"] = credit_data.get("amount")
        credit_data["fees_amount"] = credit_data.get("amount")
        connection_details = credit_connection_details(
            credit_data["ulb"], credit_data["water_connection"]
        )
        credit_data["connection_type"] = connection_details.get("connection_type")
        credit_data["connection_usage_type"] = connection_details.get(
            "water_usage_type"
        )
        credit_data["connection_usage_sub_type"] = connection_details.get(
            "water_usage_sub_type"
        )
        credit_data["connection_size"] = connection_details.get("connection_size")
        credit_data["consumer_name"] = connection_details.get("consumer_name")
        credit_data["mobile_number"] = connection_details.get("mobile_number")
        credit_data["address"] = connection_details.get("address")
        credit_data["rebate_amount"] = 0
        credit_data["advance"] = 0
        credit_data["advance"] = 0
        credit_data["total_current_dues"]=0
        credit_data["discount_amount"] = 0
        if credit_data.get("credit_type") == "Cash Payment":
            credit_data["cash"] = 1
        if credit_data.get("credit_type") == "Cheque Payment":
            credit_data["cheque"] = 1
        if credit_data.get("credit_type") == "POS Payment":
            credit_data["pos"] = 1
        if credit_data.get("credit_type") == "Online Mobile Payment" or credit_data.get(
            "credit_type" == "Online Web Payment"
        ):
            credit_data["upi"] = 1
        data.append(credit_data)

    if not data:
        return {
            "success": False,
            "message": _("No transactions found for the selected Consumer ID."),
        }

    return {"success": True, "data": data}


def credit_connection_details(ulb, water_connection):
    con_data = frappe.get_list(
        "Water",
        filters={"name": water_connection, "ulb": ulb},
        fields=[
            "name",
            "water_usage_sub_type",
            "connection_size",
            "water_usage_type",
            "house_no_english",
            "locality_english",
        ],
    )
    for parent in con_data:
        house_no = parent.get("house_no_english", "")
        locality = parent.get("locality_english", "")
        parent["address"] = f"{house_no}, {locality}".strip(", ")
        applicant_details = frappe.get_all(
            "Water Applicant Details",
            filters={"parent": parent["name"]},
            fields=["applicant_name_english", "mobile_number"],
        )
        if applicant_details:
            parent["consumer_name"] = applicant_details[0].get("applicant_name_english")
            parent["mobile_number"] = applicant_details[0].get("mobile_number")
    return con_data[0] if con_data else {}


def get_ongoing_fiscal_year_label():
    today = getdate(nowdate())
    fy = frappe.db.get_value(
        "Fiscal Year",
        {"year_start_date": ["<=", today], "year_end_date": [">=", today]},
        ["year_start_date", "year_end_date"],
        as_dict=True,
    )
    if fy:
        start_year = fy.year_start_date.year
        end_year_short = str(fy.year_end_date.year)[-2:]
        return f"{start_year}-{end_year_short}"
    return None
