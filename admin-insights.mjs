// Pure helpers used by the admin and client summaries. Dates use Brisbane calendar days.
export const brisbaneDay=(d=new Date())=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Australia/Brisbane"}).format(d);
export function addDays(day,n){const d=new Date(day+"T12:00:00Z");if(!Number.isFinite(+d))throw Error("Invalid date");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
export function weekStart(day=brisbaneDay()){const d=new Date(day+"T12:00:00Z");return addDays(day,-((d.getUTCDay()+6)%7))}
const dateIn=(x,a,b)=>typeof x==="string"&&x>=a&&x<=b;
const dayOf=x=>{if(!x)return "";if(x.length===10)return x;try{return brisbaneDay(new Date(x))}catch{return ""}};
const num=x=>Number.isFinite(Number(x))?Number(x):0;
export function weeklySummary(client,logs,tasks,date){
 const start=weekStart(date),end=addDays(start,6),id=client.client_id;
 const rows=logs.filter(x=>x.client_id===id&&dateIn(x.work_date,start,end));
 const minutes=rows.reduce((n,x)=>n+Math.max(0,num(x.minutes)),0),allocation=Math.max(0,num(client.hours_per_week))*60;
 const completed=tasks.filter(x=>x.client_id===id&&x.status==="Completed"&&dateIn(dayOf(x.completed_at),start,end)).map(x=>String(x.title||"Completed task"));
 const due=tasks.filter(x=>x.client_id===id&&x.status!=="Completed"&&dateIn(x.due_date,addDays(end,1),addDays(end,7))).map(x=>String(x.title||"Task"));
 return {start,end,minutes,allocation,remaining:Math.max(0,allocation-minutes),extra:Math.max(0,minutes-allocation),completed,due};
}
export function profitability({clients,logs,invoices,expenses,start,end,rate}){
 const paid=i=>i.status==="Draft"?0:String(i.status).toLowerCase()==="paid"?Math.max(0,num(i.amount)):Math.max(0,Math.min(num(i.amount),num(i.amount_paid)));
 const receipts=invoices.filter(i=>paid(i)>0&&i.paid_at&&dateIn(dayOf(i.paid_at),start,end));
 const undated=invoices.filter(i=>paid(i)>0&&!i.paid_at&&dateIn(i.issue_date,start,end)).reduce((n,i)=>n+paid(i),0);
 const periodLogs=logs.filter(l=>dateIn(l.work_date,start,end));
 const revenue=receipts.reduce((n,i)=>n+paid(i),0),cost=expenses.filter(x=>dateIn(x.expense_date,start,end)).reduce((n,x)=>n+num(x.amount),0);
 const hours=periodLogs.reduce((n,l)=>n+Math.max(0,num(l.minutes))/60,0);
 const hasRate=rate!==""&&rate!=null&&Number.isFinite(Number(rate))&&Number(rate)>=0;
 const rows=clients.map(c=>{const r=receipts.filter(i=>i.client_id===c.client_id).reduce((n,i)=>n+paid(i),0),h=periodLogs.filter(l=>l.client_id===c.client_id).reduce((n,l)=>n+Math.max(0,num(l.minutes))/60,0);return {label:c.company_name||c.full_name||"Client",revenue:r,hours:h,hourly:h?r/h:null,contribution:hasRate?r-h*Number(rate):null}}).filter(x=>x.revenue||x.hours);
 return {revenue,cost,net:revenue-cost,hours,hourly:hours?revenue/hours:null,undated,hasRate,rows};
}
