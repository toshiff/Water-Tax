frappe.pages["water-application-details"].on_page_show = function (wrapper) {
  $(wrapper).empty();
  var page = frappe.ui.make_app_page({
    parent: wrapper,
    title: __("Water Track Application"),
    single_column: true,
  });
  // Fetch the application_no from the URL query parameters
  const urlParams = new URLSearchParams(window.location.search);
  const application_no = urlParams.get("application_no");

  $(page.body).addClass("page-layout-main-section");

  if (application_no) {
    frappe.call({
      method:
        "water_tax.water_tax.page.water_track_application.water_track_application.get_application_details",
      args: { application_no: application_no },
      callback: function (r) {
        if (r.message) {
          const frm = { doc: r.message };
          display_application_details(frm, page);
        } else {
          frappe.msgprint(__("Application details not found."));
        }
      },
    });
  } else {
    frappe.msgprint(__("No application number provided."));
  }
};

function display_application_details(frm, page) {
  // Generate and append action buttons for tabs
  const action_button = generate_action_button_html(frm);
  $(action_button).appendTo(page.body);

  // Generate the HTML for workflow and application details, but do not append them directly
  const workflow_html = generate_workflow_html(frm);
  const details_html = generate_application_details_html(frm);

  // Wrap the generated content in divs with specific IDs and append them to the page body
  const contentDiv = `
    <div id="workflow_content">${workflow_html}</div>
    <div id="details_content" style="display:none">${details_html}</div>
  `;
  $(contentDiv).appendTo(page.body);

  // Handle tab switching
  $(".btn-group-custom .btn").click(function () {
    const target = $(this).data("target");
    $(".btn-group-custom .btn").removeClass("active");
    $(this).addClass("active");

    if (target === "sb1") {
      $("#workflow_content").hide();
      $("#details_content").show();
    } else {
      $("#details_content").hide();
      $("#workflow_content").show();
    }
  });
}

function generate_action_button_html(frm) {
  return `
    <style>
      .btn-group-custom .btn {
        border: 1px solid #164897;
        box-shadow: none !important;
      }
      .btn-group-custom .btn:first-child {
        border-top-left-radius: 10px;
        border-bottom-left-radius: 10px;
      }
      .btn-group-custom .btn:last-child {
        border-top-right-radius: 10px;
        border-bottom-right-radius: 10px;
      }
      .btn-group-custom .btn.active {
        background-color: #164897;
        color: white;
      }
      .btn-group-custom .btn:not(.active) {
        background-color: white;
        color: #164897;
      }
      .btn-group-custom .btn:hover {
        background-color: #164897;
        color: white;
      }
    </style>
    <div class="container mt-4">
      <div class="d-flex justify-content-end">
        <div class="btn-group btn-group-custom" role="group">
          <button type="button" class="btn active" data-target="sb2">${__("Workflow")}</button>
          <button type="button" class="btn" data-target="sb1">${__("Application Detail")}</button>
        </div>
      </div>
    </div>
  `;
}

function generate_workflow_html(frm) {
  const workflowHtml = `
		<div class="container">
			<div class="row">
				<div class="col-md-12">
					<h5>${__("Workflow / Attachment")}</h5>
					<div class="row">
						<div class="col-md-3">
							<label>${__("Application Number")}</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
                frm.doc.name || ""
              }" readonly>
						</div>
						<div class="col-md-3">
							<label>${__("City / ULB")}</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
                frm.doc.ulb_name || frm.doc.ulb || ""
              }" readonly>
						</div>
						<div class="col-md-3">	
							<label>${__("Applied By")}</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="ULB" readonly>
						</div>
					</div>
				</div>
			</div>
			<hr>
			<div class="row">
				<div class="col-md-12">
					<h5>${__("Workflow")}</h5>
					<table class="table table-bordered">
					<label>${__("Application Attachment")}</label>
						<thead style="background-color: #eef2ff; color: #000000;">
							<tr>
								<th>${__("User ID / Name")}</th>
								<th>${__("Remarks")}</th>
								<th>${__("Date/Time")}</th>
								<th>${__("Verification Type")}</th>
								<th>${__("Status")}</th>
								<th>${__("Attachment")}</th>
							</tr>
						</thead>
						<tbody>
							${generateWorkflowRows(frm)}
						</tbody>
					</table>
				</div>
			</div>
		</div>
	`;

  return workflowHtml;
}

function generate_application_details_html(frm) {
  const applicationDetailsHtml = `
		<div class="container">
			<div class="row">
				<div class="col-md-12">
					<h5>${__("Application Details")}</h5>
					<div class="row">
						<div class="col-md-3">
							<label>${__("City/ULB")}</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
                frm.doc.ulb_name || frm.doc.ulb || ""
              }" readonly>
						</div>
						<div class="col-md-3">
							<label>${__("Application Number")}</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
                frm.doc.name
              }" readonly>
						</div>
					</div>
					<div class="row mt-4">
						<div class="col-md-3">
							<label>${__("Processed By")}</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.property ? 'Property ID' : frm.doc.rental ? 'Rental ID' : (!frm.doc.property && !frm.doc.rental ? 'Without Property ID/Rental ID' : '')}" readonly>
						</div>
						<div class="col-md-3">
							<label>${__("Reason")}</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.reason || ""}" readonly>
						</div>
						<div class="col-md-3">
							<label>${__("Remark")}</label>
							<input style="background-color: #f3f3f3;" type="text" class="form-control" value="${frm.doc.remarks || ""}" readonly>
						</div>
					</div>
				</div>
			</div>
			<hr>
			<div class="row">
				<div class="col-md-12">
					<h5>${__("Owner Details")}</h5>
					<table class="table table-bordered">
						<thead style="background-color: #eef2ff; color: #000000;">
							<tr>
								<th>${__("Applicant Name (E)")}</th>
								<th>${__("Applicant Name (H)")}</th>
								<th>${__("Father / Husband Name (E)")}</th>
								<th>${__("Father / Husband Name (H)")}</th>
								<th>${__("Mobile Number")}</th>
								<th>${__("Email ID")}</th>
								<th>${__("Samagra ID")}</th>
								<th>${__("Aadhar Number")}</th>
							</tr>
						</thead>
						<tbody>
							${generateOwnerDetailsRows(frm)}
						</tbody>
					</table>
				</div>
			</div>
			<hr>
			<!-- Connection Address Section -->
  <div class="row">
    <div class="col-md-12">
      <h5>${__("Connection Address")}</h5>
      <div class="row mt-2">
        <div class="col-md-3">
          <label>${__("House No")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.house_no_english || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Locality")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.locality_english || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Zone")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.zone_name || frm.doc.zone || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Ward")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.ward_name || frm.doc.ward || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Colony")} <span style="color: red;">*</span></label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.colony_name || frm.doc.colony || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("City")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.city || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Postal Code")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.postal_code || ""
          }" readonly>
        </div>
      </div>
    </div>
  </div>
  
  <hr>
  
  <!-- Correspondence Address Section -->
			<div class="row">
    <div class="col-md-12">
      <h5>${__("Correspondence Address")}</h5>
      <div class="row mt-2">
        <div class="col-md-3">
          <label>${__("House No")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.house_no_english || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Locality")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.locality_english || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Zone")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.zone_name || frm.doc.zone || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Ward")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.ward_name || frm.doc.ward || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Colony")} <span style="color: red;">*</span></label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.colony_name || frm.doc.colony || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("City")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.city || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Postal Code")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.postal_code || ""
          }" readonly>
        </div>
      </div>
    </div>
  </div>
</div>
			<hr>
			<!-- water connection & usage details Section -->
			<div class="row">
    <div class="col-md-12">
      <h5>${__("Water Connection & Usage Details")}</h5>
      <div class="row mt-2">
        <div class="col-md-3">
          <label>${__("Property Type")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.property_type || ""
          }" readonly>
        </div>
        <div class="col-md-3">
          <label>${__("Connection Type")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.connection_type || ""
          }" readonly>
        </div>
        <div class="col-md-3">
          <label>${__("Usage Type")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.water_usage_type || ""
          }" readonly>
        </div>
        <div class="col-md-3">
          <label>${__("Usage Sub Type")} </label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.water_usage_sub_type || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Billing Type")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.billing_type || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Connection Size")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.connection_size || ""
          }" readonly>
        </div>
        <div class="col-md-3 mt-2">
          <label>${__("Rate")}</label>
          <input style="background-color: #f3f3f3;" type="text" class="form-control" value="${
            frm.doc.rate || ""
          }" readonly>
        </div>
      </div>
    </div>
  </div>
</div>
		</div>
	`;

  return applicationDetailsHtml;
}

function generateWorkflowRows(frm) {
  
  const approvalAttachment = frm.doc.approval_attachment || [];
  let rows = "";

  approvalAttachment.forEach(function (item) {
    var approval_attachment = item.attachment
      ? `<a href="${item.attachment}" target="_blank"><h5>View/Download</h5></a>`
      : "";
    rows += `
			<tr>
				<td>${item.action_by || ""}</td>
				<td>${item.remark || ""}</td>
				<td>${item.submittedcomment_datetime || ""}</td>
        <td>${item.verification_type || ""}</td>
				<td>${item.status || ""}</td>
				<td>${approval_attachment || ""}</td>
			</tr>
		`;
  });
  return rows;
}
function generateOwnerDetailsRows(frm) {
  var owner_details = frm.doc.details_of_applicant || [];
  var rows = "";

  owner_details.forEach(function (item) {
    rows += `
      <tr>
        <td>${item.applicant_name_english || ""}</td>
        <td>${item.applicant_name_hindi || ""}</td>
        <td>${item.father_husband_name_english || ""}</td>
        <td>${item.father_husband_name_hindi || ""}</td>
        <td>${item.email_id || ""}</td>
        <td>${item.mobile_number || ""}</td>
        <td>${item.aadhar_number || ""}</td>
        <td>${item.samagra_id || ""}</td>
      </tr>
    `;
  });

  return rows;
}
