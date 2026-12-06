import { fitDashboardList } from "./dashboard-scroll.js";
import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const cfg=window.HOA_CONFIG||{},login=document.getElementById("finance-login"),app=document.getElementById("finance-app");
const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat("en-AU",{style:"currency",currency:"AUD"}).format(Number(n||0)),escape=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let invoices=[],currentRows=[],expenses=[],transfers=[], financeClients=[],financeLogs=[],sb,userId;
const titles={dashboard:["Your financial overview","Everything your business earns, spends and puts aside, all in one place."],income:["Income & invoices","Keep on top of what you've invoiced and what is still owing."],expenses:["Business expenses","Organise business costs and keep receipts ready for tax time."],tax:["Tax savings","Plan your tax buffer and track what needs to be set aside."],cashflow:["Cash flow","Understand the money coming into and going out of your business."],reports:["Reports & exports","Make tax time and accountant handover easier."],settings:["Business settings","Your business details and reporting preferences."]};
function openTab(tab){if(!titles[tab])return;document.querySelectorAll("[data-panel]").forEach(x=>x.hidden=x.dataset.panel!==tab);document.querySelectorAll("[data-tab]").forEach(x=>x.classList.toggle("active",x.dataset.tab===tab));$("finance-title").textContent=titles[tab][0];$("finance-subtitle").textContent=titles[tab][1];if(innerWidth<850)window.scrollTo({top:0,behavior:"smooth"});}
function invoicePaid(i){const a=Number(i.amount||0);if(String(i.status||"").trim().toLowerCase()==="paid")return Math.max(0,a);return Math.max(0,Math.min(a,Number(i.amount_paid||0)));}
function exportCsv(){const values=[["Invoice","Issue date","Status","Total AUD","Recorded paid AUD","Remaining AUD"],...currentRows.map(i=>{const a=Number(i.amount||0),p=invoicePaid(i);return[i.invoice_number||i.id,i.issue_date,i.status,a.toFixed(2),p.toFixed(2),Math.max(0,a-p).toFixed(2)]})];const csv=values.map(r=>r.map(x=>'"'+String(x??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="hoa-invoice-register-"+$("f-year").value+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function csvDownload(filename,rows){const csv=rows.map(r=>r.map(x=>'"'+String(x??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function expenseRows(){const {start,end}=reportingDates();return expenses.filter(x=>x.expense_date>=start&&x.expense_date<=end).sort((a,b)=>b.expense_date.localeCompare(a.expense_date))}
function renderFinance(){const ex=expenseRows();$("f-expense-rows").innerHTML=ex.map(x=>'<tr><td>'+escape(x.expense_date)+'</td><td>'+escape(x.supplier)+'</td><td>'+escape(x.category)+'</td><td>'+fmt(x.amount)+'</td><td>'+escape(x.business_use_pct)+'%</td><td>'+(x.receipt_path?'<button class="finance-link" data-receipt="'+escape(x.id)+'">View receipt</button>':'—')+'</td><td>'+'<button class="finance-link" data-edit-expense="'+escape(x.id)+'">Edit</button> <button class="finance-link" data-delete-expense="'+escape(x.id)+'">Delete</button>'+'</td></tr>').join("")||'<tr><td colspan="7">No expenses recorded for this year.</td></tr>';
$("f-transfer-rows").innerHTML=transfers.map(x=>'<tr><td>'+escape(x.transfer_date)+'</td><td>'+escape(x.direction)+'</td><td>'+fmt(x.amount)+'</td><td>'+escape(x.note||"")+'</td><td><button class="finance-link" data-delete-transfer="'+escape(x.id)+'">Delete</button></td></tr>').join("")||'<tr><td colspan="5">No transfers recorded.</td></tr>';
$("f-savings-balance").textContent=fmt(transfers.reduce((sum,x)=>sum+(x.direction==="deposit"?1:-1)*Number(x.amount),0));
document.querySelectorAll("[data-receipt]").forEach(b=>b.onclick=async()=>{const x=expenses.find(v=>v.id===b.dataset.receipt);if(!x?.receipt_path)return;const {data,error}=await sb.storage.from("finance-receipts").createSignedUrl(x.receipt_path,60);if(error)alert(error.message);else window.open(data.signedUrl,"_blank","noopener,noreferrer")});
document.querySelectorAll("[data-delete-expense]").forEach(b=>b.onclick=async()=>{if(!confirm("Delete this expense record?"))return;const x=expenses.find(v=>v.id===b.dataset.deleteExpense);const {error}=await sb.from("finance_expenses").delete().eq("id",x.id);if(error)return alert(error.message);if(x.receipt_path)await sb.storage.from("finance-receipts").remove([x.receipt_path]);await reloadFinance()});
document.querySelectorAll("[data-edit-expense]").forEach(b=>b.onclick=async()=>{const x=expenses.find(v=>v.id===b.dataset.editExpense);const amount=prompt("Updated amount (AUD)",x.amount);if(amount===null)return;const n=Number(amount);if(!Number.isFinite(n)||n<0)return alert("Enter a valid amount.");const {error}=await sb.from("finance_expenses").update({amount:n}).eq("id",x.id);if(error)alert(error.message);else await reloadFinance()});
document.querySelectorAll("[data-delete-transfer]").forEach(b=>b.onclick=async()=>{if(!confirm("Delete this transfer?"))return;const {error}=await sb.from("finance_tax_transfers").delete().eq("id",b.dataset.deleteTransfer);if(error)alert(error.message);else await reloadFinance()});
}
async function reloadFinance(){const [a,b]=await Promise.all([sb.from("finance_expenses").select("*").order("expense_date",{ascending:false}),sb.from("finance_tax_transfers").select("*").order("transfer_date",{ascending:false})]);if(a.error||b.error)throw(a.error||b.error);expenses=a.data||[];transfers=b.data||[];renderFinance()}
function setupFinance(){const ef=$("f-expense-form"),tf=$("f-transfer-form");ef.elements.expense_date.value=new Date().toLocaleDateString("en-CA");tf.elements.transfer_date.value=new Date().toLocaleDateString("en-CA");
ef.onsubmit=async e=>{e.preventDefault();const btn=ef.querySelector("[type=submit]");btn.disabled=true;const msg=$("f-expense-msg");msg.textContent="Saving…";let path=null;try{const f=new FormData(ef),file=f.get("receipt");const data={expense_date:f.get("expense_date"),supplier:String(f.get("supplier")).trim(),category:f.get("category"),amount:Number(f.get("amount")),business_use_pct:Number(f.get("business_use_pct")),description:String(f.get("description")||"").trim(),created_by:userId};if(!data.supplier||!Number.isFinite(data.amount)||data.amount<0||!Number.isFinite(data.business_use_pct)||data.business_use_pct<0||data.business_use_pct>100)throw Error("Check your expense details.");
if(file?.size){if(file.size>10485760||!["application/pdf","image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Receipt must be a PDF or supported image under 10MB.");path=userId+"/"+crypto.randomUUID()+"."+({ "application/pdf":"pdf","image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[file.type]);const up=await sb.storage.from("finance-receipts").upload(path,file,{upsert:false,contentType:file.type});if(up.error)throw up.error;data.receipt_path=path}
const result=await sb.from("finance_expenses").insert(data);if(result.error)throw result.error;ef.reset();ef.elements.expense_date.value=new Date().toLocaleDateString("en-CA");msg.textContent="Expense saved.";await reloadFinance()}catch(err){if(path)await sb.storage.from("finance-receipts").remove([path]);msg.textContent=err.message||"Unable to save expense."}finally{btn.disabled=false}};
tf.onsubmit=async e=>{e.preventDefault();const btn=tf.querySelector("[type=submit]");btn.disabled=true;try{const f=new FormData(tf),data={transfer_date:f.get("transfer_date"),direction:f.get("direction"),amount:Number(f.get("amount")),note:String(f.get("note")||""),created_by:userId};const r=await sb.from("finance_tax_transfers").insert(data);if(r.error)throw r.error;tf.reset();tf.elements.transfer_date.value=new Date().toLocaleDateString("en-CA");$("f-transfer-msg").textContent="Transfer recorded.";await reloadFinance()}catch(err){$("f-transfer-msg").textContent=err.message||"Unable to save transfer."}finally{btn.disabled=false}};
const exportExpenses=()=>csvDownload("hoa-expenses-"+$("f-year").value+".csv",[["Date","Supplier","Category","Amount AUD","Business use %","Business portion AUD","Notes","Receipt path"],...expenseRows().map(x=>[x.expense_date,x.supplier,x.category,x.amount,x.business_use_pct,(Number(x.amount)*Number(x.business_use_pct)/100).toFixed(2),x.description||"",x.receipt_path||""])]);
$("f-export-expenses").onclick=exportExpenses;$("f-export-expenses-reports").onclick=exportExpenses;$("f-export-transfers").onclick=()=>csvDownload("hoa-tax-transfers.csv",[["Date","Direction","Amount AUD","Note"],...transfers.map(x=>[x.transfer_date,x.direction,x.amount,x.note||""])]);
$("f-export-profit").onclick=()=>{const invoiceTotal=currentRows.reduce((s,i)=>s+Number(i.amount||0),0),expenseTotal=expenseRows().reduce((s,x)=>s+Number(x.amount)*Number(x.business_use_pct)/100,0);csvDownload("hoa-summary-"+$("f-year").value+".csv",[["Metric","AUD"],["Invoiced by issue date",invoiceTotal.toFixed(2)],["Recorded paid on those invoices",currentRows.reduce((s,i)=>s+invoicePaid(i),0).toFixed(2)],["Business-use expense portion",expenseTotal.toFixed(2)],["Illustrative invoiced less expense portion",(invoiceTotal-expenseTotal).toFixed(2)],["Disclaimer","Not a verified cash-basis profit and loss; payment dates, tax depreciation and deductibility require accountant review"]])};
}
function view(){const year=Number($("f-year").value),{start,end}=reportingDates();currentRows=invoices.filter(i=>i.issue_date>=start&&i.issue_date<=end);renderReporting(start,end);let total=0,paid=0;
const rows=currentRows.map(i=>{const a=Number(i.amount||0),p=invoicePaid(i);total+=a;paid+=p;return "<tr><td><strong>"+escape(i.invoice_number||i.id)+"</strong></td><td>"+escape(i.issue_date)+"</td><td>"+escape(i.status)+"</td><td>"+fmt(a)+"</td><td>"+fmt(p)+"</td><td>"+fmt(Math.max(0,a-p))+"</td></tr>"});
$("f-rows").innerHTML=rows.join("")||"<tr><td colspan='6'>No invoices in this financial year.</td></tr>";$("f-recent").innerHTML='<div class="finance-table-wrap"><table class="finance-table"><thead><tr><th>Invoice</th><th>Issued</th><th>Status</th><th>Total</th><th>Recorded paid</th><th>Remaining</th></tr></thead><tbody>'+ (rows.join("")||"<tr><td colspan='6'>No invoices yet.</td></tr>")+"</tbody></table></div>";
const recentInvoices=$("f-recent").firstElementChild;
fitDashboardList(recentInvoices,"Recent invoices",recentInvoices.querySelectorAll("tbody tr"));
$("f-turnover-value").textContent=fmt(total);$("f-turnover-remaining").textContent=fmt(Math.max(0,75000-total));const turnoverPercent=Math.min(100,Math.max(0,total/75000*100));$("f-turnover-percent").textContent=turnoverPercent.toFixed(1)+"%";$("f-turnover-bar").style.width=turnoverPercent+"%";const outstanding=Math.max(0,total-paid),rate=Math.max(0,Math.min(70,Number($("f-rate").value)||0)),reserve=paid*rate/100;
for(const [id,value] of Object.entries({"f-invoiced":total,"f-paid":paid,"f-outstanding":outstanding,"f-reserve":reserve,"f-income-total":total,"f-income-paid":paid,"f-income-due":outstanding,"f-tax-large":reserve,"f-cash-in":paid,"f-cash-due":outstanding}))$(id).textContent=fmt(value);
const cashExpenses=expenseRows(),cashOut=cashExpenses.reduce((s,x)=>s+Number(x.amount||0),0);
$("f-cash-out").textContent=fmt(cashOut);$("f-cash-net").textContent=fmt(paid-cashOut);
const cashMonths=Array.from({length:12},(_,n)=>{const month=(n+6)%12+1,y=year+(n>=6?1:0),prefix=y+"-"+String(month).padStart(2,"0");const incoming=currentRows.filter(i=>String(i.issue_date||"").startsWith(prefix)).reduce((s,i)=>s+invoicePaid(i),0);const outgoing=cashExpenses.filter(x=>String(x.expense_date||"").startsWith(prefix)).reduce((s,x)=>s+Number(x.amount||0),0);return{label:new Date(y,month-1,1).toLocaleDateString("en-AU",{month:"long",year:"numeric"}),incoming,outgoing}});
$("f-cash-monthly").innerHTML=cashMonths.map(x=>"<tr><td>"+escape(x.label)+"</td><td>"+fmt(x.incoming)+"</td><td>"+fmt(x.outgoing)+"</td><td>"+fmt(x.incoming-x.outgoing)+"</td></tr>").join("");
const cashCategories=new Map();for(const x of cashExpenses){const name=x.category||"Other";cashCategories.set(name,(cashCategories.get(name)||0)+Number(x.amount||0))}
$("f-cash-categories").innerHTML=[...cashCategories.entries()].sort((a,b)=>b[1]-a[1]).map(([name,amount])=>"<tr><td>"+escape(name)+"</td><td>"+fmt(amount)+"</td></tr>").join("")||'<tr><td colspan="2">No business expenses recorded for this year yet.</td></tr>';
$("f-status").textContent=currentRows.length+" invoices · read-only";
renderFinance();const monthly=Array.from({length:12},(_,m)=>{const month=(m+6)%12+1,y=year+(m>=6?1:0);return{label:new Date(y,month-1,1).toLocaleDateString("en-AU",{month:"short"}),value:currentRows.filter(i=>Number(i.issue_date?.slice(0,4))===y&&Number(i.issue_date?.slice(5,7))===month).reduce((s,i)=>s+Number(i.amount||0),0)}});
const max=Math.max(1,...monthly.map(x=>x.value));$("f-chart").innerHTML=monthly.map(x=>'<div class="finance-bar-col" title="'+escape(x.label)+": "+fmt(x.value)+'"><div class="finance-bar" style="height:'+Math.max(3,Math.round(x.value/max*160))+'px"></div><small>'+x.label+'</small></div>').join("");}
async function boot(){try{if(!cfg.SUPABASE_URL||!cfg.SUPABASE_PUBLISHABLE_KEY)throw Error("Portal configuration unavailable.");sb=createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY);const {data:{user},error:authError}=await sb.auth.getUser();if(authError||!user)throw Error("Please log in through your HOA portal first, then return to this page.");const {data:profile,error:profileError}=await sb.from("profiles").select("role,status").eq("id",user.id).single();if(profileError||profile?.role!=="admin"||profile?.status!=="Active")throw Error("Administrator access is required.");const {data,error}=await sb.from("invoices").select("id,client_id,invoice_number,issue_date,status,amount,amount_paid,paid_at").neq("status","Draft").order("issue_date",{ascending:false});if(error)throw error;invoices=data||[];userId=user.id;await setupReporting();await reloadFinance();setupFinance();login.hidden=true;app.hidden=false;document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>openTab(b.dataset.tab));document.querySelectorAll("[data-open-tab]").forEach(b=>b.onclick=()=>openTab(b.dataset.openTab));$("f-year").onchange=()=>{$("f-from").value="";$("f-to").value="";view();};$("f-rate").oninput=view;$("f-export").onclick=exportCsv;$("f-export-reports").onclick=exportCsv;view();openTab("dashboard");}catch(e){login.textContent=e.message||"Unable to load finance preview.";}}
function reportingDates(){
 const year=Number($("f-year").value);
 return {start:$("f-from").value||year+"-07-01",end:$("f-to").value||(year+1)+"-06-30"};
}
function renderReporting(start,end){
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Australia/Brisbane"}).format(new Date());
 const date=new Date(today+"T12:00:00Z");
 date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
 const week=date.toISOString().slice(0,10),month=today.slice(0,7)+"-01";
 const year=Number($("f-year").value);
 const paidDate=i=>i.paid_at?.slice(0,10)||i.issue_date;
 const revenue=(start,end,rows=invoices)=>rows.filter(i=>paidDate(i)>=start&&paidDate(i)<=end).reduce((sum,i)=>sum+invoicePaid(i),0);
 const paid=revenue(start,end),cost=expenseRows().reduce((sum,e)=>sum+Number(e.amount),0);
 const hours=financeLogs.filter(log=>log.work_date>=start&&log.work_date<=end).reduce((sum,l)=>sum+Number(l.minutes)/60,0);
 const metrics=(values)=>values.map(([label,value])=>`<div><span>${label}</span><strong>${value}</strong></div>`).join("");
 $("f-period-summary").innerHTML=metrics([
   ["Received this week",fmt(revenue(week,today))],
   ["Received this month",fmt(revenue(month,today))],
   ["Selected financial year",fmt(revenue(year+"-07-01",(year+1)+"-06-30"))]
 ]);
 $("f-net-summary").innerHTML=metrics([
   ["Revenue",fmt(paid)],["Expenses",fmt(cost)],["Profit",fmt(paid-cost)],
   ["Effective hourly revenue",hours?fmt(paid/hours):"—"]
 ]);
 const breakdown=$("f-client-breakdown");
 breakdown.innerHTML=financeClients.map(client=>{
   const label=escape(client.company_name||client.full_name);
   const clientInvoices=invoices.filter(i=>i.client_id===client.client_id);
   return `<div class="finance-client-row"><span>${label}</span><strong>${fmt(revenue(start,end,clientInvoices))}</strong></div>`;
 }).join("")||'<p class="finance-muted">No clients.</p>';
 fitDashboardList(breakdown,"Revenue by client");
}
async function setupReporting(){
 const [clients,logs,settings]=await Promise.all([
   sb.from("profiles").select("client_id,company_name,full_name").eq("role","client"),
   sb.from("time_logs").select("work_date,minutes"),
   sb.from("finance_usage").select("*").maybeSingle()
 ]);
 if(clients.error||logs.error||settings.error)throw clients.error||logs.error||settings.error;
 financeClients=clients.data;financeLogs=logs.data;
 const form=$("f-usage-form");
 for(const name of ["phone_pct","internet_pct"])form.elements[name].value=settings.data?.[name]??0;
 form.onsubmit=async event=>{
   event.preventDefault();
   const values=Object.fromEntries(new FormData(form));
   const {error}=await sb.from("finance_usage").upsert({id:true,phone_pct:Number(values.phone_pct),internet_pct:Number(values.internet_pct)});
   $("f-usage-status").textContent=error?.message||"Percentages saved.";
 };
 $("f-from").onchange=$("f-to").onchange=view;
}
boot();
