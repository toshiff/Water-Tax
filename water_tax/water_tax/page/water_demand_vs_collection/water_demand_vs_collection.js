frappe.pages['water-demand-vs-collection'].on_page_show = function(wrapper) {
	frappe.require([
		'/assets/property_tax/js/vue.global.prod.js',
		'/assets/property_tax/js/flatpickr.min.js',
		'/assets/property_tax/js/flatpickr.min.css'
	], () => {
	$(wrapper).empty();
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __('Demand vs Collection'),
		single_column: true
	});
	const el = $(`<div id="my-app"></div>`).appendTo(page.body).get(0);
	const app = Vue.createApp({
			components: {
				MultiLevelHeaderTable: window.property_tax.MultiLevelHeaderTable,
				SearchableSelectInput: window.property_tax.SearchableSelectInput
			},
			data() {
				return {
					headers: [
						{
							label: '',
							children: [
								{ key: 'division_name', label: frappe_translation.__('Division'), minWidth: 300 },
								{ key: 'ulb', label: __('ULB'), minWidth: 300 },
								{ key: 'ulb_name', label: __('ULB Name'), minWidth: 300 },
								{ key: 'district_name', label: __('District'), minWidth: 300 }
							]
						},
						{
							label: frappe_translation.__('Demand'),
							children: [
								{ key: 'current_year_demand', label: frappe_translation.__('Current Demand'), minWidth: 150 },
								{ key: 'arrear_demand', label: frappe_translation.__('Arrear') },
								{ key: 'total_demand', label: frappe_translation.__('Total Demand'), minWidth: 150 }
							]
						},
						{
							label: frappe_translation.__('Collection'),
							children: [
								{ key: 'current_year_collection', label: frappe_translation.__('Current Collection'), minWidth: 150 },
								{ key: 'arrear_collection', label: frappe_translation.__('Arrear Collection'), minWidth: 150 },
								{ key: 'total_collection', label: frappe_translation.__('Total Collection'), minWidth: 150 },
							]
						},
						{
							label: 'Mode of Collection',
							children: [
								{ key: 'upi_amount', label: frappe_translation.__('Collection through UPI'), minWidth: 150 },
								{ key: 'cq_amount', label: frappe_translation.__('Collection through Cheque'), minWidth: 150 },
								{ key: 'pos_amount', label: frappe_translation.__('Collection through POS'), minWidth: 150 },
								{ key: 'cs_amount', label: frappe_translation.__('Collection through Cash'), minWidth: 150 },
								{ key: 'other_amount', label: frappe_translation.__('Collection through Other Method'), minWidth: 150 },
							]
						},
					],
					rows: [],
					division_list: [],
					ulb_list: [],
					mapped_ulb_data: [],
					selectedAssessmentYear: '',
					assessmentYears: [],
					selectedDivision: '',
					selectedULB: '',
					demandMonth: '',
					collectionFromDate: '',
					collectionToDate: '',
					months: [
							{ name: "January", value: "10" },
							{ name: "February", value: "11" },
							{ name: "March", value: "12" },
							{ name: "April", value: "1" },
							{ name: "May", value: "2" },
							{ name: "June", value: "3" },
							{ name: "July", value: "4" },
							{ name: "August", value: "5" },
							{ name: "September", value: "6" },
							{ name: "October", value: "7" },
							{ name: "November", value: "8" },
							{ name: "December", value: "9" },
						],
				};
			},
			methods: {
				handleUpdate({ rowIdx, key, value }) {
					this.rows[rowIdx][key] = value;
				},
				handle_search() {
					this.fetch_data();

				},
				fetch_data() {
					frappe.call({
						method: "water_tax.water_tax.page.water_demand_vs_collection.water_demand_vs_collection.get_demand_vs_collection",
						args: {
							"ulb": this.selectedULB,
							"assessment_year": this.selectedAssessmentYear,
							"division": this.selectedDivision,
							"demand_month": this.demandMonth,
							"from_date": this.collectionFromDate || "",
							"to_date": this.collectionToDate || ""
						},
						callback: (r) => {
							if (r.message) {
								this.rows = r.message;
							}
						}
					});
				},

				handledemandMonthChange() {
					this.rows = [];
					const newMonth = this.demandMonth;

					const months = [
						"1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"
					];

					const monthIndex = months.indexOf(newMonth);

					if (monthIndex === -1 || !this.selectedAssessmentYear) {
						this.collectionFromDate = '';
						this.collectionToDate = '';
						return;
					}

					const yearParts = this.selectedAssessmentYear.split('-');
					const startYear = parseInt(yearParts[0]);
					const endYear = parseInt('20' + yearParts[1]);
					const fiscalToCalendarMonth = (fiscalMonthIndex) => (fiscalMonthIndex + 3) % 12;

					const calendarMonth = fiscalToCalendarMonth(monthIndex);

					const year = (calendarMonth >= 0 && calendarMonth <= 2) ? endYear : startYear;

					const firstDay = new Date(year, calendarMonth, 1);
					const lastDay = new Date(year, calendarMonth + 1, 0);

					const formatDate = (dateObj) => {
						const yyyy = dateObj.getFullYear();
						const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
						const dd = String(dateObj.getDate()).padStart(2, '0');
						return `${yyyy}-${mm}-${dd}`;
					};

					this.collectionFromDate = formatDate(firstDay);
					this.collectionToDate = formatDate(lastDay);
				},

				async handle_export() {
					const params = new URLSearchParams({
						ulb: this.selectedULB || "",
						assessment_year: this.selectedAssessmentYear || "",
						division: this.selectedDivision || "",
						demand_month: this.demandMonth || "",
						from_date: this.collectionFromDate || "",
						to_date: this.collectionToDate || "",
						export_excel: 1
					});

					const url = `/api/method/water_tax.water_tax.page.water_demand_vs_collection.water_demand_vs_collection.get_demand_vs_collection?${params}`;
					window.open(url, '_blank');
				}

			},
			mounted() {
				frappe.call({
					method: "water_tax.water_tax.page.water_demand_vs_collection.water_demand_vs_collection.search_filter",
					callback: (r) => {
						if (r.message) {
							this.division_list = [{ name: "All", value: "" }, ...r.message.divisions];
							this.mapped_ulb_data = r.message.mapped_ulb_data;
							this.mapped_division_data = r.message.mapped_division_data;
							this.ulb_list = [{ name: "All", value: "" }, ...Object.values(this.mapped_ulb_data).flat()];
							this.assessmentYears = r.message.assessment_year;
							this.selectedAssessmentYear = r.message.current_fiscal_year;
						}
					}
				});

				flatpickr(this.$refs.fromDateRef, {
					dateFormat: "d/m/Y",
					defaultDate: this.from_date,
					onChange: (selectedDates, dateStr) => {
						this.from_date = dateStr;
					}
				});

				flatpickr(this.$refs.toDateRef, {
					dateFormat: "d/m/Y",
					onChange: (selectedDates, dateStr) => {
						this.to_date = dateStr;
					}
				});
				
			},
			watch: {
				selectedDivision: {
					handler(newVal) {
						this.rows = [];
						if (newVal === 'all' || newVal === '') {
							this.ulb_list = [{ name: "All", value: "" }, ...Object.values(this.mapped_ulb_data).flat()];
							return;
						}

						const matchingULBs = this.mapped_ulb_data[newVal] || [];
						this.ulb_list = [{ name: "All", value: "" }, ...matchingULBs];

						const ulbExistsInDivision = matchingULBs.some(
							ulb => ulb.value === this.selectedULB
						);
						if (!ulbExistsInDivision) {
							this.selectedULB = '';
						}
					},
					immediate: true
				},
				selectedULB: {
					handler(newVal) {
						this.rows = [];
						if (!newVal || newVal === 'all') return;

						for (const [divisionCode, ulbs] of Object.entries(this.mapped_ulb_data)) {
							if (ulbs.some(ulb => ulb.value === newVal)) {
								if (this.selectedDivision !== divisionCode) {
									this.selectedDivision = divisionCode;
								}
								break;
							}
						}
					}
				},

				demandMonth: 'handledemandMonthChange',
				selectedAssessmentYear: 'handledemandMonthChange',

				collectionFromDate: {
					handler() {
						this.rows = [];
					}
				},
				collectionToDate: {
					handler() {
						this.rows = [];
					}
				}

			},
			computed: {
				ulbOptions() {
					return this.ulb_list.map(ulb => `${ulb.name} - ${ulb.ulb_name}`);
				}
			},

			template: `
				<div class="p-0 bg-white p-4 rounded-lg">
					<div class="row gy-3">
						<searchable-select-input
							label=${__("Assessment Year")}
							:options="assessmentYears"
							v-model="selectedAssessmentYear"
							:label-keys="['name']"
                            value-key="name"
							:value="selectedAssessmentYear"
						/>

						<searchable-select-input
							label=${__("Division")}
							:options="division_list"
							v-model="selectedDivision"
						/>
						
						<searchable-select-input
							label=${__("ULB")}
							:options="ulb_list"
							v-model="selectedULB"
						/>

						<div class="wt-form-group col-md-2">
							<label class="font-weight-bold text-primary mb-1">${__("Demand Month")}</label>
							<select class="form-control form-control-sm wt-custom-select" v-model="demandMonth" @change="handledemandMonthChange">
								<option value="">All</option>
								<option v-for="month in months" :value="month.value">{{ month.name }}</option>
							</select>
						</div>


						<div class="wt-form-group col-md-2">
							<label class="font-weight-bold text-primary mb-1">${__("Collection From Date")}</label>
							<input type="text" ref="fromDateRef" class="form-control form-control-sm" v-model="collectionFromDate" />
						</div>

						<div class="wt-form-group col-md-2">
							<label class="font-weight-bold text-primary mb-1">${__("Collection To Date")}</label>
							<input type="text" ref="toDateRef" class="form-control form-control-sm" v-model="collectionToDate" />
						</div>

					</div>

					<div class="d-flex justify-content-end mt-3 mb-3">
						<!-- Search Button -->
						<button
							type="button"
							class="btn btn-primary px-4 py-1 shadow d-inline-flex flex-row-reverse align-items-center gap-2 me-3"
							@click="handle_search"
						>
							<span class="fw-semibold-wt">${__("Search")}</span>
							<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="white" viewBox="0 0 24 24">
								<path d="M21.71 20.29l-4.388-4.388A8.96 8.96 0 0019 11a9 9 0 10-9 9 8.96 8.96 0 004.902-1.678l4.388 4.388a1 1 0 001.42-1.42zM4 11a7 7 0 1114 0 7 7 0 01-14 0z"/>
							</svg>
						</button>

						<!-- Export Button -->
						<button
							type="button"
							class="btn btn-success px-4 py-1 shadow-sm d-inline-flex align-items-center gap-2 ml-4"
							@click="handle_export"
							v-if="rows.length">
							<span class="fw-semibold-wt"><i class="fa fa-file-excel-o" aria-hidden="true"></i>${__("Excel")}</span>
						</button>
					</div>

					<p v-if="rows.length" style="background-color: #e8f0fe; color: #1a237e; padding: 10px 16px; border-left: 4px solid #1a73e8; font-size: 14px; border-radius: 4px; margin-bottom: 20px;">
						<strong>${__("Note")}:</strong> ${__("All monetary values are shown in")} <strong>${__("Lakhs")}</strong>. ${__("For example, ₹1,00,00,000 (1 crore) is displayed as")} <strong>100</strong>.
					</p>

					<MultiLevelHeaderTable
						:headers="headers"
						:data="rows"
						:editable="true"
						@update-data="handleUpdate"
						:showPagination="false"
					/>
				</div>
			`
		});

		app.component('wt-searchable-select-input', window.property_tax.SearchableSelectInput);
		app.mount(el);
	});
}