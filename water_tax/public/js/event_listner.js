let subscribe = () => {
    download_bill_print_zip_realtime_pop_up()
    defaulter_dowlaod_status_realtime_pop_up()
}

let download_bill_print_zip_realtime_pop_up = () => {
    frappe.realtime.on("download_bill_print_zip", (data) => {
        if (data.status == "completed" && data.user == frappe.session.user){
            let link = `<a href="${data.download_link}" download>${__("Click Here to Download File")}</a>`
            frappe.msgprint(__("Your Bills had been generated, ") + link)
        }
    })
}

let defaulter_dowlaod_status_realtime_pop_up = () => {
    frappe.realtime.on("defaulter_dowlaod_status", (data) => {
        if (data.status == "completed" && data.user == frappe.session.user){
            let link = `<a href="${data.download_link}" download>${__("Click Here to Download File")}</a>`
            frappe.msgprint(__("Defaulter list had been generated, ") + link)
        }
    })
}

$(document).ready(function() {
    subscribe();
});


