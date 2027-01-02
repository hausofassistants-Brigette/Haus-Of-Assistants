import { fitDashboardList } from "./dashboard-scroll.js";
import { jsPDF } from "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm";

const leadStatuses=["New engagement","Responded","Active conversation","Follow-up","Call offered","Call booked","Converted","Closed"];
const hubSections=["Business information","Contact details","Contracts","Pricing","Messaging templates","Tone of voice","Ideal client profiles","Coaching services","Discovery call availability","Time zones","Client rules and restrictions","Important links","Private admin notes","Frequently asked questions"];
const checklist=["Contract signed","Payment arrangements confirmed","Account access received","Business information collected","Messaging preferences confirmed","Ideal client information collected","Call availability confirmed","Initial tasks established"];
const brisbaneDate=(date=new Date())=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Australia/Brisbane"}).format(date);
const inRange=(date,start,end)=>date&&date>=start&&date<=end;
const reportMetrics=[
 ["hours","Hours worked"],["tasks","Tasks completed"],["engagements","New engagements"],["responses","Responses received"],
 ["conversations","Active conversations"],["offers","Discovery calls offered"],["bookings","Discovery calls booked"],["conversions","Conversions"]
];

export function setupUpgrades(ctx) {
 const {$,esc,supabase,showModal,closeModal,flash}=ctx;
 const data=()=>ctx.data();
 const admin=()=>data().role==="admin";
 const table=name=>supabase.from(name);
 const get=async query=>{const {data:rows,error}=await query;if(error)throw error;return rows;};
 const guard=action=>async(...args)=>{try{await action(...args);}catch(error){flash(error.message||"Unable to complete this action.");}};
 const activity=action=>get(table("activity_history").insert({action}));
 const field=(name,label,value="",type="text",required=false)=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${required?"required":""}></label>`;
 const textarea=(name,label,value="")=>`<label>${label}<textarea name="${name}" rows="3">${esc(value)}</textarea></label>`;
 const clientOptions=(chosen,rows=data().clients)=>rows.map(c=>`<option value="${c.client_id}" ${chosen===c.client_id?"selected":""}>${esc(c.company_name||c.full_name)}</option>`).join("");
 const clientSelect=(selected,rows)=>`<label>Client<select name="client_id" required>${clientOptions(selected,rows)}</select></label>`;
 const label=id=>data().clients.find(c=>c.client_id===id)?.company_name||data().clients.find(c=>c.client_id===id)?.full_name||"Client";
 const utcCall=date=>date?new Date(date).toLocaleString("sv-SE",{timeZone:"Australia/Brisbane"}).replace(" ","T").slice(0,16):"";
 const formatCall=date=>date?new Date(date).toLocaleString("en-AU",{timeZone:"Australia/Brisbane"}):"—";
 const bindForm=(id,action)=>{$(id).onsubmit=guard(async event=>{
   event.preventDefault();
   const button=event.submitter;if(button)button.disabled=true;
   try{await action(event.target,new FormData(event.target));}finally{if(button)button.disabled=false;}
 });};

 let leadClient="",leadStatus="",leadSearch="",period="week",leadView="clients",cachedLeads=[],cachedEvents=[];
 const outreachCountFields=[
   ["new_leads","New leads"],["replies","Replies"],["active_conversations","Active conversations"],
   ["follow_ups","Follow-ups"],["calls_offered","Calls offered"],["calls_booked","Calls booked"],["conversions","Conversions"]
 ];
 let countRequest=0;
 async function renderOutreachCounts(){
   const request=++countRequest;
   const today=brisbaneDate(),start=period==="month"?today.slice(0,7)+"-01":ctx.weekStart();
   let query=table("outreach_daily_counts").select("*").gte("work_date",start).lte("work_date",today);
   if(leadClient)query=query.eq("client_id",leadClient);
   const rows=await get(query.order("work_date",{ascending:true}));
   if(request!==countRequest||data().currentSection!=="outreach")return;
   const latestByClient=new Map(rows.map(row=>[row.client_id,row]));
   const total=key=>(key==="active_conversations"?[...latestByClient.values()]:rows).reduce((sum,row)=>sum+row[key],0);
   $("outreach-counts").innerHTML=`<div class="panel"><div class="outreach-metrics-grid">${outreachCountFields.map(([key,title],i)=>
     `<div data-stage="${i}"><strong>${total(key)}</strong><span>${title}</span></div>`).join("")}</div>
     <p class="muted small">${rows.length?"Totals from daily counts. Active conversations use the latest count for each client in the period.":"No daily counts recorded for this period."}</p></div>`;
 }
 function editOutreachCounts(){
   if(!admin())return;
   showModal(`<h2>Daily outreach counts</h2><form id="outreach-count-form">${clientSelect(leadClient)}
     <label>Date<input name="work_date" type="date" value="${brisbaneDate()}" max="${brisbaneDate()}" required></label>
     <fieldset class="two-col" disabled><legend>Totals for the selected day</legend>${outreachCountFields.map(([key,title])=>
       `<label>${title}<input name="${key}" type="number" min="0" max="2147483647" step="1" value="0" required></label>`).join("")}
     <button class="primary">Save counts</button></fieldset></form>`);
   const form=$("outreach-count-form"),fields=form.querySelector("fieldset");
   const client=form.elements.client_id,date=form.elements.work_date;
   let selection=0;
   const load=guard(async()=>{
     const request=++selection;
     fields.disabled=true;
     if(!client.value||!date.value||!date.validity.valid)return;
     const row=await get(table("outreach_daily_counts").select("*")
       .eq("client_id",client.value).eq("work_date",date.value).maybeSingle());
     if(request!==selection||!form.isConnected)return;
     for(const [key] of outreachCountFields)form.elements[key].value=row?.[key]??0;
     fields.disabled=false;
   });
   client.onchange=date.onchange=load;
   bindForm("outreach-count-form",async (_form,values)=>{
     if(fields.disabled)return;
     const row=Object.fromEntries(values);
     for(const [key] of outreachCountFields)row[key]=Number(row[key]);
     await get(table("outreach_daily_counts").upsert(row,{onConflict:"client_id,work_date"}));
     if(form.isConnected)closeModal();
     await renderOutreachCounts();
     flash("Outreach counts saved.",true);
   });
   load();
 }
 function leadSummary(leads,events,start,end) {
   const ids=new Set(leads.map(row=>row.id));
   const matching=events.filter(event=>ids.has(event.lead_id)&&inRange(brisbaneDate(new Date(event.created_at)),start,end));
   return leadStatuses.map(status=>new Set(matching.filter(event=>event.status===status).map(event=>event.lead_id)).size);
 }
 async function loadLeads(){
   [cachedLeads,cachedEvents]=await Promise.all([get(table("leads").select("*").order("created_at",{ascending:false})),get(table("lead_events").select("*"))]);
 }
 function isPending(lead){return !lead.follow_up_completed_at&&!["Closed","Converted"].includes(lead.status)&&(lead.status==="Follow-up"||Boolean(lead.follow_up));}
 function renderGrouped(filtered) {
 const clients=data().clients.filter(c=>c.status!=="Archived"&&(!leadClient||c.client_id===leadClient));
 const groups=clients.map(c=>({id:c.client_id,name:c.company_name||c.full_name,person:c.company_name?c.full_name:"",rows:filtered.filter(r=>r.client_id===c.client_id)}));
 for(const id of new Set(filtered.map(r=>r.client_id)))if(!groups.some(g=>g.id===id))groups.push({id,name:label(id),person:"",rows:filtered.filter(r=>r.client_id===id),archived:true});
 const rowMarkup=(r,g)=>`<article class="followup-row ${r.follow_up_completed_at?"followup-done":""}"><div class="followup-person"><strong>${esc(r.name)}</strong>${r.instagram?`<small>${esc(r.instagram)}</small>`:""}<span class="followup-stage">${esc(r.status)}</span></div><div class="followup-details">${r.follow_up?`<span class="followup-date ${!r.follow_up_completed_at&&r.follow_up<brisbaneDate()?"overdue":""}">${r.follow_up_completed_at?"Completed · ":"Due · "}${esc(r.follow_up)}</span>`:r.follow_up_completed_at?`<span class="followup-date">Completed</span>`:`<span class="muted small">No date set</span>`}${r.discovery_call?`<small>Call · ${esc(formatCall(r.discovery_call))}</small>`:""}${r.notes?`<p class="followup-note">${esc(r.notes)}</p>`:""}</div><div class="followup-actions">${g.archived?"":`${(isPending(r)||r.follow_up_completed_at&&!["Closed","Converted"].includes(r.status))?`<button class="mini followup-check" data-followup-toggle="${esc(r.id)}" aria-label="${r.follow_up_completed_at?"Reopen":"Mark done"} ${esc(r.name)}">${r.follow_up_completed_at?"↶ Reopen":"✓ Done"}</button>`:""}<button class="mini" data-lead-edit="${esc(r.id)}">Edit</button><button class="mini followup-delete" data-followup-delete="${esc(r.id)}" aria-label="Delete ${esc(r.name)}">Delete</button>`}</div></article>`;
 const pending=filtered.filter(r=>isPending(r)).length, due=filtered.filter(r=>isPending(r)&&r.follow_up&&r.follow_up<=brisbaneDate()).length;
 $("outreach-list").innerHTML=`<div class="followup-summary"><div><strong>${groups.length}</strong><span>Clients</span></div><div><strong>${pending}</strong><span>Open follow-ups</span></div><div><strong>${due}</strong><span>Due or overdue</span></div></div><div class="followup-grid">${groups.map(g=>{const open=g.rows.filter(r=>isPending(r)),other=g.rows.filter(r=>!isPending(r));return `<section class="followup-client"><header><div class="followup-avatar">${esc(g.name.slice(0,2).toUpperCase())}</div><div class="followup-client-name"><h3>${esc(g.name)}</h3>${g.person?`<small>${esc(g.person)}</small>`:""}<small>${open.length} open${g.archived?" · Inactive":""}</small></div>${g.archived?"":`<button class="mini followup-add" data-followup-add="${esc(g.id)}">+ Add</button>`}</header><div class="followup-client-body">${open.map(r=>rowMarkup(r,g)).join("")||'<p class="followup-empty">No open follow-ups.</p>'}${other.length?`<details class="followup-archive"><summary>Other / completed (${other.length})</summary>${other.map(r=>rowMarkup(r,g)).join("")}</details>`:""}</div></section>`}).join("")||'<p class="muted">No matching clients.</p>'}</div>`;
 const root=$("outreach-list");
 root.querySelectorAll("[data-followup-add]").forEach(b=>b.onclick=()=>editLead({status:"Follow-up",client_id:b.dataset.followupAdd}));
 root.querySelectorAll("[data-followup-toggle]").forEach(b=>b.onclick=guard(async()=>{const row=cachedLeads.find(r=>r.id===b.dataset.followupToggle);if(!row||!admin())return;b.disabled=true;try{await get(table("leads").update({follow_up_completed_at:row.follow_up_completed_at?null:new Date().toISOString()}).eq("id",row.id).select("id").single());await activity((row.follow_up_completed_at?"Reopened follow-up ":"Completed follow-up ")+row.name);await outreach();await overview();flash("Follow-up updated.",true);}finally{b.disabled=false;}}));
 root.querySelectorAll("[data-followup-delete]").forEach(b=>b.onclick=guard(async()=>{const row=cachedLeads.find(r=>r.id===b.dataset.followupDelete);if(!row||!admin()||!confirm("Delete this lead and its status history?"))return;b.disabled=true;try{await get(table("leads").delete().eq("id",row.id).select("id").single());await activity("Deleted lead "+row.name);await outreach();await overview();flash("Lead deleted.",true);}finally{b.disabled=false;}}));
}
 async function clientOutreach(){
 const rows=await get(supabase.rpc("hoa_client_followups"));
 if(data().currentSection!=="outreach"||data().role!=="client")return;
 $("outreach-client-view").innerHTML=`<div class="followup-readonly"><span>Read only · Your business</span><p>Follow-ups and discovery calls managed by Haus of Assistants.</p></div><div class="followup-client-body">${rows.map(r=>`<article class="followup-row ${r.follow_up_completed_at?"followup-done":""}"><div class="followup-person"><strong>${esc(r.name)}</strong><span class="followup-stage">${esc(r.status)}</span></div><div class="followup-details">${r.follow_up?`<span class="followup-date">${r.follow_up_completed_at?"Completed · ":"Follow-up · "}${esc(r.follow_up)}</span>`:r.follow_up_completed_at?'<span class="followup-date">Completed</span>':""}${r.discovery_call?`<small>Discovery call · ${esc(formatCall(r.discovery_call))}</small>`:""}</div></article>`).join("")||'<p class="followup-empty">No follow-ups scheduled yet.</p>'}</div>`;
}
 function renderLeadRows(){
   const canEdit=admin();
   const pending=isPending;
   const filtered=cachedLeads.filter(l=>(!leadClient||l.client_id===leadClient)&&(!leadStatus||(leadStatus==="pending"?pending(l):l.status===leadStatus))
     && [l.name,l.instagram,l.notes].some(v=>String(v||"").toLowerCase().includes(leadSearch))).sort((a,b)=>(a.follow_up||"9999").localeCompare(b.follow_up||"9999"));
   if(leadView==="clients"&&canEdit){renderGrouped(filtered);}
   else $("outreach-list").innerHTML=`<div class="table-wrap"><table class="table"><thead><tr><th>Lead</th><th>Client</th><th>Status</th><th>Follow-up</th><th>Discovery call (Brisbane)</th>${canEdit?"<th></th>":""}</tr></thead><tbody>${filtered.map(row=>`<tr><td><strong>${esc(row.name)}</strong><div>${esc(row.instagram)}</div></td><td>${esc(label(row.client_id))}</td><td>${esc(row.status)}</td><td>${esc(row.follow_up||"—")}${row.follow_up_completed_at?" · Done":""}${row.notes?`<div class="muted small shared-note">${esc(row.notes)}</div>`:""}</td><td>${esc(formatCall(row.discovery_call))}</td>${canEdit?`<td><button class="mini" data-lead-edit="${row.id}">Edit</button></td>`:""}</tr>`).join("")||`<tr><td colspan="${canEdit?6:5}">No matching follow-ups.</td></tr>`}</tbody></table></div>`;
   if(leadView==="board"&&filtered.length){
     const groups=leadStatuses.filter(status=>filtered.some(row=>row.status===status));
     $("outreach-list").innerHTML=`<div class="outreach-board" aria-label="Leads by stage">${groups.map(status=>{
       const rows=filtered.filter(row=>row.status===status);
       return `<section class="outreach-lane" data-stage="${leadStatuses.indexOf(status)}"><h3>${status}</h3>${rows.map(row=>`<article class="outreach-lead">
         ${canEdit?`<button type="button" class="text-btn" data-lead-edit="${row.id}">${esc(row.name)}</button>`:`<strong>${esc(row.name)}</strong>`}
         <small>${esc([row.instagram,label(row.client_id)].filter(Boolean).join(" · "))}</small>
         ${row.follow_up?`<p>Follow-up · ${esc(row.follow_up)}</p>`:""}
         ${row.discovery_call?`<p>Call · ${esc(formatCall(row.discovery_call))}</p>`:""}
         ${row.notes?`<p class="outreach-note">${esc(row.notes)}</p>`:""}</article>`).join("")}</section>`;
     }).join("")}</div>`;
   }
   $("outreach-list").querySelectorAll("[data-lead-edit]").forEach(btn=>btn.onclick=()=>editLead(cachedLeads.find(row=>row.id===btn.dataset.leadEdit)));
 }
 async function outreach(){
   if(data().role==="client"){ $("outreach-team-view").hidden=true;$("outreach-client-view").hidden=false;await clientOutreach();return; }
   if(!admin()&&data().role!=="staff")return;
   $("outreach-team-view").hidden=false;$("outreach-client-view").hidden=true;
   if(!admin()&&leadView==="clients")leadView="list";
   await loadLeads();
   $("outreach-client").innerHTML='<option value="">All clients</option>'+clientOptions(leadClient);
   $("outreach-client").onchange=event=>{leadClient=event.target.value;renderLeadRows();guard(renderOutreachCounts)();};
   $("outreach-status").innerHTML='<option value="pending">Pending follow-ups</option><option value="">All saved leads</option>'+leadStatuses.map(s=>`<option ${s===leadStatus?"selected":""}>${s}</option>`).join("");
   $("outreach-status").value=leadStatus;
   $("outreach-status").onchange=event=>{leadStatus=event.target.value;renderLeadRows();};
   $("outreach-search").oninput=event=>{leadSearch=event.target.value.trim().toLowerCase();renderLeadRows();};
   $("outreach-view").value=leadView;
   $("outreach-view").onchange=event=>{leadView=event.target.value;renderLeadRows();};
   $("outreach-period").onchange=event=>{period=event.target.value;guard(renderOutreachCounts)();};
   $("edit-outreach-counts").onclick=admin()?editOutreachCounts:null;
   $("add-lead").onclick=admin()?()=>editLead({status:"Follow-up"}):null;
   renderLeadRows();
   await renderOutreachCounts();
 }
 function editLead(lead={status:"Follow-up"}){
   if(!admin())return;
   showModal(`<h2>${lead.id?"Edit lead":"Add follow-up"}</h2><form id="lead-form">${clientSelect(lead.client_id||leadClient)}
    ${field("name","Contact name",lead.name,"text",true)}${field("instagram","Instagram username",lead.instagram)}
    <label>Status<select name="status">${leadStatuses.map(s=>`<option ${s===lead.status?"selected":""}>${s}</option>`).join("")}</select></label>
    ${field("follow_up","Follow-up date",lead.follow_up,"date")}${field("discovery_call","Discovery call (Brisbane)",utcCall(lead.discovery_call),"datetime-local")}
    ${textarea("notes","Conversation notes",lead.notes)}<div class="table-actions"><button class="primary">Save lead</button>${lead.id?'<button type="button" class="mini danger" id="delete-lead">Delete</button>':""}</div></form>`);
   bindForm("lead-form",async (_form,values)=>{
     const row=Object.fromEntries(values);
     row.follow_up ||= null;
     if(lead.id&&(row.follow_up!==(lead.follow_up||null)||row.status!==lead.status))row.follow_up_completed_at=null;
     row.discovery_call=row.discovery_call?new Date(row.discovery_call+"+10:00").toISOString():null;
     await get(lead.id?table("leads").update(row).eq("id",lead.id):table("leads").insert(row));
     await activity((lead.id?"Updated lead ":"Added lead ")+row.name);
     closeModal();await outreach();await overview();
   });
   if(lead.id)$("delete-lead").onclick=guard(async()=>{
     if(!confirm("Delete this lead and its status history?"))return;
     await get(table("leads").delete().eq("id",lead.id));
     await activity("Deleted lead "+lead.name);
     closeModal();await outreach();await overview();
   });
 }

 async function knowledgePage(){
   const role=data().role;
   if(!["admin","staff"].includes(role))return;
   const available=role==="admin"?data().clients:await get(supabase.rpc("staff_client_labels"));
   const content=$("knowledge-content");
   if(data().currentSection!=="knowledge")return;
   if(!available.length){content.innerHTML='<div class="panel">No clients available.</div>';return;}
   const clients=[...available].sort((a,b)=>(a.full_name||a.company_name||"").localeCompare(b.full_name||b.company_name||""));
   content.innerHTML=`<div class="knowledge-client-list">${clients.map(client=>`
     <details class="knowledge-client-card" data-knowledge-client="${esc(client.client_id)}">
       <summary><span><strong>${esc(client.full_name||client.company_name||"Client")}</strong>
       ${client.company_name&&client.full_name?`<small>${esc(client.company_name)}</small>`:""}</span></summary>
       <div class="knowledge-client-body"></div>
     </details>`).join("")}</div>`;
   const cards=[...content.querySelectorAll("[data-knowledge-client]")];
   let activeCard;
   for(const card of cards)card.addEventListener("toggle",guard(async()=>{
     if(!card.open||!card.isConnected)return;
     const panel=card.querySelector(".knowledge-client-body");
     if(activeCard===card&&panel.dataset.loaded)return;
     for(const other of cards){
       if(other===card)continue;
       other.open=false;
       const otherPanel=other.querySelector(".knowledge-client-body");
       otherPanel.replaceChildren();
       delete otherPanel.dataset.loaded;
     }
     activeCard=card;
     const client=clients.find(row=>row.client_id===card.dataset.knowledgeClient);
     const isCurrent=()=>card.isConnected&&card.open&&activeCard===card&&data().currentSection==="knowledge";
     panel.innerHTML='<p class="muted" role="status">Loading client hub…</p>';
     try{
       if(role==="admin"){
         await clientHub(client,panel,isCurrent);
       }else{
         const [shared]=await get(supabase.rpc("staff_client_knowledge",{wanted:client.client_id}));
         if(!isCurrent())return;
         renderSharedHub(panel,shared);
       }
       if(isCurrent())panel.dataset.loaded="true";
     }catch(error){
       if(isCurrent())panel.textContent="Couldn’t load this client hub. Close and reopen it to retry.";
       throw error;
     }
   }));
 }

 function renderSharedHub(content,shared){
     const details=Object.entries(shared?.details||{}).filter(([,value])=>value);
     const items=shared?.checklist?.length?shared.checklist:checklist.map(name=>({name,done:false}));
     content.innerHTML=`<div class="two-col knowledge-columns"><section class="panel knowledge-reference"><h3>Knowledge hub</h3>
       ${details.map(([key,value])=>`<div class="upgrade-row"><strong>${esc(key)}</strong><p class="shared-note">${esc(value)}</p></div>`).join("")||'<p class="muted">No shared details yet.</p>'}</section>
       <details class="panel knowledge-block knowledge-onboarding"><summary>Onboarding</summary><progress class="knowledge-progress" aria-label="Onboarding progress" value="${items.filter(item=>item.done).length}" max="${items.length}"></progress>${items.map(item=>`<div class="knowledge-check-row"><span>${esc(item.name)}</span><small class="badge ${item.done?"active":""}">${item.done?"Complete":"To do"}</small></div>`).join("")}</details></div>`;
 }

 async function clientHub(client,panel=null,isCurrent=()=>true){
   if(!admin()||!client)return;
   const saved=await get(table("client_hubs").select("*").eq("client_id",client.client_id).maybeSingle())||{};
   const checks=saved.checklist?.length?saved.checklist:checklist.map(name=>({name,done:false}));
   const markup=`<p class="muted">${esc(client.company_name||client.full_name)}</p>
     <form id="client-hub-form"><div class="two-col">${field("package","Package",client.package_name)}${field("hours","Allocated weekly hours",client.hours_per_week,"number",true)}</div>
     ${field("billing_address","Billing address",client.billing_address)}
     <label><input type="checkbox" name="pinned" ${saved.pinned?"checked":""}> Pin client</label>
     <details class="knowledge-block knowledge-reference"><summary>Knowledge hub</summary><div class="knowledge-fields">${hubSections.map((label,i)=>{
       const value=esc(saved.details?.[label]??"");
       return `<label class="knowledge-field"><span class="knowledge-field-title">${esc(label)}</span><span class="knowledge-field-input" data-note-text="${value}"><textarea name="hub-${i}" rows="3">
${value}</textarea></span></label>`;
     }).join("")}</div></details>
     <details class="knowledge-block knowledge-onboarding"><summary>Onboarding · <strong id="onboarding-percent"></strong></summary><progress class="knowledge-progress" id="onboarding-progress" max="100" value="0" aria-label="Onboarding progress"></progress><div id="onboarding-checks"></div>
     <div class="table-actions"><input id="custom-checklist-item" placeholder="New checklist item"><button type="button" class="mini" id="add-checklist-item">Add item</button></div></details>
     <details class="knowledge-block knowledge-reports"><summary>Weekly performance reports</summary><p class="muted small">Automatic delivery is recorded as a preference. Delivery is disabled in beta.</p>
     <label><input type="checkbox" name="automatic_reports" ${saved.automatic_reports?"checked":""}> Automatic weekly report delivery</label>
     <button type="button" class="mini" id="hub-performance">Open reports</button></details>
     <button class="primary">Save client hub</button></form>`;
   if(panel){if(!isCurrent())return;panel.innerHTML=`<div class="form-panel">${markup}</div>`;}
   else showModal("<h2>Knowledge &amp; onboarding</h2>"+markup);
   $("client-hub-form").querySelector(".knowledge-fields").addEventListener("input",event=>{
     if(event.target instanceof HTMLTextAreaElement){
       event.target.parentElement.dataset.noteText=event.target.value;
     }
   });
   const percent=()=>{const complete=Math.round(checks.filter(row=>row.done).length/checks.length*100);$("onboarding-percent").textContent=complete+"%";$("onboarding-progress").value=complete;};
   function showChecks(){
     $("onboarding-checks").innerHTML=checks.map((row,i)=>`<label><input type="checkbox" data-onboard="${i}" ${row.done?"checked":""}> ${esc(row.name)}</label>`).join("");
     $("onboarding-checks").onchange=event=>{checks[Number(event.target.dataset.onboard)].done=event.target.checked;percent();};
     percent();
   }
   showChecks();
   $("add-checklist-item").onclick=()=>{const input=$("custom-checklist-item");const value=input.value.trim();if(value){checks.push({name:value,done:false});input.value="";showChecks();}};
   $("hub-performance").onclick=guard(()=>performance(client.client_id));
   bindForm("client-hub-form",async (_form,values)=>{
     const details=Object.fromEntries(hubSections.map((name,i)=>[name,values.get("hub-"+i)]));
     const hours=Number(values.get("hours"));
     if(hours<0||hours>168)throw Error("Enter a weekly allocation between 0 and 168 hours.");
     await get(table("profiles").update({package_name:values.get("package"),hours_per_week:hours,billing_address:values.get("billing_address")}).eq("id",client.id));
     await get(table("client_hubs").upsert({client_id:client.client_id,details,checklist:checks,pinned:values.has("pinned"),automatic_reports:values.has("automatic_reports")}));
     await activity("Updated client hub for "+(client.company_name||client.full_name));
     if(!panel)closeModal();
     await ctx.reloadClients();flash("Client knowledge and onboarding saved.",true);
     if(panel&&isCurrent())await clientHub(data().clients.find(row=>row.client_id===client.client_id)||client,panel,isCurrent);
     await overview();
   });
 }

 async function performance(clientId,week=ctx.weekStart()){
   if(!admin())return;
   await loadLeads();
   const end=ctx.weekEnd(week);
   const [saved,history]=await Promise.all([
     get(table("performance_reports").select("*").eq("client_id",clientId).eq("week_start",week).maybeSingle()),
     get(table("performance_reports").select("week_start").eq("client_id",clientId).order("week_start",{ascending:false}))
   ]);
   const counts=leadSummary(cachedLeads.filter(row=>row.client_id===clientId),cachedEvents,week,end);
   const {tasks,timeLogs}=data();
   const report=saved?.report||{hours:timeLogs.filter(row=>row.client_id===clientId&&inRange(row.work_date,week,end)).reduce((sum,row)=>sum+Number(row.minutes)/60,0).toFixed(2),
     tasks:tasks.filter(row=>row.client_id===clientId&&row.status==="Completed"&&row.completed_at&&inRange(brisbaneDate(new Date(row.completed_at)),week,end)).length,
     engagements:counts[0],responses:counts[1],conversations:counts[2],offers:counts[4],bookings:counts[5],conversions:counts[6]};
   showModal(`<h2>Weekly performance report</h2><p>${esc(label(clientId))}</p><form id="performance-form">
     ${field("week","Week starting Monday",week,"date",true)}
     ${history.length?`<label>Saved weeks<select id="saved-performance"><option value="">Select saved week</option>${history.map(row=>`<option>${row.week_start}</option>`).join("")}</select></label>`:""}
     <div class="two-col">${reportMetrics.map(([key,title])=>field(key,title,report[key],"number",true)).join("")}</div>
     ${textarea("achievements","Key achievements",report.achievements)}${textarea("notes","Additional notes",report.notes)}
     <div class="table-actions"><button class="primary" value="save">Save report</button><button class="mini" value="preview">Preview PDF</button><button class="mini" value="download">Download PDF</button></div></form>`);
   const form=$("performance-form");
   form.elements.hours.step=".01";
   form.elements.week.onchange=guard(()=>{const value=form.elements.week.value;if(new Date(value+"T12:00:00Z").getUTCDay()!==1){form.elements.week.value=week;throw Error("Select a Monday.");}return performance(clientId,value);});
   if($("saved-performance"))$("saved-performance").onchange=guard(event=>event.target.value&&performance(clientId,event.target.value));
   form.onsubmit=guard(async event=>{
     event.preventDefault();
     const values=Object.fromEntries(new FormData(form));
     if(event.submitter.value==="save"){
       await get(table("performance_reports").upsert({client_id:clientId,week_start:week,report:values},{onConflict:"client_id,week_start"}));
       flash("Performance report saved.",true);return;
     }
     const pdf=new jsPDF();
     const logo=new Image();logo.src="/invoice-logo.png";await logo.decode();
     pdf.addImage(logo,"PNG",16,8,31,31);
     pdf.setFontSize(20).text("Weekly performance report",16,49);
     pdf.setFontSize(12).text(label(clientId)+"   "+week+" to "+end,16,58);
     let y=72;
     for(const [key,title] of [...reportMetrics,["achievements","Key achievements"],["notes","Additional notes"]]){
       for(const line of pdf.splitTextToSize(title+"   "+(values[key]||"—"),176)){
         if(y>278){pdf.addPage();y=22;}
         pdf.text(line,16,y);y+=7;
       }
       y+=3;
     }
     if(event.submitter.value==="download")return pdf.save("HOA-performance-"+week+".pdf");
     form.querySelector("iframe")?.remove();
     const frame=document.createElement("iframe");frame.className="portal-preview-frame";frame.title="Weekly performance report PDF";
     const url=URL.createObjectURL(pdf.output("blob"));frame.src=url;form.append(frame);
     setTimeout(()=>URL.revokeObjectURL(url),60000);
   });
 }

 async function overview(){
   if(!admin())return;
   const [hubs,history]=await Promise.all([
     get(table("client_hubs").select("client_id,pinned").eq("pinned",true)),
     get(table("activity_history").select("*").order("created_at",{ascending:false})),
     loadLeads()
   ]);
   const {invoices,tasks,clients,timeLogs}=data();
   const today=brisbaneDate();
   const paidInvoices=invoices.filter(invoice=>invoice.status==="Paid");
   const undatedPayments=paidInvoices.filter(invoice=>!invoice.paid_at);
   const sumPayments=rows=>rows.reduce((sum,invoice)=>sum+Number(invoice.amount),0);
   const received=start=>sumPayments(paidInvoices.filter(invoice=>invoice.paid_at&&inRange(brisbaneDate(new Date(invoice.paid_at)),start,today)));
   const hours=clients.filter(client=>client.status==="Active").map(client=>{
     const logs=timeLogs.filter(log=>log.client_id===client.client_id&&inRange(log.work_date,ctx.weekStart(),today));
     const total=logs.reduce((sum,row)=>sum+Number(row.minutes),0)/60;
     const allocated=Number(client.hours_per_week);
     const percent=allocated?100*total/allocated:0;
     const advisory=percent>=100?"100% limit reached":percent>=90?"90% alert":percent>=80?"80% alert":"";
     const unbilled=logs.filter(row=>row.billing==="Unbilled").reduce((sum,row)=>sum+Number(row.minutes),0)/60;
     const additional=logs.filter(row=>row.billing==="Additional").reduce((sum,row)=>sum+Number(row.minutes),0)/60;
     return `<div class="upgrade-row"><strong>${esc(label(client.client_id))}</strong><div class="hoa-allocation-heading"><span>${Math.round(percent)}% of weekly allocation</span><span>${esc(advisory||"")}</span></div><progress class="${percent>=100?"hoa-limit":percent>=80?"hoa-near-limit":"hoa-on-track"}" aria-label="${esc(label(client.client_id))} weekly allocation used" value="${Math.min(100,Math.max(0,percent))}" max="100"></progress><small class="muted">${total.toFixed(2)}h used · ${Math.max(0,allocated-total).toFixed(2)}h remaining · ${Math.max(additional,total-allocated,0).toFixed(2)}h additional · ${unbilled.toFixed(2)}h unbilled${advisory?" · "+advisory:""}</small></div>`;
   }).join("");
   const list=(head,rows)=>`<div class="panel"><h3>${head}</h3><div data-dashboard-list="${head}">${rows.join("")||'<p class="muted">Nothing scheduled.</p>'}</div></div>`;
   const line=text=>{
     const boundary=text.lastIndexOf(" · ");
     return boundary<0?`<div class="dashboard-event"><strong>${esc(text)}</strong></div>`:
       `<div class="dashboard-event"><strong>${esc(text.slice(0,boundary))}</strong><small class="muted">${esc(text.slice(boundary+3))}</small></div>`;
   };
   const dailyTasks=tasks.filter(row=>row.status!=="Completed"&&row.due_date===today)
     .map(row=>line(row.title+" · "+row.due_date));
   const agenda=cachedLeads.filter(row=>!["Converted","Closed"].includes(row.status));
   $("overview-upgrades").hidden=false;
   $("overview-upgrades").innerHTML=`<div class="panel workspace-quick"><div class="panel-head"><h3>Quick actions</h3></div><div class="table-actions"><button class="dashboard-button" data-quick="task">+ Task</button><button class="dashboard-button" data-quick="time">+ Time log</button><button class="dashboard-button" data-quick="lead">+ Lead</button><button class="dashboard-button" data-quick="invoices">Invoices</button><button class="dashboard-button" data-quick="finance">Finance &amp; Tax</button></div>
     <div class="workspace-metrics"><div><span>Revenue this week</span><strong>${ctx.money(received(ctx.weekStart()))}</strong></div><div><span>Revenue this month</span><strong>${ctx.money(received(today.slice(0,7)+"-01"))}</strong></div>${undatedPayments.length?`<div><span>Paid invoices without a payment date</span><strong>${ctx.money(sumPayments(undatedPayments))}</strong><small class="muted">${undatedPayments.length} invoices</small></div>`:""}</div>
     <h3 class="workspace-subhead">Pinned clients</h3><div class="table-actions">${hubs.map(h=>`<button class="dashboard-button" data-open-hub="${h.client_id}">${esc(label(h.client_id))}</button>`).join("")||'<p class="muted">Pin a client from their knowledge hub.</p>'}</div></div>
     <div class="panel"><h3>Weekly client allocations</h3><div data-dashboard-list="Weekly client allocations">${hours}</div></div>
     <div class="upgrade-grid">
     <div class="panel"><h3 id="daily-tasks-heading">Daily to-do list</h3>
       <div data-dashboard-list="Daily to-do list">${dailyTasks.join("")||'<p class="muted">Nothing scheduled.</p>'}</div>
     </div>
     ${list("Follow-up reminders",agenda.filter(row=>row.follow_up&&!row.follow_up_completed_at).sort((a,b)=>a.follow_up.localeCompare(b.follow_up)).map(row=>line(row.name+" · "+row.follow_up)))}
     ${list("Upcoming discovery calls",agenda.filter(row=>row.discovery_call&&new Date(row.discovery_call)>=new Date()).sort((a,b)=>a.discovery_call.localeCompare(b.discovery_call)).map(row=>line(row.name+" · "+formatCall(row.discovery_call))))}
     <details class="panel"><summary>Activity history</summary><div data-dashboard-list="Activity history">${history.map(row=>line(row.action+" · "+formatCall(row.created_at))).join("")||'<p class="muted">No activity recorded.</p>'}</div></details></div>`;
   $("overview-upgrades").querySelectorAll("[data-dashboard-list]").forEach(list=>fitDashboardList(list,list.dataset.dashboardList));
   $("overview-upgrades").querySelectorAll("[data-quick]").forEach(button=>button.onclick=()=>({
     task:()=>ctx.quick("task"),time:()=>ctx.quick("time"),lead:()=>editLead(),invoices:()=>ctx.go("invoices"),finance:()=>{location.href="finance-hub.html";}
   })[button.dataset.quick]());
   $("overview-upgrades").querySelectorAll("[data-open-hub]").forEach(button=>button.onclick=guard(()=>clientHub(clients.find(c=>c.client_id===button.dataset.openHub))));
 }
 function search(){
   if(!admin())return;
   showModal('<h2>Search portal</h2><label>Search clients, tasks, files, invoices, leads and notes<input id="portal-search-input" type="search" autocomplete="off"></label><div id="portal-search-results"></div>');
   const {clients,tasks,files,invoices}=data();
   const input=$("portal-search-input");
   const render=guard(async()=>{
     const term=input.value.trim().toLowerCase();
     if(!term){$("portal-search-results").textContent="";return;}
     const [leads,notes,hubs]=await Promise.all([get(table("leads").select("*")),get(table("client_private_notes").select("*")),get(table("client_hubs").select("*"))]);
     if(!input.isConnected||input.value.trim().toLowerCase()!==term)return;
     const items=[
       ...clients.map(row=>[row.full_name+" · "+row.company_name,"Client",row.email,()=>clientHub(row)]),
       ...tasks.map(row=>[row.title,"Task",row.description,()=>ctx.quick("task",row.id)]),
       ...files.map(row=>[row.name,"File","",()=>ctx.quick("file",row.id)]),
       ...invoices.map(row=>[row.invoice_number,"Invoice",row.description,()=>ctx.quick("invoice",row.id)]),
       ...leads.map(row=>[row.name,"Lead",(row.instagram||"")+" "+(row.notes||""),()=>editLead(row)]),
       ...notes.map(row=>[label(row.client_id),"Private note",row.notes,()=>{closeModal();ctx.go("notes");}]),
       ...hubs.map(row=>[label(row.client_id),"Knowledge hub",Object.values(row.details).join(" "),()=>clientHub(clients.find(c=>c.client_id===row.client_id))])
     ].filter(row=>row.slice(0,3).join(" ").toLowerCase().includes(term)).slice(0,30);
     $("portal-search-results").innerHTML=items.map(([title,type],index)=>`<p><button class="text-btn" data-search-result="${index}">${esc(title)}</button> <small>${type}</small></p>`).join("")||"<p>No matching records.</p>";
     $("portal-search-results").querySelectorAll("[data-search-result]").forEach(button=>button.onclick=guard(items[Number(button.dataset.searchResult)][3]));
   });
   let timer;
   input.oninput=()=>{clearTimeout(timer);timer=setTimeout(render,250);};
   input.focus();
 }
 const descriptionFields=(row={})=>`<label>Heading<input name="heading" value="${esc(row.heading||"")}" maxlength="100" required></label>
   <label>Message<textarea name="description" rows="4" required>
${esc(row.description||"")}</textarea></label>`;
 const descriptionValues=values=>{
   const heading=values.get("heading").trim(),description=values.get("description").trim();
   if(!heading||!description)throw Error("Enter a heading and a message.");
   return {heading,description};
 };
 const savedDescriptions=async()=>{
   const rows=await get(table("saved_time_descriptions").select("*").order("description"));
   return rows.sort((a,b)=>(a.heading||a.description).localeCompare(b.heading||b.description));
 };
 async function descriptions(){
   if(!admin())return;
   const rows=await savedDescriptions();
   if(data().currentSection!=="time")return;
   $("saved-time-description-section").innerHTML=`<section class="client-section template-library">
     <div class="section-head"><div><div class="eyebrow">Time Tracking</div><h2>Saved descriptions</h2><p class="muted small">Copy a description or select it when adding a time log.</p></div></div>
     <div id="saved-description-rows" class="dashboard-panels template-card-grid">${rows.map((row,index)=>`<article class="panel template-card">
       <h3>${esc(row.heading||"Saved description "+(index+1))}</h3><p class="muted small shared-note">${esc(row.description)}</p>
       <div class="table-actions"><button class="dashboard-button" type="button" data-copy-template="${row.id}">Copy</button><button class="dashboard-button" type="button" data-edit-template="${row.id}">Edit</button><button class="mini danger" type="button" data-delete-template="${row.id}">Delete</button></div></article>`).join("")||'<p class="muted">No saved descriptions yet.</p>'}</div>
     <form id="description-form" class="template-add-form">${descriptionFields()}<button class="dashboard-button">Add description</button></form></section>`;
   $("saved-description-rows").querySelectorAll("[data-copy-template]").forEach(button=>button.onclick=guard(async()=>{
     const row=rows.find(item=>item.id===button.dataset.copyTemplate);
     await navigator.clipboard.writeText(row.description);
     button.textContent="Copied";
   }));
   bindForm("description-form",async (_form,values)=>{await get(table("saved_time_descriptions").insert(descriptionValues(values)));await descriptions();});
   $("saved-description-rows").querySelectorAll("[data-edit-template]").forEach(button=>button.onclick=guard(async()=>{
     const row=rows.find(item=>item.id===button.dataset.editTemplate);
     showModal(`<h2>Edit saved description</h2><form id="edit-description-form" class="template-add-form">${descriptionFields(row)}<button class="primary">Save description</button></form>`);
     bindForm("edit-description-form",async (_form,values)=>{
       await get(table("saved_time_descriptions").update(descriptionValues(values)).eq("id",row.id));
       closeModal();
       await descriptions();
     });
   }));
   $("saved-description-rows").querySelectorAll("[data-delete-template]").forEach(button=>button.onclick=guard(async()=>{
     if(confirm("Delete this saved description?")){await get(table("saved_time_descriptions").delete().eq("id",button.dataset.deleteTemplate));await descriptions();}
   }));
 }
 async function wireDescriptions(form){
   if(!admin()||!form)return;
   const rows=await savedDescriptions();
   if(!form.isConnected||!rows.length)return;
   const picker=document.createElement("select");
   picker.setAttribute("aria-label","Saved time description");
   picker.innerHTML='<option value="">Use saved description</option>'+rows.map((row,i)=>`<option value="${i}">${esc(row.heading||row.description)}</option>`).join("");
   picker.onchange=()=>{if(picker.value!=="")$("t-desc").value=rows[Number(picker.value)].description;};
   $("t-desc").before(picker);
 }
 async function staff(){
   if(!admin())return;
   const testMode=window.HOA_CONFIG?.BETA===true;
   $("new-beta-staff").textContent=testMode?"+ Create test staff":"+ Create staff";
   $("new-beta-staff").onclick=()=>{
     showModal(`<h2>Create ${testMode?"test ":""}staff login</h2><p class="muted">${testMode?"Use a fictional email ending in @hoa-beta.example. ":""}A temporary password will be shown after creation.</p><form id="new-staff-form">${field("name","Name","","text",true)}${field("email",testMode?"Fictional @hoa-beta.example email":"Staff email","","email",true)}<button class="primary">Create staff account</button></form>`);
     bindForm("new-staff-form",async(_form,values)=>{
       const email=values.get("email").trim().toLowerCase(),name=values.get("name").trim();
       let result;
       if(testMode)result=await get(supabase.rpc("create_beta_account",{test_email:email,test_name:name,test_role:"staff",test_company:""}));
       else{
         const {data}=await supabase.auth.getSession();
         if(!data.session)throw Error("Please sign in again.");
         const response=await fetch("/api/create-staff",{method:"POST",headers:{Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},body:JSON.stringify({email,name})});
         result=await response.json();
         if(!response.ok)throw Error(result.error||"Unable to create staff account.");
       }
       showModal(`<h2>${testMode?"Test staff":"Staff"} account created</h2><p>${esc(result.email)}</p><p>Temporary password · <code>${esc(result.password)}</code></p><div class="table-actions"><button class="mini" id="copy-staff-login">Copy test login</button><button class="mini" id="finish-staff-creation">Done</button></div>`);
       $("copy-staff-login").onclick=guard(async()=>{
         await navigator.clipboard.writeText(`HOA portal: ${location.origin}/portal\nEmail: ${result.email}\nTemporary password: ${result.password}`);
         $("copy-staff-login").textContent="Copied";
       });
       $("finish-staff-creation").onclick=guard(async()=>{closeModal();await staff();});
     });
   };
   const [members,allocations,chatPermissions]=await Promise.all([
     get(table("profiles").select("*").eq("role","staff").order("full_name")),get(table("staff_allocations").select("*")),
     get(table("staff_chat_permissions").select("staff_id,can_message_clients"))
   ]);
   const {tasks,timeLogs}=data();
   $("staff-list").innerHTML=members.map(person=>{
     const assigned=tasks.filter(t=>t.assigned_to===person.id);
     const time=timeLogs.filter(t=>t.created_by===person.id&&t.work_date>=ctx.weekStart()).reduce((sum,t)=>sum+Number(t.minutes),0)/60;
     return `<div class="panel workspace-staff-card"><div class="panel-head"><h3>${esc(person.full_name)}</h3><span class="badge ${person.status==="Active"?"active":"archived"}">${esc(person.status)}</span></div><p class="muted small">${esc(person.email)}</p><p class="muted small">${esc(allocations.filter(a=>a.staff_id===person.id).map(a=>label(a.client_id)).join(", ")||"No client allocations")}</p><p class="muted small">${assigned.filter(t=>t.status!=="Completed").length} open tasks · ${assigned.filter(t=>t.status==="Completed").length} completed · ${time.toFixed(2)}h this week</p><button class="dashboard-button" data-staff-edit="${person.id}">Manage staff</button></div>`;
   }).join("")||'<p class="muted">No staff accounts yet.</p>';
   $("staff-list").querySelectorAll("[data-staff-edit]").forEach(button=>button.onclick=()=>{
     const person=members.find(row=>row.id===button.dataset.staffEdit);
     const selected=new Set(allocations.filter(row=>row.staff_id===person.id).map(row=>row.client_id));
     const canMessageClients=chatPermissions.find(row=>row.staff_id===person.id)?.can_message_clients??true;
     showModal(`<h2>${esc(person.full_name)}</h2><form id="staff-form">
       <label>Status<select name="status"><option>Active</option><option ${person.status!=="Active"?"selected":""}>Paused</option></select></label>
       <label><input type="checkbox" name="client-messaging" ${canMessageClients?"checked":""}> Can message clients</label>
       <p class="muted small">Applies to assigned clients. Staff can still read conversations and message administrators.</p>
       <h3>Client allocations</h3>
       ${data().clients.map(c=>`<label><input type="checkbox" name="client" value="${c.client_id}" ${selected.has(c.client_id)?"checked":""}> ${esc(label(c.client_id))}</label>`).join("")}
       <h3>Assigned tasks</h3><p class="muted small">Choose the tasks this staff member should see under each allocated client.</p>${tasks.map(t=>`<label><input type="checkbox" name="task" data-task-client="${t.client_id}" value="${t.id}" ${t.assigned_to===person.id?"checked":""} ${t.assigned_to&&t.assigned_to!==person.id?"disabled":""}> ${esc(t.title)}</label>`).join("")}
       <button class="primary">Save staff access</button></form>`);
     bindForm("staff-form",async(form,values)=>{
       const clients=values.getAll("client");
       const selectedTasks=Array.from(form.querySelectorAll('[name=task]:checked:not(:disabled)'));
       if(selectedTasks.some(t=>!clients.includes(t.dataset.taskClient)))throw Error("Allocate the staff member to each selected task’s client first.");
       await get(supabase.rpc("save_staff_access_with_chat",{person:person.id,new_status:values.get("status"),clients,assigned_tasks:selectedTasks.map(t=>t.value),allow_client_messages:values.has("client-messaging")}));
       await activity("Updated staff access for "+person.full_name);
       closeModal();await ctx.reloadTasks();await staff();
     });
   });
 }
 async function staffWorkspace(markViewed=false){
   const {me}=data();
   const [assignments,clients]=await Promise.all([
     get(table("staff_allocations").select("client_id").eq("staff_id",me.id)),
     get(supabase.rpc("staff_client_labels")),
     ctx.reloadTasks(),
     ctx.reloadTime()
   ]);
   if(data().currentSection!=="staff-workspace")return;
   if(markViewed)ctx.markStaffWorkspaceViewed();
   const {tasks,timeLogs}=data();
   const allocatedIds=new Set(assignments.map(a=>a.client_id));
   const allowed=clients.filter(c=>allocatedIds.has(c.client_id))
     .sort((a,b)=>(a.company_name||a.full_name).localeCompare(b.company_name||b.full_name));
   const workspace=$("staff-workspace-content");
   const week=ctx.weekStart(),end=ctx.weekEnd(week);
   const ownLogs=timeLogs.filter(log=>allocatedIds.has(log.client_id)&&log.created_by===me.id);
   const weeklyLogs=ownLogs.filter(log=>inRange(log.work_date,week,end));
   const weeklyMinutes=weeklyLogs.reduce((sum,log)=>sum+Number(log.minutes),0);
   const openTasks=tasks.filter(task=>allocatedIds.has(task.client_id)&&task.assigned_to===me.id&&task.status!=="Completed")
     .sort((a,b)=>(a.due_date||"9999").localeCompare(b.due_date||"9999"));
   const prettyDate=date=>date?new Date(date+"T12:00:00+10:00").toLocaleDateString("en-AU",{day:"2-digit",month:"short",year:"numeric",timeZone:"Australia/Brisbane"}):"No due date";
   const clientName=id=>{const client=allowed.find(row=>row.client_id===id);return client?.company_name||client?.full_name||"Client";};
   const stat=(icon,number,title)=>`<div class="stat"><i aria-hidden="true">${icon}</i><div><b>${number}</b><span>${title}</span></div></div>`;
   $("staff-dashboard-summary").innerHTML=`<div class="hero-panel">
     <div class="hero-copy"><h1>Welcome, <em>${esc((me.full_name||"").split(" ")[0]||"there")}</em></h1><p>Your assigned clients, tasks and time for the week.</p>
     <div class="stats">${stat("♙",allowed.length,"Assigned clients")}${stat("☷",openTasks.length,"My open tasks")}${stat("◷",(weeklyMinutes/60).toFixed(1)+"h","My time this week")}</div></div>
     <div class="hero-art"><img src="workspace-2.png" alt="Haus Of Assistants workspace"><div class="hero-quote">Organisation<br><em>creates freedom</em></div></div>
   </div>`;
   workspace.innerHTML=`<section class="panel dashboard-secondary">
     <div class="panel-head"><h3>My clients</h3></div>
     <div data-dashboard-list="My clients">${allowed.map(client=>{
       const name=clientName(client.client_id);
       return `<div class="client-dash"><span class="client-dot">${esc(name.slice(0,2).toUpperCase())}</span><div><strong>${esc(name)}</strong><small>${esc(client.full_name)}</small></div>
         <button type="button" class="text-btn" data-staff-client="${esc(client.client_id)}">Open</button></div>`;
     }).join("")||'<p class="muted small">No clients assigned yet.</p>'}</div>
   </section>
   <section class="panel time-dashboard"><div class="panel-head"><h3>This week’s time tracking</h3><button class="text-btn" data-staff-jump="time">View all</button></div>
     <div class="staff-time-total"><strong>${(weeklyMinutes/60).toFixed(1)}h</strong><span class="muted small">My time logged</span></div>
     <div data-dashboard-list="This week’s time tracking">${weeklyLogs.map(log=>`<div class="dashboard-event"><strong>${esc(log.description)}</strong><small class="muted">${esc(clientName(log.client_id))} · ${esc(prettyDate(log.work_date))} · ${Number(log.minutes)} min</small></div>`).join("")||'<p class="muted small">No time logged this week.</p>'}</div>
   </section>
   <section class="panel"><div class="panel-head"><h3>Upcoming tasks</h3></div>
     <div data-dashboard-list="Upcoming tasks">${openTasks.map(task=>`<div class="dash-task"><span class="task-check" aria-hidden="true"></span><div><strong>${esc(task.title)}</strong><small>${esc(clientName(task.client_id))}</small></div><span class="due-pill">${esc(prettyDate(task.due_date))}</span></div>`).join("")||'<p class="muted small">No open tasks assigned to you.</p>'}</div>
   </section>
   <section class="panel"><div class="panel-head"><h3>Quick actions</h3></div>
     <div class="table-actions staff-quick-actions"><button id="staff-log" class="dashboard-button" ${allowed.length?"":"disabled"}>+ Add time log</button><button class="dashboard-button" data-staff-jump="files">Files</button><button class="dashboard-button" data-staff-jump="knowledge">Knowledge &amp; Onboarding</button><button class="dashboard-button" data-staff-jump="chat">Chat</button></div>
   </section>`;
   workspace.querySelectorAll("[data-dashboard-list]").forEach(list=>fitDashboardList(list,list.dataset.dashboardList));
   workspace.querySelectorAll("[data-staff-jump]").forEach(button=>button.onclick=()=>ctx.go(button.dataset.staffJump));
   function openTimeLog(clientId=""){
     showModal(`<h2>Add staff time log</h2><form id="staff-log-form">${clientSelect(clientId,allowed)}${field("work_date","Date",brisbaneDate(),"date",true)}
       ${field("description","Description","","text",true)}${field("start_time","Start","","time",true)}${field("end_time","End","","time",true)}<button class="primary">Save time log</button></form>`);
     bindForm("staff-log-form",async(_form,values)=>{
       const row=Object.fromEntries(values);
       const mins=time=>{const [h,m]=time.split(":").map(Number);return h*60+m;};
       const minutes=(1440+mins(row.end_time)-mins(row.start_time))%1440;
       if(!minutes)throw Error("Enter different start and end times.");
       await get(table("time_logs").insert({...row,minutes,created_by:me.id}));
       closeModal();await ctx.reloadTime();await staffWorkspace();
     });
   }
   $("staff-log").onclick=()=>openTimeLog();
   workspace.querySelectorAll("[data-staff-client]").forEach(button=>{
     button.onclick=guard(()=>openStaffClient(allowed.find(client=>client.client_id===button.dataset.staffClient),openTimeLog));
   });
 }

 async function openStaffClient(client,logTime){
   if(!client||data().role!=="staff")return;
   const cid=client.client_id;
   const [files,leads,reports,hubs]=await Promise.all([
     get(table("files").select("id,name,path,created_at").eq("client_id",cid).order("created_at",{ascending:false})),
     get(table("leads").select("name,instagram,status,follow_up,discovery_call,notes").eq("client_id",cid)),
     get(table("performance_reports").select("week_start,report").eq("client_id",cid).order("week_start",{ascending:false})),
     get(supabase.rpc("staff_client_knowledge",{wanted:cid}))
   ]);
   const {tasks,timeLogs,timeReports}=data();
   const clientTasks=tasks.filter(task=>task.client_id===cid);
   const clientLogs=timeLogs.filter(log=>log.client_id===cid);
   const weeklyReports=timeReports.filter(report=>report.client_id===cid);
   const hub=hubs[0];
   const section=(title,rows,empty)=>`<details class="upgrade-row"><summary>${title}</summary>${rows.join("")||`<p class="muted">${empty}</p>`}</details>`;
   const textBlock=value=>`<p style="white-space:pre-wrap">${esc(value)}</p>`;
   showModal(`<h2>${esc(client.company_name||client.full_name)}</h2>
     <div class="table-actions"><button class="mini" type="button" id="staff-client-chat">Open chat</button>
     <button class="dashboard-button" type="button" id="staff-client-password">Open password vault</button>
     ${logTime?'<button class="dashboard-button" type="button" id="staff-client-log">+ Log time</button>':""}</div>
     <label>Upload files<input id="staff-file-upload" type="file" multiple></label>
     ${section("Tasks",clientTasks.map(task=>`<div class="dashboard-event"><strong>${esc(task.title)}</strong><small class="muted">${esc(task.status)} · ${esc(task.due_date||"No due date")}</small>${task.description?textBlock(task.description):""}</div>`),"No tasks for this client yet.")}
     ${section("Files",files.map(file=>`<div class="upgrade-row"><strong>${esc(file.name)}</strong><button class="mini" type="button" data-staff-file="${esc(file.id)}">Download</button></div>`),"No client files yet.")}
     ${section("Knowledge hub",Object.entries(hub?.details||{}).filter(([,value])=>value).map(([key,value])=>`<div><strong>${esc(key)}</strong>${textBlock(value)}</div>`),"No shared knowledge entries yet.")}
     ${section("Onboarding",(hub?.checklist||[]).map(item=>`<p>${item.done?"Complete":"To do"} · ${esc(item.name)}</p>`),"No onboarding entries yet.")}

     ${section("Outreach",leads.map(lead=>`<div class="upgrade-row"><strong>${esc(lead.name)} ${esc(lead.instagram)}</strong><small>${esc(lead.status)}${lead.follow_up?" · Follow-up "+esc(lead.follow_up):""}${lead.discovery_call?" · Call "+esc(formatCall(lead.discovery_call)):""}</small>${lead.notes?textBlock(lead.notes):""}</div>`),"No outreach leads yet.")}
     ${section("Time tracking",clientLogs.map(log=>`<p>${esc(log.work_date)} · ${esc(log.description)} · ${Number(log.minutes)} min</p>`),"No time logs yet.")}
     ${section("Weekly time reports",weeklyReports.map(report=>`<div class="upgrade-row"><span>${esc(report.week_start)} to ${esc(report.week_end)}</span><button class="mini" type="button" data-staff-report="${esc(report.id)}">Download PDF</button></div>`),"No time reports yet.")}
     ${section("Performance reports",reports.map(row=>`<details><summary>Week of ${esc(row.week_start)}</summary>${reportMetrics.map(([key,title])=>`<p>${title} · ${esc(row.report?.[key]??"—")}</p>`).join("")}${textBlock(row.report?.achievements||"")}${textBlock(row.report?.notes||"")}</details>`),"No performance reports yet.")}`);
   $("staff-client-chat").onclick=()=>{closeModal();ctx.go("chat");};
   if($("staff-client-log"))$("staff-client-log").onclick=()=>logTime(cid);
   $("staff-client-password").onclick=()=>{closeModal();ctx.quick("password",cid);};
   $("staff-file-upload").onchange=guard(async event=>{
     const input=event.target;
     const selected=[...input.files];
     const storage=supabase.storage.from("client-files");
     input.disabled=true;
     try{
       for(const file of selected){
         const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
         const path=`${cid}/files/${crypto.randomUUID()}-${safeName}`;
         const type=file.type||"application/octet-stream";
         await get(storage.upload(path,file,{contentType:type,upsert:false}));
         const result=await table("files").insert({client_id:cid,name:file.name,path,content_type:type,size_bytes:file.size,uploaded_by:data().me.id});
         if(result.error){await storage.remove([path]);throw result.error;}
       }
       if(input.isConnected)await openStaffClient(client,logTime);
       flash("Files uploaded.",true);
     }finally{if(input.isConnected){input.value="";input.disabled=false;}}
   });
   $("modal-body").querySelectorAll("[data-staff-file]").forEach(button=>button.onclick=guard(async()=>{
     const file=files.find(row=>row.id===button.dataset.staffFile);
     const storage=await get(supabase.storage.from("client-files").createSignedUrl(file.path,60,{download:file.name}));
     window.location.assign(storage.signedUrl);
   }));
   $("modal-body").querySelectorAll("[data-staff-report]").forEach(button=>button.onclick=()=>ctx.downloadTimeReport(button.dataset.staffReport));
 }

 let chatContact="",chatTimer,chatRequest=0;
 async function directChat(selectedClientId){
   clearInterval(chatTimer);
   const request=++chatRequest;
   const {me,role}=data();
   const contacts=await get(supabase.rpc("beta_chat_contacts"));
   if(role==="admin"){
     for(const client of ctx.chatClients()){
       const contact=contacts.find(row=>row.id===client.id);
       if(contact)contact.legacyClientId=client.client_id;
       else if(client.client_id)contacts.push({...client,legacyClientId:client.client_id,readOnly:true});
     }
   }
   if(role==="client"){
     const office=contacts.find(contact=>contact.role==="admin");
     if(office)office.legacyClientId=me.client_id;
   }
   if(request!==chatRequest||data().currentSection!=="chat")return;
   const archivedIds=new Set(role==="client"?[]:ctx.chatClients().filter(c=>c.status==="Archived").map(c=>c.id));
   const isArchived=c=>!!c&&role!=="client"&&(archivedIds.has(c.id)||(c.role==="client"&&c.status==="Archived"));
   for(const c of contacts)if(isArchived(c))c.readOnly=true;
   let open=contacts.find(contact=>selectedClientId&&contact.legacyClientId===selectedClientId)
     ||contacts.find(contact=>contact.id===chatContact)||contacts.find(c=>!isArchived(c));
   const markedClients=new Set();
   $("chat-content").innerHTML=`<div class="panel workspace-chat"><div id="direct-chat-contacts" aria-label="Chat contacts"></div><div class="chat-conversation"><h3 id="direct-chat-recipient"></h3><div id="direct-chat-thread" aria-live="polite"></div>
     <p id="direct-chat-restriction" class="muted small" hidden>Client messaging is turned off for your account. You can still read this conversation.</p><form id="direct-chat-form" hidden><label>Message<textarea name="body" rows="2" maxlength="4000" placeholder="Write a message…"></textarea></label><div class="chat-composer-actions"><button class="primary" type="submit">Send message</button></div></form></div></div>`;
   const contactsElement=$("direct-chat-contacts"),thread=$("direct-chat-thread"),form=$("direct-chat-form");
   const restriction=$("direct-chat-restriction");
   async function loadThread(revealLatest=false){
     if(request!==chatRequest||data().currentSection!=="chat"||!thread.isConnected)return;
     $("direct-chat-recipient").textContent=open?.full_name||"Chat";
     if(!open){thread.textContent="No available chat contacts.";form.hidden=true;return;}
     const target=open;
     const [direct,legacy,allowed]=await Promise.all([
       get(table("beta_direct_messages").select("sender_id,recipient_id,body,created_at")
         .or(`and(sender_id.eq.${me.id},recipient_id.eq.${target.id}),and(sender_id.eq.${target.id},recipient_id.eq.${me.id})`)
         .order("created_at",{ascending:false}).limit(100)),
       target.legacyClientId ? get(table("messages").select("sender_id,body,created_at")
         .eq("client_id",target.legacyClientId).order("created_at")) : [],
       role==="staff"&&target.role==="client" ? get(supabase.rpc("staff_client_message_allowed",{recipient:target.id})) : true
     ]);
     if(request!==chatRequest||open!==target||!thread.isConnected||data().currentSection!=="chat")return;
     form.hidden=Boolean(target.readOnly)||!allowed;
     restriction.hidden=allowed;
     const term=$("chat-search").value.trim().toLowerCase();
     const matchesContact=[target.full_name,target.company_name,target.role].join(" ").toLowerCase().includes(term);
     const rows=[...direct,...legacy].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));
     const markup=rows.filter(row=>matchesContact||row.body.toLowerCase().includes(term)).map(row=>{
       const own=row.sender_id===me.id;
       const sender=own?"You":row.sender_id===target.id?target.full_name:ctx.chatSenderName(row.sender_id)||"Haus Of Assistants";
       return `<article class="chat-message ${own?"chat-message-own":""}"><small>${esc(sender)} · ${esc(formatCall(row.created_at))}</small><p>${esc(row.body)}</p></article>`;
     }).join("")||(term?"<p>No matching messages.</p>":"<p>No messages yet.</p>");
     const atBottom=thread.scrollHeight-thread.clientHeight-thread.scrollTop<=32;
     const conversationChanged=thread.dataset.contactId!==target.id;
     const previousScroll=thread.scrollTop;
     if(thread.dataset.messageMarkup!==markup){
       thread.innerHTML=markup;
       thread.dataset.messageMarkup=markup;
     }
     thread.dataset.contactId=target.id;
     if(!term&&(revealLatest||conversationChanged||atBottom))thread.scrollTop=thread.scrollHeight;
     else if(conversationChanged)thread.scrollTop=0;
     else thread.scrollTop=previousScroll;
     if(!term)ctx.markSidebarThread(target.id,target.legacyClientId,direct,legacy);
     if(target.legacyClientId&&!markedClients.has(target.legacyClientId)){
       markedClients.add(target.legacyClientId);
       const {error}=await supabase.rpc("mark_messages_read",{target_client_id:target.legacyClientId});
       if(!error)await ctx.refreshChatUnread();
     }
   }
   function renderContacts(){
     const term=$("chat-search").value.trim().toLowerCase();
     const visible=contacts.filter(contact=>[contact.full_name,contact.company_name,contact.role].join(" ").toLowerCase().includes(term)||contact===open);
     const archived=visible.filter(isArchived);
     const renderContact=contact=>`<button type="button" class="chat-contact" aria-pressed="${open?.id===contact.id}" data-chat-contact="${esc(contact.id)}"><strong>${esc(contact.full_name)}</strong><small>${esc(contact.readOnly?"Archived · read only":contact.role)}</small></button>`;
     const expanded=term||isArchived(open)||contactsElement.querySelector(".archived-chats")?.open;
     const group=archived.length?`<details class="archived-chats" ${expanded?"open":""}><summary>Archived clients (${archived.length})</summary><div>${archived.map(renderContact).join("")}</div></details>`:"";
     contactsElement.innerHTML=(visible.filter(c=>!isArchived(c)).map(renderContact).join("")+group)||"<p>No matching contacts.</p>";
     contactsElement.querySelectorAll("[data-chat-contact]").forEach(button=>button.onclick=guard(async()=>{
       open=contacts.find(contact=>contact.id===button.dataset.chatContact);
       chatContact=open.id;form.hidden=true;restriction.hidden=true;form.reset();renderContacts();await loadThread();
     }));
   }
   $("chat-search").oninput=guard(async()=>{renderContacts();await loadThread();});
   form.elements.body.onkeydown=event=>{
     if(event.key==="Enter"&&!event.shiftKey&&!event.isComposing){
       event.preventDefault();
       if(form.elements.body.value.trim()&&!form.querySelector("button").disabled)form.requestSubmit();
     }
   };
   bindForm("direct-chat-form",async(form,values)=>{
     const body=values.get("body").trim();
     if(!open||open.readOnly||form.hidden||!body)return;
     await get(table("beta_direct_messages").insert({sender_id:me.id,recipient_id:open.id,body}));
     form.reset();
     await loadThread(true);
   });
   renderContacts();await loadThread();
   if(thread.isConnected&&data().currentSection==="chat")chatTimer=setInterval(guard(loadThread),6000);
 }

 $("portal-global-search").onclick=search;

 return {outreach:guard(outreach),overview:guard(overview),clientHub:guard(clientHub),knowledgePage:guard(knowledgePage),staff:guard(staff),
   staffWorkspace:guard(staffWorkspace),directChat:guard(directChat),stopDirectChat:()=>{chatRequest++;clearInterval(chatTimer);},descriptions:guard(descriptions),wireDescriptions:guard(wireDescriptions)};
}
