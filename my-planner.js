const pad=n=>String(n).padStart(2,"0");
const key=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join("-");
const local=s=>new Date(s+"T12:00:00");
const label=(s,options={weekday:"short",day:"numeric",month:"short",year:"numeric"})=>local(s).toLocaleDateString("en-AU",options);
export async function openPlanner(root,db,owner,esc){
 const today=key(new Date());
 let month=today.slice(0,7),filter="all",rows=[],busy=false;
 root.innerHTML=`<div class="section-head"><div><div class="eyebrow">Private to your login</div><h1>My Planner</h1></div><button class="primary" data-add>+ Add task</button></div>
 <div class="plan-grid"><div class="panel plan-calendar"><div class="plan-bar"><button class="mini" aria-label="Previous month" data-prev>‹</button><h3></h3><button class="mini" aria-label="Next month" data-next>›</button></div>
 <div class="plan-days"></div><div class="plan-bar"><span class="muted small">• Open tasks</span><button class="mini" data-today>Today</button></div></div>
 <div class="panel plan-agenda"><div class="plan-tabs"><button data-filter="all">To do</button><button data-filter="late">Overdue</button><button data-filter="done">Completed</button></div>
 <h3 data-heading></h3><div data-list>Loading…</div></div></div>
 <dialog aria-labelledby="plan-title"><form class="form-panel"><h2 id="plan-title"></h2>
 <label>Task<input name="task" required maxlength="180" placeholder="What needs doing?"></label>
 <div class="plan-fields"><label>Date (optional)<input type="date" name="day"></label><label>Time (optional)<input type="time" name="clock"></label></div>
 <label>Notes<textarea name="details" maxlength="3000" rows="3"></textarea></label>
 <p role="alert"></p><div class="plan-bar"><button type="button" class="mini danger" data-remove>Delete</button><button type="button" class="mini" data-cancel>Cancel</button><button class="primary">Save task</button></div></form></dialog>
 <p role="status"></p>`;
 const find=s=>root.querySelector(s),dialog=find("dialog"),form=find("form"),f=form.elements,status=find("[role=status]"),error=find("[role=alert]");
 const table=()=>db.from("personal_planner");
 let editing=null;
 const dateFilter=()=>filter.includes("-");
 function draw(){
   const d=local(month+"-01"),y=d.getFullYear(),m=d.getMonth(),n=new Date(y,m+1,0).getDate();
   find(".plan-calendar h3").textContent=label(key(d),{month:"long",year:"numeric"});
   let cells=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(x=>"<small>"+x+"</small>").join("")+"<span></span>".repeat((d.getDay()+6)%7);
   for(let i=1;i<=n;i++){
     const k=month+"-"+pad(i),count=rows.filter(r=>r.due_date===k&&!r.done).length;
     cells+=`<button data-date="${k}" aria-label="${label(k)}, ${count} open tasks" aria-pressed="${filter===k}" class="${k===today?"is-today":""}">${i}${count?"<i></i>":""}</button>`;
   }
   find(".plan-days").innerHTML=cells;
   root.querySelectorAll("[data-filter]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.filter===filter));
   const list=rows.filter(r=>dateFilter()?r.due_date===filter:filter==="done"?r.done:!r.done&&(filter==="all"||(r.due_date&&r.due_date<today)))
    .sort((a,b)=>Number(a.done)-Number(b.done)||((a.due_date||"z")+(a.due_time||"z")).localeCompare((b.due_date||"z")+(b.due_time||"z")));
   find("[data-heading]").textContent=(dateFilter()?label(filter):{all:"All open tasks",late:"Overdue",done:"Completed"}[filter])+" · "+list.length;
   find("[data-list]").innerHTML=list.map(r=>`<div class="plan-row">
     <input type="checkbox" aria-label="Complete ${esc(r.title)}" data-check="${r.id}" ${r.done?"checked":""}>
     <button data-edit="${r.id}"><strong>${esc(r.title)}</strong><small class="${!r.done&&r.due_date&&r.due_date<today?"late":""}">${r.due_date?label(r.due_date):"No date"}${r.due_time?" · "+r.due_time.slice(0,5):""}</small>${r.details?"<span>"+esc(r.details)+"</span>":""}</button></div>`).join("")||'<p class="muted">No tasks here.</p>';
 }
 function edit(r){
   editing=r||null;error.textContent="";
   find("#plan-title").textContent=r?"Edit task":"New task";
   find("[data-remove]").hidden=!r;
   f.task.value=r?.title||"";f.details.value=r?.details||"";
   f.day.value=r?r.due_date||"":dateFilter()?filter:"";
   f.clock.value=r?.due_time?.slice(0,5)||"";
   dialog.showModal();f.task.focus();
 }
 async function save(r,values){
   if(busy)return;
   busy=true;status.textContent=error.textContent="";
   root.querySelectorAll("button,input").forEach(el=>el.disabled=true);
   try{
     const operation=r?(values?table().update(values):table().delete()).eq("owner_id",owner).eq("id",r.id):table().insert(values);
     const {data,error:err}=await operation.select().single();
     if(err||!data||data.owner_id!==owner)throw Error();
     rows=rows.filter(x=>x.id!==data.id);
     if(values)rows.push(data);
     if(dialog.open){
       dialog.close();
       if(values&&(!r||r.due_date!==data.due_date)){
         filter=data.due_date||(data.done?"done":"all");if(data.due_date)month=filter.slice(0,7);
       }
     }
     status.textContent=values?"Task saved.":"Task deleted.";
   }catch{(dialog.open?error:status).textContent="Couldn’t save this change. Please try again."}
   finally{busy=false;root.querySelectorAll("button,input").forEach(el=>el.disabled=false);draw()}
 }
 dialog.oncancel=e=>{if(busy)e.preventDefault()};
 form.onsubmit=e=>{
   e.preventDefault();
   if(!f.task.value.trim()){error.textContent="Enter a task name.";return}
   if(f.clock.value&&!f.day.value){error.textContent="Choose a date for this time.";return}
   save(editing,{title:f.task.value.trim(),details:f.details.value.trim(),due_date:f.day.value||null,due_time:f.clock.value||null});
 };
 root.onclick=e=>{
   if(busy)return;
   const b=e.target.closest("button,input[type=checkbox]");if(!b)return;
   const a=b.dataset;
   if(a.add!==undefined)return edit();
   if(a.edit)return edit(rows.find(r=>r.id===a.edit));
   if(a.check)return save(rows.find(r=>r.id===a.check),{done:b.checked});
   if(a.cancel!==undefined)return dialog.close();
   if(a.remove!==undefined){if(confirm("Delete this task from your planner?"))save(editing,null);return}
   if(a.today!==undefined){filter=today;month=today.slice(0,7)}
   else if(a.prev!==undefined||a.next!==undefined){const d=local(month+"-01");d.setMonth(d.getMonth()+(a.prev!==undefined?-1:1));month=key(d).slice(0,7);if(dateFilter())filter=month+"-01"}
   else if(a.date||a.filter)filter=a.date||a.filter;
   else return;
   draw();
 };
 find("[data-add]").disabled=true;
 try{
   for(let offset=0;;offset+=500){
     const result=await table().select("*").eq("owner_id",owner).order("id").range(offset,offset+499);
     if(!dialog.isConnected)return;
     if(result.error)throw result.error;
     rows.push(...result.data);
     if(result.data.length<500)break;
   }
   find("[data-add]").disabled=false;draw();
 }catch{find("[data-list]").textContent="Couldn’t load your planner. Reopen My Planner to retry."}
}
