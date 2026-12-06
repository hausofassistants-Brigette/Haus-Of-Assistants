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
  const document = new jsPDF({format:"letter"});
  document.setProperties({title:invoice.invoice_number+" | Haus Of Assistants"});
  const data = invoice.generated;
  const image = new Image();
  image.src = "/invoice-logo.png";
  await image.decode();
  document.addImage(image,"PNG",16.5,14,64.8,64.8);
  document.setFont("helvetica","bold").setFontSize(27).text("INVOICE",199,27,{align:"right"});
  document.setFontSize(8).text("Invoice No.  " + invoice.invoice_number,199,33,{align:"right"});
  document.setFont("helvetica","normal").setFontSize(7.5).text([
    "Issue Date:  " + shownDate(invoice.issue_date),
    "Due Date:  " + shownDate(invoice.due_date)
  ],199,38,{align:"right"});
  document.setDrawColor(17).setLineWidth(.25).line(16.5,82,199,82);
  document.setFont("helvetica","bold").setFontSize(6.5).text("FROM",16.5,89).text("BILL TO",110,89);
  document.setFont("helvetica","normal").setFontSize(8);
  const sender = document.splitTextToSize([brand.business,brand.name,"ABN: " + brand.abn,brand.email].join("\n"),85);
  const {company,contact,address,email,phone}=data.billing||{};
  const recipient = document.splitTextToSize([company,contact,address,email,phone].filter(Boolean).join("\n"),85);
  document.text(sender,16.5,94).text(recipient,110,94);
  let y = 96 + Math.max(sender.length,recipient.length) * 3.3;
  if(data.start) {
    document.text("Service period   " + shownDate(data.start) + " – " + shownDate(data.end),17,y);
    y += 8;
  }
  const columns=[16.5,97,117,145,172,199];
  function header() {
    document.setFillColor(17).rect(columns[0],y,182.5,7,"F");
    document.setTextColor(255).setFontSize(7).setFont("helvetica","bold");
    document.text("DESCRIPTION",columns[0]+2,y+4.5);
    ["QTY","RATE","GST","AMOUNT"].forEach((label,i)=>{
      document.text(label,(columns[i+1]+columns[i+2])/2,y+4.5,{align:"center"});
    });
    document.setTextColor(17).setFont("helvetica","normal").setFontSize(7.5);
    y += 7;
  }
  header();
  const rows=[...data.items];
  while(rows.length<4)rows.push(null);
  for(const item of rows) {
    const lines = document.splitTextToSize(item?.description||"",columns[1]-columns[0]-4);
    const rowHeight=Math.max(6,lines.length*3.2+3);
    if(y+rowHeight>257){document.addPage();y=18;header();}
    document.setDrawColor(222).line(columns[0],y+rowHeight,199,y+rowHeight);
    if(item){
      document.text(lines,columns[0]+2,y+4);
      [String(item.quantity),money.format(item.rate),"$0.00",money.format(invoiceTotal([item]))].forEach((label,i)=>document.text(label,columns[i+2]-2,y+4,{align:"right"}));
    }
    y+=rowHeight;
  }
  if(y>207){document.addPage();y=22;}
  y+=6;
  const amount = money.format(invoiceTotal(data.items));
  const due = money.format(Math.max(0,invoiceTotal(data.items)-Number(invoice.amount_paid||0)));
  for(const [label,value,bold] of [["Subtotal",amount,false],["GST","$0.00",false],["TOTAL",amount,true],["Amount Due",due,true]]) {
    if(label==="TOTAL")document.setFillColor(244).rect(149,y-4,50,6,"F");
    document.setFont("helvetica",bold?"bold":"normal").setFontSize(bold?9:8);
    document.text(label,151,y).text(value,197,y,{align:"right"});
    y+=6;
  }
  y+=7;
  document.setFont("helvetica","bold").setFontSize(6.5).text("PAYMENT DETAILS",16.5,y).text("NOTES",110,y);
  document.setFont("helvetica","normal").setFontSize(7.5);
  document.text(["Account Name: "+brand.account_name,"BSB: "+brand.bsb+"   Account: "+brand.account_number,"Reference: "+invoice.invoice_number],16.5,y+5);
  document.text(["Thank you for your business x","Payment terms: 3 business days"],110,y+5);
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
    const number=(!duplicate&&invoice?.invoice_number)||"";
    showModal(`<h2>${invoice&&!duplicate?"Edit draft":"Create invoice"}</h2><p class="muted">Private draft</p>
      <form id="invoice-generator-form"><label>Invoice number<input name="invoice_number" required maxlength="64" placeholder="e.g. INV - 0207" value="${esc(number)}"></label>
      <label>Client<select name="client_id">${clients.map(c=>`<option value="${c.client_id}" ${invoice?.client_id===c.client_id?"selected":""}>${esc(c.company_name||c.full_name)}</option>`).join("")}</select></label>
      <div class="muted small" id="invoice-billing"></div>
      <div class="two-col"><label>Service period start<input name="start" type="date" required value="${esc(data.start)}"></label><label>Service period end<input name="end" type="date" required value="${esc(data.end)}"></label>
      <label>Issue date<input name="issue_date" required type="date" value="${esc(issue)}"></label><label>Due date<input name="due_date" required type="date" value="${esc(invoice?.due_date||threeBusinessDays(issue))}"></label></div>
      <div id="invoice-line-items"></div><button class="mini" type="button" id="invoice-add-item">+ Add line item</button>
      <p id="invoice-total"></p><p class="muted small">GST $0.00 · AUD</p><div class="table-actions"><button class="primary" type="submit">Save private draft</button><button class="mini" type="submit" value="preview">Preview PDF</button></div>
      <p id="invoice-preview-status" class="muted small" role="status" hidden></p>
      <section id="invoice-draft-preview" aria-labelledby="invoice-draft-preview-title" hidden>
        <div class="table-actions"><h3 id="invoice-draft-preview-title" tabindex="-1">Draft invoice preview</h3>
        <a class="mini" id="invoice-open-preview" target="_blank" rel="noopener">Open PDF in new tab</a></div>
        <iframe class="portal-preview-frame" title="Draft invoice PDF"></iframe>
      </section></form>`);
    const form=$("invoice-generator-form");
    const previewStatus=$("invoice-preview-status");
    const preview=$("invoice-draft-preview");
    const showPreviewStatus=message=>{
      previewStatus.textContent=message;
      previewStatus.hidden=false;
    };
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
      const previewButton=event.submitter?.value==="preview"?event.submitter:null;
      const report=previewButton?showPreviewStatus:flash;
      const values=Object.fromEntries(new FormData(form));
      if(values.end<values.start||values.due_date<values.issue_date) return report("Check the service period and due date.");
      const items=collect();
      if(items.some(i=>!i.description))return report("Enter a description for each line item.");
      const invoiceNumber=values.invoice_number.trim();
      if(!invoiceNumber)return report("Enter an invoice number.");
      const row={client_id:values.client_id,invoice_number:invoiceNumber,issue_date:values.issue_date,due_date:values.due_date,status:"Draft",
        created_by:context.session().user.id,amount:invoiceTotal(items),description:items.map(i=>i.description).join(", "),
        generated:{start:values.start,end:values.end,items,billing:billing()}};
      if(previewButton) {
        previewButton.disabled=true;
        preview.hidden=true;
        showPreviewStatus("Preparing PDF…");
        try {
          const doc=await buildInvoicePdf(row,await brand());
          if(!form.isConnected)return;
          if(previewUrl)URL.revokeObjectURL(previewUrl);
          previewUrl=URL.createObjectURL(doc.output("blob"));
          preview.querySelector("iframe").src=previewUrl;
          preview.querySelector("a").href=previewUrl;
          previewStatus.hidden=true;
          preview.hidden=false;
          const heading=preview.querySelector("h3");
          heading.focus({preventScroll:true});
          preview.scrollIntoView({block:"start"});
        } catch (error) {
          showPreviewStatus("Couldn’t preview this invoice. "+(error.message||"Please try again."));
          previewStatus.scrollIntoView({block:"nearest"});
        } finally {
          previewButton.disabled=false;
        }
        return;
      }
      event.submitter.disabled=true;
      const numberCheck=await supabase.from("invoices").select("id").eq("invoice_number",invoiceNumber).limit(2);
      if(numberCheck.error||numberCheck.data.some(row=>row.id!==(duplicate?null:invoice?.id))){
        event.submitter.disabled=false;
        return flash(numberCheck.error?.message||"That invoice number is already in use.");
      }
      const table=supabase.from("invoices");
      const result=invoice&&!duplicate?await table.update(row).eq("id",invoice.id).eq("status","Draft").select("id").single():await table.insert(row);
      if(result.error){event.submitter.disabled=false; return flash(result.error.message);}
      closeModal();
      await context.reload();
      flash("Private draft saved.",true);
    };
  }
  async function publish(invoice) {
    const testMode=context.beta;
    if(!confirm(testMode?"Publish this test invoice and record a simulated email?":"Publish this invoice and email it to the selected client?"))return;
    if(testMode){
      const {error}=await supabase.rpc("publish_beta_invoice",{wanted:invoice.id});
      if(error)return flash(error.message);
      await context.reload();flash("Published to the test client. Email recorded as simulated.",true);
      return;
    }
    try{
      const pdf=await buildInvoicePdf(invoice,await brand());
      const path=`${invoice.client_id}/invoices/${crypto.randomUUID()}.pdf`;
      const bucket=supabase.storage.from("client-files");
      const upload=await bucket.upload(path,pdf.output("blob"),{contentType:"application/pdf",upsert:false});
      if(upload.error)throw upload.error;
      const published=await supabase.rpc("publish_hoa_invoice",{wanted:invoice.id,attachment:path});
      if(published.error){
        // Confirm the path is unreferenced before removing it, including after an ambiguous API failure.
        const check=await supabase.from("invoices").select("pdf_path").eq("id",invoice.id).maybeSingle();
        if(!check.error&&check.data?.pdf_path!==path)await bucket.remove([path]);
        throw published.error;
      }
      await context.reload();
      await context.notifyPublished(invoice.id);
    }catch(error){flash(error.message||"Unable to publish invoice");}
  }
  return {edit,pdf,publish};
}
