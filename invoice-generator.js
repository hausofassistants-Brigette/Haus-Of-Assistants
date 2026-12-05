import { jsPDF } from "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm";

const money = new Intl.NumberFormat("en-AU",{style:"currency",currency:"AUD"});
const limit = 40;
export function threeBusinessDays(issue) {
  const date = new Date(issue + "T12:00:00Z");
  if (Number.isNaN(+date)) return "";
  let remaining = 3;
  while (remaining) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDay() % 6 !== 0) remaining--;
  }
  return date.toISOString().slice(0,10);
}

export function invoiceTotal(items) {
  return items.reduce((cents, item) => cents + Math.round(Number(item.quantity) * Math.round(Number(item.rate) * 100)), 0) / 100;
}

const shownDate = date => date?.split("-").reverse().join(" / ") || "—";

export async function buildInvoicePdf(invoice, brand) {
  const document = new jsPDF();
  const data = invoice.generated;
  const image = new Image();
  image.src = "/invoice-logo.png";
  await image.decode();
  document.addImage(image,"PNG",17,10,38,38);
  document.setFontSize(24).text("INVOICE",190,21,{align:"right"});
  document.setFontSize(10).text([
    "Invoice No.  " + invoice.invoice_number,
    "Issue Date   " + shownDate(invoice.issue_date),
    "Due Date     " + shownDate(invoice.due_date)
  ],190,29,{align:"right"});
  document.setDrawColor(109,92,77).line(17,51,193,51);
  document.setFont("helvetica","bold").text("FROM",17,59).text("BILL TO",110,59);
  document.setFont("helvetica","normal");
  const sender = document.splitTextToSize([brand.business,brand.name,"ABN: " + brand.abn,brand.email].join("\n"),80);
  const recipient = document.splitTextToSize(Object.values(data.billing).filter(Boolean).join("\n"),82);
  document.text(sender,17,66).text(recipient,110,66);
  let y = 71 + Math.max(sender.length,recipient.length) * 4;
  if(data.start) {
    document.text("Service period   " + shownDate(data.start) + " – " + shownDate(data.end),17,y);
    y += 8;
  }
  function header() {
    document.setFillColor(235,227,219).rect(17,y,176,8,"F");
    document.setFont("helvetica","bold");
    document.text("DESCRIPTION",19,y+5.5);
    ["QTY","RATE","GST","AMOUNT"].forEach((label,i)=>document.text(label,[114,140,163,190][i],y+5.5,{align:"right"}));
    document.setFont("helvetica","normal");
    y += 13;
  }
  header();
  for(const item of data.items) {
    const lines = document.splitTextToSize(item.description,84);
    if(y + lines.length*4 > 264) { document.addPage(); y=22; header(); }
    document.text(lines,19,y);
    [String(item.quantity),money.format(item.rate),"$0.00",money.format(invoiceTotal([item]))].forEach((label,i)=>document.text(label,[114,140,163,190][i],y,{align:"right"}));
    y+=Math.max(9,lines.length*4+4);
  }
  if(y>201) { document.addPage(); y=25; }
  const amount = money.format(invoiceTotal(data.items));
  for(const [label,value] of [["Subtotal",amount],["GST","$0.00"],["TOTAL",amount],["Amount Due",money.format(Math.max(0,invoiceTotal(data.items)-Number(invoice.amount_paid||0)))]]) {
    document.text(label,138,y).text(value,190,y,{align:"right"});
    y+=7;
  }
  y+=5;
  document.line(17,y,193,y);
  document.setFont("helvetica","bold").text("PAYMENT DETAILS",17,y+9).text("NOTES",110,y+9);
  document.setFont("helvetica","normal");
  document.text(["Account Name: "+brand.account_name,"BSB: "+brand.bsb,"Account: "+brand.account_number,"Reference: "+invoice.invoice_number],17,y+16);
  document.text(["Thank you for your business x","Payment terms: 3 business days"],110,y+16);
  return document;
}

export function setupInvoiceGenerator(context) {
  const { $, esc, supabase, showModal, closeModal, flash } = context;
  let previewUrl;
  async function brand() {
    const {data,error}=await supabase.from("invoice_brand").select("details").single();
    if(error) throw error;
    return data.details;
  }
  async function pdf(invoice, download) {
    try {
      const doc=await buildInvoicePdf(invoice,await brand());
      if(download) return doc.save(invoice.invoice_number+".pdf");
      if(previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl=URL.createObjectURL(doc.output("blob"));
      showModal(`<h2>Invoice preview</h2><iframe class="portal-preview-frame" title="Invoice PDF" src="${previewUrl}"></iframe><button class="mini" id="invoice-preview-download">Download PDF</button>`,true);
      $("invoice-preview-download").onclick=()=>doc.save(invoice.invoice_number+".pdf");
    } catch(error) { flash(error.message); }
  }

  function edit(invoice, duplicate=false) {
    const clients=context.clients();
    if(!clients.length) return flash("Add a client before creating an invoice.");
    const data=invoice?.generated || {};
    const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Australia/Brisbane"}).format(new Date());
    const issue=invoice?.issue_date||today;
    const number=(!duplicate&&invoice?.invoice_number)||"INV-"+crypto.randomUUID().toUpperCase().replaceAll("-","").slice(0,16);
    showModal(`<h2>${invoice&&!duplicate?"Edit draft":"Create invoice"}</h2><p class="muted">${number} · Private draft</p>
      <form id="invoice-generator-form">
      <label>Client<select name="client_id">${clients.map(c=>`<option value="${c.client_id}" ${invoice?.client_id===c.client_id?"selected":""}>${esc(c.company_name||c.full_name)}</option>`).join("")}</select></label>
      <div class="muted small" id="invoice-billing"></div>
      <div class="two-col"><label>Service period start<input name="start" type="date" required value="${esc(data.start)}"></label><label>Service period end<input name="end" type="date" required value="${esc(data.end)}"></label>
      <label>Issue date<input name="issue_date" required type="date" value="${esc(issue)}"></label><label>Due date<input name="due_date" required type="date" value="${esc(invoice?.due_date||threeBusinessDays(issue))}"></label></div>
      <div id="invoice-line-items"></div><button class="mini" type="button" id="invoice-add-item">+ Add line item</button>
      <p id="invoice-total"></p><p class="muted small">GST $0.00 · AUD</p><div class="table-actions"><button class="primary" type="submit">Save private draft</button><button class="mini" type="submit" value="preview">Preview PDF</button></div></form>`);
    const form=$("invoice-generator-form");
    const billing=()=>{
      const c=clients.find(client=>client.client_id===form.elements.client_id.value);
      return c?{company:c.company_name,contact:c.full_name,address:c.billing_address,email:c.email,phone:c.phone}:{};
    };
    const showBilling=()=>{$("invoice-billing").textContent=Object.values(billing()).filter(Boolean).join(" · ");};
    form.elements.client_id.onchange=showBilling;
    showBilling();
    form.elements.issue_date.onchange=()=>{form.elements.due_date.value=threeBusinessDays(form.elements.issue_date.value);};
    function collect() {
      return Array.from($("invoice-line-items").children,row=>({
        description:row.querySelector("[name=description]").value.trim(),
        quantity:Number(row.querySelector("[name=quantity]").value),
        rate:Number(row.querySelector("[name=rate]").value)
      }));
    }
    const updateTotal=()=>{$("invoice-total").textContent="Total "+money.format(invoiceTotal(collect()));};
    function addRow(item={description:"",quantity:1,rate:""}) {
      if($("invoice-line-items").children.length>=limit) return;
      const row=document.createElement("fieldset");
      row.className="invoice-line";
      row.innerHTML=`<label>Description<input name="description" required maxlength="300" value="${esc(item.description)}"></label>
        <label>Qty / hours<input name="quantity" type="number" required step=".01" min=".01" max="9999" value="${esc(item.quantity)}"></label>
        <label>Rate / package (AUD)<input name="rate" type="number" required step=".01" min="0" max="999999" value="${esc(item.rate)}"></label>
        <button class="mini" type="button">Remove</button>`;
      row.querySelector("button").onclick=()=>{if($("invoice-line-items").children.length>1)row.remove(); updateTotal();};
      $("invoice-line-items").append(row);
      updateTotal();
    }
    (data.items||[undefined]).forEach(addRow);
    $("invoice-add-item").onclick=()=>addRow();
    $("invoice-line-items").oninput=updateTotal;
    form.onsubmit=async event=>{
      event.preventDefault();
      const values=Object.fromEntries(new FormData(form));
      if(values.end<values.start||values.due_date<values.issue_date) return flash("Check the service period and due date.");
      const items=collect();
      if(items.some(i=>!i.description))return flash("Enter a description for each line item.");
      const row={client_id:values.client_id,invoice_number:number,issue_date:values.issue_date,due_date:values.due_date,status:"Draft",
        created_by:context.session().user.id,amount:invoiceTotal(items),description:items.map(i=>i.description).join(", "),
        generated:{start:values.start,end:values.end,items,billing:billing()}};
      if(event.submitter?.value==="preview") {
        const state={...row,id:invoice?.id};
        try {
          const doc=await buildInvoicePdf(state,await brand());
          if(!form.isConnected)return;
          const prior=form.querySelector("iframe");
          if(prior) prior.remove();
          if(previewUrl) URL.revokeObjectURL(previewUrl);
          previewUrl=URL.createObjectURL(doc.output("blob"));
          const frame=document.createElement("iframe");
          frame.className="portal-preview-frame";frame.title="Invoice PDF";frame.src=previewUrl;form.append(frame);
        } catch(error) {flash(error.message);}
        return;
      }
      event.submitter.disabled=true;
      const table=supabase.from("invoices");
      const result=invoice&&!duplicate?await table.update(row).eq("id",invoice.id).eq("status","Draft").select("id").single():await table.insert(row);
      if(result.error){event.submitter.disabled=false; return flash(result.error.message);}
      closeModal();
      await context.reload();
      flash("Private draft saved.",true);
    };
  }
  async function publish(invoice) {
    if(!confirm("Publish this invoice to the selected fictional client and record a simulated email?")) return;
    const {error}=await supabase.rpc("publish_beta_invoice",{wanted:invoice.id});
    if(error)return flash(error.message);
    await context.reload();
    flash("Published to the test client. Email recorded as simulated.",true);
  }
  return {edit,pdf,publish};
}
