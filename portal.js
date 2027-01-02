import {donut,columns,hours as chartHours} from "./visual-charts.mjs";
import { weeklySummary, addDays, weekStart as summaryWeek } from "./admin-insights.mjs";
import { requireAdminMfa, setupMfaPanel } from "./admin-mfa.mjs";
import { fitDashboardList } from "./dashboard-scroll.js";
import { setupUpgrades } from "./portal-upgrades.js";
import { setupInvoiceGenerator } from "./invoice-generator.js?v=billing-email1";
import { createClient as createSupabaseClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { jsPDF } from "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm";
const cfg=window.HOA_CONFIG||{};const ready=cfg.SUPABASE_URL&&cfg.SUPABASE_PUBLISHABLE_KEY&&!cfg.SUPABASE_URL.includes("YOUR_PROJECT")&&!cfg.SUPABASE_PUBLISHABLE_KEY.includes("YOUR_SB_");
const supabase=ready?createSupabaseClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
let session=null,me=null,role=null,currentSection="overview",tasks=[],messages=[],files=[],invoices=[],clients=[],timeLogs=[],timeReports=[],channel=null,activeChatClient=null,portalIdentities=new Map(),vaultCredentials=[],activeVaultClient=null;
document.documentElement.dataset.portalJs="loaded";
const $=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
const fmtDate=d=>d?new Date(d+(/T/.test(d)?"":"T00:00:00")).toLocaleDateString("en-AU",{day:"2-digit",month:"short",year:"numeric"}):"—";const fmtMoney=n=>new Intl.NumberFormat("en-AU",{style:"currency",currency:"AUD"}).format(Number(n||0));const fmtClock=t=>{if(!t)return"";const [h,m]=String(t).slice(0,5).split(":").map(Number);const d=new Date(2000,0,1,h,m);return d.toLocaleTimeString("en-AU",{hour:"numeric",minute:"2-digit",hour12:true})};const minutesBetween=(start,end)=>{if(!start||!end)return 0;const [sh,sm]=start.split(":").map(Number),[eh,em]=end.split(":").map(Number);let n=(eh*60+em)-(sh*60+sm);if(n<0)n+=1440;return n};
const clientById=id=>clients.find(c=>c.client_id===id)||null;const clientLabel=id=>{const c=clientById(id);return c?`${c.full_name}${c.company_name?" · "+c.company_name:""}`:"Client"};
const activeClients=()=>clients.filter(c=>c.status!=="Archived"),archivedClients=()=>clients.filter(c=>c.status==="Archived");
let notifications=[];
function flash(msg,ok=false){$("global-msg").innerHTML=`<div class="notice" style="${ok?"border-color:#477a4a":""}">${esc(msg)}</div>`;setTimeout(()=>$("global-msg").innerHTML="",4500)}function showModal(html,preview=false){$("modal-body").innerHTML=html;$("modal").querySelector(".modal-card").scrollTop=0;$("modal").classList.toggle("preview-mode",preview);$("modal").classList.remove("hidden");const x=document.querySelector("#modal-body .preview-x");if(x)x.onclick=closeModal}function closeModal(){$("modal").classList.add("hidden");$("modal").classList.remove("preview-mode");if($("approved-password-value")||$("reauth-form")||$("credential-form")||$("revealed-password"))$("modal-body").replaceChildren();}$("modal-close").onclick=closeModal;
$("modal").addEventListener("click",event=>{if(event.target===$("modal"))closeModal();});
document.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&!$("modal").classList.contains("hidden"))closeModal();
});
function monday(d=new Date()){const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Australia/Brisbane"}).format(d);const x=new Date(today+"T12:00:00");x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x}function isoDate(d){const x=new Date(d),y=x.getFullYear(),m=String(x.getMonth()+1).padStart(2,"0"),day=String(x.getDate()).padStart(2,"0");return `${y}-${m}-${day}`}function weekEnd(start){const [y,m,d]=start.split("-").map(Number),x=new Date(y,m-1,d);x.setDate(x.getDate()+6);return isoDate(x)}function hoursFor(cid,start){const end=weekEnd(start);return timeLogs.filter(x=>x.client_id===cid&&x.work_date>=start&&x.work_date<=end).reduce((a,b)=>a+Number(b.minutes||0)/60,0)}
async function signIn(e){e.preventDefault();const msg=$("login-msg");if(!supabase){msg.textContent="Portal connection is not ready. Please refresh and try again.";return}msg.textContent="Signing in…";const email=$("login-email").value.trim(),password=$("login-password").value;try{const attempt=supabase.auth.signInWithPassword({email,password});const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error("LOGIN_TIMEOUT")),10000));const {error}=await Promise.race([attempt,timeout]);if(error){msg.textContent=error.message;return}await boot()}catch(err){if(err?.message==="LOGIN_TIMEOUT"){msg.textContent="Login is taking too long. Checking your session…";try{const {data,error}=await supabase.auth.getSession();if(!error&&data?.session){await boot();return}}catch{}msg.textContent="The portal couldn’t connect. Refresh the page and try signing in again."}else{msg.textContent=err?.message||"Unable to log in. Please try again.";console.error("Portal login error",err)}}}$("login-form").addEventListener("submit",signIn);
function setupPasswordRecovery(){
 const login=$("login-form"), forgot=$("forgot-btn"), card=login.parentElement;
 const title=card.querySelector("h1"), subtitle=card.querySelector("p");
 const original=[title.textContent,subtitle.textContent];
 forgot.hidden=false;
 forgot.style.cssText="display:block;margin:14px auto 0;color:#51392c;font-size:14px;padding:6px";
 login.insertAdjacentHTML("afterend",`
 <form id="hoa-recovery" hidden>
 <label>Email address<input id="hoa-email" type="email" autocomplete="email" required></label>
 <label>New password<input id="hoa-pass" type="password" autocomplete="new-password" minlength="8" required></label>
 <label>Confirm new password<input id="hoa-confirm" type="password" autocomplete="new-password" minlength="8" required></label>
 <button type="submit" class="primary wide">Send reset link</button>
 <div class="msg" role="status"></div>
 <button type="button" class="link-btn">Back to login</button>
 </form>`);
 const form=$("hoa-recovery"),email=$("hoa-email"),pass=$("hoa-pass"),confirm=$("hoa-confirm");
 const send=form.querySelector("button"),back=form.querySelector(".link-btn"),msg=form.querySelector(".msg");
 back.style.cssText=forgot.style.cssText;
 let recoveryUser=null;
 function show(user=null,message=""){
   recoveryUser=user;
   login.hidden=true;form.hidden=false;
   title.textContent=user?"New password":"Forgot password?";
   subtitle.textContent=user?"Choose a password with at least 8 characters.":"Enter your portal email and we’ll send you a reset link.";
   for(const field of [email,pass,confirm])field.disabled=field.parentElement.hidden=(field===email?!!user:!user);
   email.value=$("login-email").value.trim();
   send.textContent=user?"Save new password":"Send reset link";
   msg.textContent=message;
   (user?pass:email).focus();
 }
 forgot.onclick=()=>show();
 async function finish(message){
   if(recoveryUser){
     const {error}=await supabase.auth.signOut({scope:"local"});
     if(error)throw error;
   }
   if(!recoveryUser)$("login-email").value=email.value;
   recoveryUser=null;
   form.reset();form.hidden=true;login.hidden=false;
   [title.textContent,subtitle.textContent]=original;
   $("login-password").value="";
   $("login-msg").textContent=message;
   $("login-email").focus();
 }
 back.onclick=()=>finish("").catch(()=>msg.textContent="Couldn’t sign out. Please try again.");
 form.onsubmit=async event=>{
   event.preventDefault();
   if(send.disabled)return;
   send.disabled=back.disabled=true;
   try{
     if(!recoveryUser){
       msg.textContent="Sending…";
       const {error}=await supabase.auth.resetPasswordForEmail(email.value.trim(),{redirectTo:location.origin+location.pathname});
       msg.textContent=error?"Couldn’t send the link. Please wait a minute and try again.":"If this email is registered, check your inbox or junk folder for a reset link.";
     }else{
       if(pass.value!==confirm.value){msg.textContent="Passwords don’t match. Please try again.";return;}
       const {data}=await supabase.auth.getSession();
       if(data.session?.user?.id!==recoveryUser){show(null,"Your session changed. Request a new link.");return;}
       msg.textContent="Saving…";
       const {error}=await supabase.auth.updateUser({password:pass.value});
       if(error){msg.textContent=error.message;return;}
       await finish("Password updated. Log in with your new password.");
     }
   }catch{msg.textContent="Please check your connection and try again.";}
   finally{send.disabled=back.disabled=false;}
 };
 const hash=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search);
 const expired=hash.get("error_code")==="otp_expired"||query.get("error_code")==="otp_expired";
 if(!expired&&hash.get("type")!=="recovery")return false;
 login.hidden=true;
 title.textContent="Checking link…";subtitle.textContent="";
 (async()=>{
   let valid=null;
   try{
     const {data}=await supabase.auth.getSession();
     if(!expired&&data.session?.access_token&&data.session.access_token===hash.get("access_token"))valid=data.session.user.id;
   }catch{}
   history.replaceState(null,"",location.pathname);
   show(valid,valid?"":"This link is invalid or has expired. Request a new one below.");
 })();
 return true;
}
const handlingRecovery=setupPasswordRecovery();
$("logout").onclick=async()=>{await supabase?.auth.signOut();location.reload()};
$("mobile-menu").onclick=()=>document.querySelector(".sidebar").classList.toggle("open");$("sidebar-toggle").onclick=()=>$("app-view").classList.toggle("sidebar-collapsed");document.querySelectorAll("#nav button[data-section]").forEach(b=>b.onclick=()=>go(b.dataset.section,true));document.querySelectorAll("[data-section-jump]").forEach(b=>b.onclick=()=>go(b.dataset.sectionJump));document.querySelectorAll("#nav [data-workspace]").forEach(b=>b.onclick=()=>{if(role==="admin")location.href=b.dataset.workspace});
let sidebarSeen=null,sidebarSeenKey="",directUnreadRows=[],sidebarChatTimer;
const sidebarRecordSections=["tasks","staff-workspace","files","invoices","time"];
function sidebarRecords(section){
  switch(section){
    case "tasks":return tasks;
    case "staff-workspace":return tasks.filter(row=>row.assigned_to===me.id&&row.status!=="Completed");
    case "files":return files;
    case "invoices":return role==="staff"?[]:invoices.filter(row=>role==="admin"||String(row.status).toLowerCase()!=="draft");
    case "time":return [...timeLogs,...timeReports];
    default:return [];
  }
}
function saveSidebarSeen(){
  try{localStorage.setItem(sidebarSeenKey,JSON.stringify(sidebarSeen));}catch{}
}
function initSidebarBadges(){
  sidebarSeenKey=`hoa-sidebar-seen:${cfg.SUPABASE_URL}:${me.id}`;
  try{sidebarSeen=JSON.parse(localStorage.getItem(sidebarSeenKey));}catch{}
  const firstTeamBadgeVisit=role!=="admin"&&!sidebarSeen?.teamBadgesEnabled;
  if(!sidebarSeen?.sections||firstTeamBadgeVisit){
    const since=new Date(Date.now()-(firstTeamBadgeVisit?48*60*60*1000:0)).toISOString();
    const previous=sidebarSeen;
    sidebarSeen={since,sections:{},threads:previous?.threads||{},teamBadgesEnabled:role!=="admin"};
    for(const section of sidebarRecordSections){
      sidebarSeen.sections[section]=sidebarRecords(section)
        .filter(row=>!firstTeamBadgeVisit||!(Date.parse(row.created_at)>Date.parse(since)))
        .map(row=>row.id);
    }
    saveSidebarSeen();
  }
  renderSidebarBadges();
  refreshSidebarChat();
  clearInterval(sidebarChatTimer);
  sidebarChatTimer=setInterval(()=>{if(!document.hidden)refreshSidebarUpdates();},15000);
}
async function refreshSidebarUpdates(){
  const refresh=[refreshSidebarChat()];
  // The normal portal reads also enforce client and staff access permissions.
  if(role!=="admin"){
    if(currentSection!=="tasks")refresh.push(loadTasks());
    if(currentSection!=="files")refresh.push(loadFiles());
    if(currentSection!=="time")refresh.push(loadTime());
    if(role==="client"){
      if(currentSection!=="invoices")refresh.push(loadInvoices());
      refresh.push(loadMessages());
    }
  }
  await Promise.allSettled(refresh);
}
function setSidebarBadge(section,count){
  const button=document.querySelector(`#nav button[data-section="${section}"]`);
  if(!button)return;
  let badge=button.querySelector(".sidebar-new-count");
  if(!badge){
    badge=document.createElement("span");
    badge.className="sidebar-new-count";
    badge.setAttribute("aria-hidden","true");
    button.append(badge);
  }
  const label=button.querySelector(".nav-label")?.textContent.trim()||"Chat";
  badge.hidden=!count;
  badge.textContent=count>99?"99+":String(count);
  button.setAttribute("aria-label",count?`${label}, ${count} new`:label);
}
function renderSidebarBadges(viewedSection){
  if(!sidebarSeen)return;
  for(const section of sidebarRecordSections){
    const ids=sidebarRecords(section).map(row=>row.id);
    if(section===viewedSection){
      sidebarSeen.sections[section]=ids;
      saveSidebarSeen();
    }
    const seen=new Set(sidebarSeen.sections[section]);
    setSidebarBadge(section,ids.filter(id=>!seen.has(id)).length);
  }
  const unread=(rows,key)=>rows.filter(row=>row.sender_id!==me.id&&
    Date.parse(row.created_at)>Date.parse(sidebarSeen.threads[key(row)]||sidebarSeen.since)).length;
  setSidebarBadge("chat",unread(directUnreadRows,row=>`direct:${row.sender_id}`)+
    unread(messages,row=>`legacy:${row.client_id}`));
}
async function refreshSidebarChat(){
  if(!sidebarSeen)return;
  const {data,error}=await supabase.from("beta_direct_messages").select("sender_id,created_at")
    .eq("recipient_id",me.id).gt("created_at",sidebarSeen.since).order("created_at",{ascending:false});
  if(error)return;
  directUnreadRows=data||[];
  renderSidebarBadges();
}
function markSidebarThread(contact,legacyClient,direct,legacy){
  if(!sidebarSeen)return;
  for(const [key,rows] of [[`direct:${contact}`,direct],[`legacy:${legacyClient}`,legacy]]){
    const seen=sidebarSeen.threads[key]||sidebarSeen.since;
    const latest=rows.reduce((latest,row)=>Date.parse(row.created_at)>Date.parse(latest)?row.created_at:latest,seen);
    if(latest!==seen)sidebarSeen.threads[key]=latest;
  }
  saveSidebarSeen();
  renderSidebarBadges();
}
function go(sec,openFromSidebar=false){if(sec==="planner")sec=role==="staff"?"staff-workspace":"overview";if(role==="staff"&&!["staff-workspace","files","time","chat","passwords","knowledge","outreach","account"].includes(sec))sec="staff-workspace";if(role==="client"&&["knowledge"].includes(sec))sec="overview";if(role!=="admin"&&sec==="outreach"&&role!=="staff"&&!(cfg.BETA&&role==="client"))sec="overview";if(role!=="admin"&&["staff","clients","notes","notifications"].includes(sec))sec="overview";if(currentSection!==sec){if(currentSection==="chat")upgrades.stopDirectChat();window.scrollTo(0,0);document.querySelector(".main").scrollTop=0;}currentSection=sec;document.querySelectorAll(".section").forEach(x=>x.classList.add("hidden"));const section=$("section-"+sec);if(section)section.classList.remove("hidden");document.querySelectorAll("#nav button").forEach(x=>x.classList.toggle("active",x.dataset.section===sec));const title=$("page-title");if(title)title.textContent=sec==="time"?"Time Tracking":sec==="outreach"?"Follow-up calls":sec[0].toUpperCase()+sec.slice(1);document.querySelector(".sidebar").classList.remove("open");({overview:renderOverview,tasks:renderTasks,chat:()=>{upgrades.directChat(activeChatClient);activeChatClient=null;},knowledge:()=>upgrades.knowledgePage(),notifications:loadNotifications,files:()=>role==="staff"?refreshStaffSection("files",loadFiles,renderFiles):renderFiles(),passwords:()=>role==="staff"?refreshStaffSection("passwords",async()=>{},renderPasswords):renderPasswords(),invoices:renderInvoices,"email-key":()=>{},time:()=>role==="staff"?refreshStaffSection("time",loadTime,renderTime):renderTime(),clients:renderClients,notes:renderPrivateNotes,account:renderProfile,outreach:()=>upgrades.outreach(),staff:()=>upgrades.staff(),"staff-workspace":()=>upgrades.staffWorkspace(openFromSidebar)}[sec]||(()=>{}))();if(role!=="staff"||!["staff-workspace","files","time"].includes(sec))renderSidebarBadges(sec);}
async function boot(){if(!supabase){$("login-msg").textContent="Supabase is not connected in config.js.";return}try{const {data}=await supabase.auth.getSession();session=data.session;if(!session){$("login-view").classList.remove("hidden");$("app-view").classList.add("hidden");return}const {data:p,error}=await supabase.from("profiles").select("*").eq("id",session.user.id).single();if(error||!p){await supabase.auth.signOut();$("login-msg").textContent="No portal profile is available for this account.";return}if((p.role==="staff"||cfg.BETA)?p.status!=="Active":p.status==="Archived"){await supabase.auth.signOut();$("login-msg").textContent="This client account has been archived. Please contact Haus Of Assistants.";return}me=p;role=p.role;document.body.dataset.portalRole=role;if(cfg.BETA&&role==="admin"&&!(await requireAdminMfa(supabase,p,boot)))return;$("login-view").classList.add("hidden");$("app-view").classList.remove("hidden");$("side-name").textContent=p.full_name||session.user.email;await renderAvatar(p);$("side-role").textContent=role==="admin"?"Administrator":role==="staff"?"Staff":"Client";$("portal-role-title").textContent=role==="admin"?"Admin Portal":role==="staff"?"Staff Portal":"Client Portal";$("top-company").textContent=p.company_name||"Haus Of Assistants";$("welcome-title").textContent=`Hi, ${p.full_name?.split(" ")[0]||"there"}.`;$("welcome-copy").textContent=role==="admin"?"Manage every client workspace, conversation, document, invoice and weekly time log from one place.":"Your tasks, messages, files, invoices and weekly support hours, all in one place.";const heroImg=$("portal-hero-image");if(heroImg){heroImg.src=role==="admin"?"brigette-about.jpg":"workspace-2.png";heroImg.alt=role==="admin"?"Brigette, founder of Haus Of Assistants":"Haus Of Assistants workspace";}$("clients-nav").style.display=role==="admin"?"flex":"none";document.querySelectorAll(".admin-only").forEach(x=>x.style.display=role==="admin"?(x.closest("#nav")?"flex":"inline-block"):"none");if(cfg.BETA&&role==="client")$("outreach-nav").style.display="flex";document.querySelector('[data-section="knowledge"]').hidden=role==="client";if(role==="staff"){document.querySelectorAll("#nav button[data-section]").forEach(button=>{button.style.display=["staff-workspace","files","time","chat","passwords","knowledge","outreach","account"].includes(button.dataset.section)?"flex":"none";});document.body.dataset.portalRole="staff";
$("page-subtitle").textContent="Your assigned clients, files and time logs.";
$("new-time-btn").style.display="inline-flex";
document.querySelector(".time-filters").style.display="flex";
await loadClients();
await Promise.all([loadTasks(),loadTime(),loadFiles()]);
await loadPortalIdentities();
initSidebarBadges();subscribeRealtime();go("staff-workspace");return;}if(role==="admin")setupNotificationUI();await loadAll();if(role==="admin")await loadNotifications();initSidebarBadges();subscribeRealtime();go(role==="admin"&&new URLSearchParams(location.search).get("view")==="account"?"account":"overview")}catch(err){console.error(err);$("login-msg").textContent=err?.message||"The portal could not finish loading."}}
async function loadAll(){if(role==="admin")await loadClients();await Promise.all([loadTasks(),loadMessages(),loadFiles(),loadInvoices(),loadTime()]);await loadPortalIdentities();renderOverview();renderProfile()}
async function loadPortalIdentities(){const ids=[me?.id,...clients.map(c=>c.id),...messages.map(x=>x.sender_id),...files.map(x=>x.uploaded_by),...timeLogs.map(x=>x.created_by),...tasks.map(x=>x.created_by),...invoices.map(x=>x.created_by)].filter(Boolean),unique=[...new Set(ids)];if(!unique.length)return;const {data,error}=await supabase.rpc("get_portal_identities",{user_ids:unique});if(error){console.error(error);return}portalIdentities=new Map();for(const p of data||[]){let avatar="default-avatar.svg";if(p.avatar_path){const s=await supabase.storage.from("avatars").createSignedUrl(p.avatar_path,3600);avatar=s.data?.signedUrl||avatar}portalIdentities.set(p.id,{...p,avatar})}if(me&&!portalIdentities.has(me.id))portalIdentities.set(me.id,{...me,avatar:"default-avatar.svg"})}
function identityFor(uid){return portalIdentities.get(uid)||{full_name:"Haus Of Assistants",role:"admin",avatar:"default-avatar.svg"}}
function identityBadge(uid,label){const p=identityFor(uid);return `<span class="identity-badge"><img src="${p.avatar}" alt=""><span>${esc(label||p.full_name||"User")}</span></span>`}
async function loadClients(){if(role==="staff"){const {data,error}=await supabase.rpc("staff_client_labels");clients=data||[];if(error)flash(error.message);return;}const r=await supabase.from("profiles").select("*").eq("role","client").order("created_at",{ascending:false});clients=r.data||[]}
async function loadTasks(){let q=supabase.from("tasks").select("*").order("created_at",{ascending:false});if(role==="client")q=q.eq("client_id",me.client_id);const r=await q;tasks=r.data||[];if(r.error)flash(r.error.message);else renderSidebarBadges(currentSection==="tasks"?"tasks":undefined)}async function loadMessages(){let q=supabase.from("messages").select("*").order("created_at",{ascending:true});if(role!=="admin")q=q.eq("client_id",me.client_id);const r=await q;messages=r.data||[];if(!r.error)renderSidebarBadges()}async function loadFiles(){let q=supabase.from("files").select("*").order("created_at",{ascending:false});if(role==="client")q=q.eq("client_id",me.client_id);const r=await q;files=r.data||[];if(r.error)flash(r.error.message);else renderSidebarBadges(currentSection)}async function loadInvoices(){let q=supabase.from("invoices").select("*").order("issue_date",{ascending:false});if(role!=="admin")q=q.eq("client_id",me.client_id);const r=await q;invoices=r.data||[];if(!r.error)renderSidebarBadges(currentSection)}async function loadTime(){let q=supabase.from("time_logs").select("*").order("work_date",{ascending:false});let qr=supabase.from("time_week_reports").select("*").order("week_start",{ascending:false});if(role==="client"){q=q.eq("client_id",me.client_id);qr=qr.eq("client_id",me.client_id)}const [a,b]=await Promise.all([q,qr]);timeLogs=(a.data||[]).sort((x,y)=>String(y.work_date||"").localeCompare(String(x.work_date||""))||String(y.start_time||"").localeCompare(String(x.start_time||""))||String(y.created_at||"").localeCompare(String(x.created_at||"")));timeReports=b.data||[];if(!a.error)renderSidebarBadges(currentSection)}
function renderOverview(){queueMicrotask(()=>{
  for(const [id,label] of [["recent-tasks","Upcoming tasks"],["dashboard-invoices","Invoices"],["secondary-content","My clients"]]){
    if(id!=="secondary-content"||role==="admin")fitDashboardList($(id),label);
  }
  upgrades.overview();
});const activeIds=new Set(activeClients().map(c=>c.client_id));const vt=role==="admin"?tasks.filter(t=>activeIds.has(t.client_id)):tasks,vm=role==="admin"?messages.filter(m=>activeIds.has(m.client_id)):messages,vi=role==="admin"?invoices.filter(i=>activeIds.has(i.client_id)):invoices,vtime=role==="admin"?timeLogs.filter(x=>activeIds.has(x.client_id)):timeLogs;const completed=vt.filter(t=>t.status==="Completed").length,open=vt.length-completed,ws=isoDate(monday()),we=weekEnd(ws),weekLogs=vtime.filter(x=>x.work_date>=ws&&x.work_date<=we),weekUsed=weekLogs.reduce((a,b)=>a+Number(b.minutes||0)/60,0),allocated=role==="admin"?activeClients().reduce((a,c)=>a+Number(c.hours_per_week||0),0):Number(me.hours_per_week||0),remaining=Math.max(0,allocated-weekUsed),hour=new Date().getHours(),greeting=hour<12?"Good morning":hour<17?"Good afternoon":"Good evening";$("welcome-title").innerHTML=`${greeting}, <em>${esc((me.full_name||"").split(" ")[0]||"there")}</em> 👋`;$("welcome-copy").textContent=role==="admin"?"Here’s what’s happening with your clients today.":"Here’s what’s happening in your Haus Of Assistants workspace.";$("page-subtitle").textContent=role==="admin"?"Manage your clients, tasks, files, invoices and more.":"Your tasks, messages, files, invoices and support hours in one place.";const statData=role==="admin"?[["♙",activeClients().length,"Active clients"],["☷",open,"Open tasks"],["▣",vm.filter(m=>m.sender_id!==session.user.id&&!m.read_at).length,"Unread messages"],["▤",vi.filter(i=>!["Paid","Draft"].includes(i.status)).length,"Outstanding invoices"],["◷",weekUsed.toFixed(1)+"h","Hours this week"]]:[["☷",open,"Open tasks"],["✓",completed,"Completed"],["▣",vm.filter(m=>m.sender_id!==session.user.id&&!m.read_at).length,"Unread messages"],["▤",vi.filter(i=>!["Paid","Draft"].includes(i.status)).length,"Outstanding invoices"],["◷",remaining.toFixed(1)+"h","Hours remaining"]];$("stats").innerHTML=statData.map(x=>`<div class="stat"><i>${x[0]}</i><div><b>${x[1]}</b><span>${x[2]}</span></div></div>`).join("");if(role==="admin"){const chartInvoices=vi.filter(i=>i.status!=="Draft"),paid=i=>i.status==="Paid"?Math.max(0,Number(i.amount)||0):Math.max(0,Math.min(Number(i.amount)||0,Number(i.amount_paid)||0)),collected=chartInvoices.reduce((s,i)=>s+paid(i),0),outstanding=chartInvoices.reduce((s,i)=>s+Math.max(0,(Number(i.amount)||0)-paid(i)),0);$("dashboard-invoice-visual").hidden=false;$("dashboard-invoice-visual").innerHTML=donut([{label:"Recorded paid",value:collected},{label:"Outstanding",value:outstanding}],{caption:"Invoiced"});const days=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map((label,i)=>({label,value:weekLogs.filter(x=>x.work_date===addDays(ws,i)).reduce((s,x)=>s+Math.max(0,Number(x.minutes)||0)/60,0)}));$("dashboard-week-visual").hidden=false;$("dashboard-week-visual").innerHTML=columns(days,[{key:"value",label:"Logged hours"}],{format:chartHours,legend:false});}else{$("dashboard-invoice-visual").hidden=true;$("dashboard-week-visual").hidden=true;}const upcoming=vt.filter(t=>t.status!=="Completed").sort((x,y)=>(x.due_date||"9999").localeCompare(y.due_date||"9999"));$("recent-tasks").innerHTML=upcoming.map(t=>`<div class="dash-task"><span class="task-check"></span><div><strong>${esc(t.title)}</strong><small>${role==="admin"?esc(clientLabel(t.client_id)):esc(t.description||"")}</small></div><span class="due-pill">${t.due_date?fmtDate(t.due_date):"No date"}</span></div>`).join("")||"<div class='muted'>No upcoming tasks.</div>";const dashInvoices=vi.filter(i=>["Outstanding","Unpaid","Overdue"].includes(i.status)).sort((a,b)=>new Date(b.issue_date||b.created_at)-new Date(a.issue_date||a.created_at));$("dashboard-invoices").innerHTML=dashInvoices.map(i=>`<div class="activity-row"><i>▤</i><div><strong>${esc(i.invoice_number||"Invoice")}</strong><small>${role==="admin"?esc(clientLabel(i.client_id))+" · ":""}${fmtMoney(i.amount)}</small></div><span class="badge ${String(i.status).toLowerCase()}">${esc(i.status)}</span></div>`).join("")||"<div class='muted'>No invoices yet.</div>";$("dashboard-time").innerHTML=`<div class="time-ring" style="--p:${allocated?Math.min(100,weekUsed/allocated*100):0}"><div><b>${weekUsed.toFixed(1)}h</b><span>logged</span></div></div><div class="time-numbers"><b>${remaining.toFixed(1)}h</b><span>remaining</span><b>${allocated.toFixed(1)}h</b><span>Total hours ${role==="admin"?"(all clients)":""}</span><button class="dashboard-button" data-section-jump="time">View time tracking</button></div>`;if(role==="admin"){$("secondary-title").textContent="My clients";$("secondary-content").innerHTML=activeClients().map(c=>`<div class="client-dash"><span class="client-dot">${esc((c.company_name||c.full_name||"H").slice(0,2).toUpperCase())}</span><div><strong>${esc(c.company_name||c.full_name)}</strong><small>${esc(c.full_name)}</small></div><span class="active-pill">● Active</span></div>`).join("")||"<div class='muted'>No active clients.</div>";$("secondary-link").onclick=()=>go("clients")}else{$("secondary-title").textContent="Your support";$("secondary-content").innerHTML=`<div class="support-card"><span>Current package</span><strong>${esc(me.package_name||"Haus Of Assistants")}</strong><span>${Number(me.hours_per_week||0)} hours per week</span></div><div class="support-card"><span>Support contact</span><strong>Haus Of Assistants</strong><span>Message us anytime through Chat.</span></div>`;$("secondary-link").textContent="Open chat";$("secondary-link").onclick=()=>go("chat")}document.querySelectorAll("[data-section-jump]").forEach(b=>b.onclick=()=>go(b.dataset.sectionJump))}
function recurringDue(t){const recurring=!!(t.recurrence_template||t.recurrence_group||(t.recurring_days||[]).length);if(!recurring)return t.due_date?fmtDate(t.due_date):"—";const days=esc((t.recurring_days||[]).join(", ")||"Recurring schedule"),end=t.recurring_indefinite?"No end date":t.recurring_end_date?`Until ${fmtDate(t.recurring_end_date)}`:"";return `<div class="due-recurring"><span class="recurring-pill">↻ Recurring</span><span>${days}</span>${end?`<small>${end}</small>`:""}</div>`}
function taskTable(rows,readOnly=false){return `<div class="table-wrap"><table class="table"><thead><tr><th>Task</th><th>Priority</th><th>Status</th><th>Due</th><th>Hours</th><th></th></tr></thead><tbody>${rows.map(t=>`<tr><td><strong>${esc(t.title)}</strong><div class="muted small task-description-snippet">${esc(t.description||"")}</div><div class="item-owner">Created by ${identityBadge(t.created_by)}</div></td><td><span class="badge ${String(t.priority).toLowerCase()}">${esc(t.priority)}</span></td><td><span class="badge status-${String(t.status).toLowerCase().replaceAll(" ","-")}">${esc(t.status)}</span></td><td>${recurringDue(t)}</td><td>${Number(t.actual_hours||0).toFixed(2)}</td><td>${readOnly?`<button class="mini" data-view-task="${t.id}">View Task</button>`:`<div class="table-actions"><button class="mini" data-view-task="${t.id}">View Task</button><button class="mini" data-edit-task="${t.id}">${role==="admin"?"Manage":"Edit text"}</button><button class="mini danger" data-delete-task="${t.id}">Delete</button></div>`}</td></tr>`).join("")||"<tr><td colspan='6' class='muted'>No tasks here.</td></tr>"}</tbody></table></div>`}
function uniqueVisibleTasks(rows){const seen=new Set();return rows.filter(t=>{const recurring=!!(t.recurrence_template||t.recurrence_group||(t.recurring_days||[]).length);if(!recurring)return true;const key=String(t.client_id)+"|"+String(t.title||"").trim().toLowerCase()+"|"+String(t.description||"").trim().toLowerCase();if(seen.has(key))return false;seen.add(key);return true})}
function renderTasks(){const search=($("task-search").value||"").toLowerCase(),st=$("task-status-filter").value,pr=$("task-priority-filter").value;const rows=tasks.filter(t=>(!search||(t.title+" "+t.description).toLowerCase().includes(search))&&(!st||t.status===st)&&(!pr||t.priority===pr));let html="";if(role==="admin"){const active=activeClients();html=active.map(c=>{const open=uniqueVisibleTasks(rows.filter(t=>t.client_id===c.client_id&&t.status!=="Completed").sort((a,b)=>Number(!!b.recurrence_template)-Number(!!a.recurrence_template))),done=rows.filter(t=>t.client_id===c.client_id&&t.status==="Completed");return `<div class="client-section"><div class="client-heading"><div><h3>${esc(c.full_name)}</h3><div class="client-meta">${esc(c.company_name||"No business name")} · ${esc(c.package_name)} · ${c.hours_per_week} hrs/week</div></div></div><h4>Active tasks</h4>${taskTable(open)}<details class="archive-panel"><summary>Completed archive (${done.length})</summary>${taskTable(done)}</details></div>`}).join("")||"<div class='empty'>No active clients.</div>";const archived=archivedClients();if(archived.length)html+=`<details class="client-section archive-panel"><summary>Archived Clients (${archived.length})</summary>${archived.map(c=>{const ar=rows.filter(t=>t.client_id===c.client_id);return `<div style="margin-top:18px"><div class="client-heading"><div><h3>${esc(c.full_name)}</h3><div class="client-meta">${esc(c.company_name||"No business name")}</div></div></div>${taskTable(ar,true)}</div>`}).join("")}</details>`}else{const open=uniqueVisibleTasks(rows.filter(t=>t.status!=="Completed").sort((a,b)=>Number(!!b.recurrence_template)-Number(!!a.recurrence_template))),done=rows.filter(t=>t.status==="Completed");html=`<div class="panel"><h3>Current tasks</h3>${taskTable(open)}</div><details class="panel archive-panel"><summary>Completed task archive (${done.length})</summary>${taskTable(done)}</details>`}$("tasks-content").innerHTML=html;document.querySelectorAll("[data-view-task]").forEach(b=>b.onclick=()=>viewTask(b.dataset.viewTask));document.querySelectorAll("[data-edit-task]").forEach(b=>b.onclick=()=>openTask(b.dataset.editTask));document.querySelectorAll("[data-delete-task]").forEach(b=>b.onclick=()=>deleteTask(b.dataset.deleteTask))}
function viewTask(id){const t=tasks.find(x=>x.id===id);if(!t)return;showModal(`<div class="task-preview"><div class="preview-head"><div><div class="eyebrow">Task details</div><h2>${esc(t.title)}</h2></div></div><div class="task-preview-grid"><div><span>Priority</span><strong><span class="badge ${String(t.priority).toLowerCase()}">${esc(t.priority)}</span></strong></div><div><span>Status</span><strong><span class="badge status-${String(t.status).toLowerCase().replaceAll(" ","-")}">${esc(t.status)}</span></strong></div><div><span>Due</span><strong>${recurringDue(t)}</strong></div><div><span>Hours</span><strong>${Number(t.actual_hours||0).toFixed(2)}</strong></div></div><div class="task-preview-description"><span>Description</span><p>${esc(t.description||"No description provided.")}</p></div><div class="item-owner">Created by ${identityBadge(t.created_by)}</div></div>`)}
async function deleteTask(id){const t=tasks.find(x=>x.id===id);if(!t)return;const recurring=!!(t.recurrence_template||t.recurrence_group||(t.recurring_days||[]).length),msg=recurring&&t.recurrence_template?`Delete "${t.title}"? This is the recurring template, so deleting it will stop future tasks in this series. Existing generated tasks will remain.`:`Delete "${t.title}"? This cannot be undone.`;if(!confirm(msg))return;const r=await supabase.from("tasks").delete().eq("id",id);if(r.error)return flash(r.error.message);await loadTasks();renderTasks();renderOverview();flash("Task deleted.",true)}
$("task-search").oninput=renderTasks;$("task-status-filter").onchange=renderTasks;$("task-priority-filter").onchange=renderTasks;
function openTask(id){const t=tasks.find(x=>x.id===id)||{id:"",title:"",description:"",priority:"Normal",status:"Not Started",due_date:"",actual_hours:0,client_id:role==="admin"?(clients.find(c=>c.status!=="Archived")?.client_id||""):me.client_id,recurring_days:[],recurring_end_date:null,recurring_indefinite:false,recurrence_group:null,recurrence_template:false};const priorityField=`<label>Priority<select id="m-priority">${["Urgent","High","Normal","Low"].map(x=>`<option ${x===t.priority?"selected":""}>${x}</option>`).join("")}</select></label>`,dueField=`<label>First / due date<input id="m-due" type="date" value="${t.due_date||""}"></label>`;const adminFields=role==="admin"?`<label>Client<select id="m-client">${clients.filter(c=>c.status!=="Archived").map(c=>`<option value="${c.client_id}" ${c.client_id===t.client_id?"selected":""}>${esc(clientLabel(c.client_id))}</option>`).join("")}</select></label>${priorityField}<label>Status<select id="m-status">${["Not Started","In Progress","Completed"].map(x=>`<option ${x===t.status?"selected":""}>${x}</option>`).join("")}</select>${dueField}<label>Actual hours<input id="m-hours" type="number" step=".25" min="0" value="${t.actual_hours||0}"></label>`:"";const clientCreateFields=role!=="admin"&&!id?`${priorityField}${dueField}`:"";const canManageRecurring=role==="admin"||!id;const isRecurring=!!(t.recurrence_template||t.recurrence_group||(t.recurring_days||[]).length);const recurringField=canManageRecurring?`<fieldset class="recurring-box"><legend>Recurring task</legend><label class="check-row"><input id="m-recurring" type="checkbox" ${isRecurring?"checked":""}> Repeat this task</label><div id="recurring-options" class="${isRecurring?"":"hidden"}"><div class="weekday-picker">${["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(x=>`<label><input type="checkbox" name="m-repeat-day" value="${x}" ${(t.recurring_days||[]).includes(x)?"checked":""}> ${x}</label>`).join("")}</div><label class="check-row"><input id="m-indefinite" type="checkbox" ${t.recurring_indefinite?"checked":""}> Continue indefinitely</label><label id="m-end-wrap" class="${t.recurring_indefinite?"hidden":""}">End date<input id="m-repeat-end" type="date" value="${t.recurring_end_date||""}"></label><div class="muted small">Future tasks are created automatically on the selected days. Turning this off stops new occurrences.</div></div></fieldset>`:"";const clientNotice=role!=="admin"&&id?"<div class='notice'>You can update the task title and description. Haus Of Assistants manages priority, status, due date, hours and recurrence after submission.</div>":"";showModal(`<h2>${id?"Edit":"New"} Task</h2><form id="task-form">${adminFields}<label>Title<input id="m-title" required value="${esc(t.title)}"></label><label>Description<textarea id="m-desc">${esc(t.description||"")}</textarea></label>${clientCreateFields}${recurringField}${clientNotice}<button class="primary">Save Task</button></form>`);if($("m-recurring")){$("m-recurring").onchange=()=>{$("recurring-options").classList.toggle("hidden",!$("m-recurring").checked)};$("m-indefinite").onchange=()=>{$("m-end-wrap").classList.toggle("hidden",$("m-indefinite").checked)}}$("task-form").onsubmit=async e=>{e.preventDefault();let payload={title:$("m-title").value.trim(),description:$("m-desc").value};if(role==="admin")Object.assign(payload,{client_id:$("m-client").value,priority:$("m-priority").value,status:$("m-status").value,due_date:$("m-due").value||null,actual_hours:Number($("m-hours").value||0)});else if(!id)Object.assign(payload,{client_id:me.client_id,priority:$("m-priority").value,due_date:$("m-due").value||null});if(canManageRecurring&&$("m-recurring")){if($("m-recurring").checked){const days=[...document.querySelectorAll('input[name="m-repeat-day"]:checked')].map(x=>x.value),indef=$("m-indefinite").checked,end=$("m-repeat-end").value||null;if(!days.length)return flash("Select at least one day for the recurring task.");if(!indef&&!end)return flash("Choose an end date or select continue indefinitely.");Object.assign(payload,{recurring_days:days,recurring_end_date:indef?null:end,recurring_indefinite:indef,recurrence_group:t.recurrence_group||crypto.randomUUID(),recurrence_template:true})}else Object.assign(payload,{recurring_days:[],recurring_end_date:null,recurring_indefinite:false,recurrence_group:null,recurrence_template:false})}const r=id?await supabase.from("tasks").update(payload).eq("id",id):await supabase.from("tasks").insert(payload).select("id").single();if(r.error)return flash(r.error.message);if(!id&&role!=="admin"&&r.data?.id)notifyAdmin("task",r.data.id);$("modal").classList.add("hidden");await loadTasks();renderTasks();renderOverview()}}$("new-task-btn").onclick=()=>openTask("");
async function refreshStaffSection(section,load,render){
  await loadClients();
  await load();
  await loadPortalIdentities();
  if(currentSection===section)render();
}
function renderFiles(){const search=($("file-search").value||"").toLowerCase();const make=(c,archived=false)=>{const rows=files.filter(f=>f.client_id===c.client_id&&(!search||f.name.toLowerCase().includes(search)));return `<div class="client-section"><div class="client-heading"><div><h3>${esc(c.full_name)}</h3><div class="client-meta">${esc(c.company_name||"No business name")}${archived?" · Archived":""}</div></div>${!archived?`<label class="drop"><input class="client-file-input" data-file-client="${c.client_id}" type="file" multiple><strong>+ Upload files</strong></label>`:""}</div><div class="file-grid" style="display:flex;flex-direction:column;gap:8px">${rows.map(f=>`<div class="file-card compact-file-row"><div class="compact-file-details"><strong class="compact-file-name" tabindex="0" title="${esc(f.name)}">${esc(f.name)}</strong><div class="compact-file-meta"><small>${fmtDate(f.created_at)}</small><div class="item-owner">Uploaded by ${identityBadge(f.uploaded_by)}</div></div></div><div class="table-actions compact-file-actions"><button class="mini" data-preview-file="${f.id}">Preview</button><button class="mini" data-download="${f.id}">Download</button>${!archived&&(role==="admin"||role==="client"&&f.uploaded_by===session.user.id)?`<button class="mini" data-rename-file="${f.id}">Rename</button>`:""}${!archived&&(role==="admin"||role==="client"&&f.uploaded_by===session.user.id)?`<button class="mini danger" data-delete-file="${f.id}">Delete</button>`:""}</div></div>`).join("")||"<div class='muted'>No files yet.</div>"}</div></div>`};if(role!=="client"){const active=activeClients(),archived=archivedClients();$("files-content").innerHTML=(active.map(c=>make(c,false)).join("")||"<div class='empty'>No clients available.</div>")+(archived.length?`<details class="client-section archive-panel"><summary>Archived Clients (${archived.length})</summary>${archived.map(c=>make(c,true)).join("")}</details>`:"")}else $("files-content").innerHTML=make(me,false);wireFiles()}
function wireFiles(){document.querySelectorAll(".client-file-input").forEach(inp=>inp.onchange=e=>uploadFiles(e,inp.dataset.fileClient));document.querySelectorAll("[data-preview-file]").forEach(b=>b.onclick=()=>previewStoredFile(b.dataset.previewFile));document.querySelectorAll("[data-download]").forEach(b=>b.onclick=()=>downloadStoredFile(b.dataset.download));document.querySelectorAll("[data-rename-file]").forEach(b=>b.onclick=()=>renameStoredFile(b.dataset.renameFile));document.querySelectorAll("[data-delete-file]").forEach(b=>b.onclick=()=>deleteFile(b.dataset.deleteFile))}async function uploadFiles(e,cid){for(const file of e.target.files){const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_"),path=`${cid}/files/${crypto.randomUUID()}-${safe}`;const up=await supabase.storage.from("client-files").upload(path,file);if(up.error){flash(up.error.message);continue}const ins=await supabase.from("files").insert({client_id:cid,name:file.name,path,content_type:file.type,size_bytes:file.size,uploaded_by:session.user.id});if(ins.error){await supabase.storage.from("client-files").remove([path]);flash(ins.error.message)}else flash("File uploaded.",true)}e.target.value="";await loadFiles();if(currentSection==="files")renderFiles()}async function previewStoredFile(id){const f=files.find(x=>x.id===id);if(!f)return;const r=await supabase.storage.from("client-files").createSignedUrl(f.path,300);if(r.error)return flash(r.error.message);const url=r.data.signedUrl,type=(f.content_type||"").toLowerCase(),name=esc(f.name);let body="";if(type.startsWith("image/"))body=`<div class="portal-preview-image-scroll"><img class="portal-preview-image" src="${url}" alt="${name}"></div>`;else if(type==="application/pdf"||f.name.toLowerCase().endsWith(".pdf"))body=`<iframe class="portal-preview-frame" src="${url}" title="${name}"></iframe>`;else if(type.startsWith("text/")){try{const res=await fetch(url),txt=await res.text();body=`<pre class="portal-preview-text">${esc(txt)}</pre>`}catch(e){body=`<div class="preview-fallback">This file cannot be previewed inside the portal. Use Download to open it.</div>`}}else body=`<div class="preview-fallback"><strong>${name}</strong><p>This file type cannot be previewed inside the portal. Use Download to open it.</p></div>`;showModal(`<div class="preview-head"><div><h2>File preview</h2><div class="muted small">${name}</div></div><button type="button" class="preview-x" onclick="closeModal()" aria-label="Close preview">×</button></div><div class="portal-preview">${body}</div>`,true)}async function renameStoredFile(id){const f=files.find(x=>x.id===id);if(!f)return;const next=prompt("New file name",f.name);if(!next||next.trim()===f.name)return;const clean=next.trim(),safe=clean.replace(/[^a-zA-Z0-9._-]/g,"_"),parts=f.path.split("/"),newPath=[...parts.slice(0,-1),crypto.randomUUID()+"-"+safe].join("/");const mv=await supabase.storage.from("client-files").move(f.path,newPath);if(mv.error)return flash(mv.error.message);const u=await supabase.from("files").update({name:clean,path:newPath}).eq("id",id);if(u.error){await supabase.storage.from("client-files").move(newPath,f.path);return flash(u.error.message)}await loadFiles();renderFiles();flash("File renamed.",true)}async function downloadStoredFile(id){const f=files.find(x=>x.id===id);if(!f)return;const r=await supabase.storage.from("client-files").createSignedUrl(f.path,300);if(r.error)return flash(r.error.message);window.open(r.data.signedUrl,"_blank","noopener,noreferrer")}async function deleteFile(id){if(!confirm("Delete this file?"))return;const f=files.find(x=>x.id===id);const removed=await supabase.storage.from("client-files").remove([f.path]);if(removed.error||!removed.data?.length)return flash(removed.error?.message||"File removal not permitted.");const metadata=await supabase.from("files").delete().eq("id",id);if(metadata.error)return flash(metadata.error.message);await loadFiles();renderFiles()}$("file-search").oninput=renderFiles;

async function loadVaultCredentials(cid){vaultCredentials=[];if(!cid)return;const {data,error}=await supabase.rpc(!cfg.BETA&&role==="staff"?"staff_list_client_credentials":"list_client_credentials",{target_client_id:cid});if(error){flash(error.message);return}vaultCredentials=data||[]}
async function renderPasswords(){const active=role==="client"?[me]:activeClients();if(!active.length){$("passwords-content").innerHTML="<div class='empty'>No active clients.</div>";return}if(role!=="client"){if(!activeVaultClient||!active.some(c=>c.client_id===activeVaultClient))activeVaultClient=active[0].client_id}else activeVaultClient=me.client_id;await loadVaultCredentials(activeVaultClient);if(currentSection!=="passwords")return;const picker=role!=="client"?`<div class="vault-picker"><label>Client<select id="vault-client-select">${active.map(c=>`<option value="${c.client_id}" ${c.client_id===activeVaultClient?"selected":""}>${esc(clientLabel(c.client_id))}</option>`).join("")}</select></label></div>`:"";const cards=vaultCredentials.map(v=>`<div class="vault-card"><div class="vault-icon">⌑</div><div class="vault-main"><strong>${esc(v.label)}</strong><span>${esc(v.username||"No username saved")}</span>${v.website?`<a href="${esc(/^https?:\/\//i.test(v.website)?v.website:"https://"+v.website)}" target="_blank" rel="noopener">Open website</a>`:""}${v.notes?`<small>${esc(v.notes)}</small>`:""}</div><div class="table-actions"><button class="mini" data-reveal-credential="${v.id}">Show / Copy</button><button class="mini" data-edit-credential="${v.id}">Edit</button><button class="mini danger" data-delete-credential="${v.id}">Delete</button></div></div>`).join("")||"<div class='empty'>No passwords saved for this client.</div>";$("passwords-content").innerHTML=picker+`<div class="vault-grid">${cards}</div>`;const sel=$("vault-client-select");if(sel)sel.onchange=()=>{activeVaultClient=sel.value;renderPasswords()};document.querySelectorAll("[data-reveal-credential]").forEach(b=>b.onclick=()=>reauthAndRevealCredential(b.dataset.revealCredential));document.querySelectorAll("[data-edit-credential]").forEach(b=>b.onclick=()=>openCredential(b.dataset.editCredential));document.querySelectorAll("[data-delete-credential]").forEach(b=>b.onclick=()=>deleteCredential(b.dataset.deleteCredential))}
function openCredential(id=""){const v=vaultCredentials.find(x=>x.id===id)||{};showModal(`<h2>${id?"Edit":"Add"} Password</h2><div class="notice">The password itself is encrypted and is never displayed in this form after saving.</div><form id="credential-form"><label>Account / service name<input id="v-label" required value="${esc(v.label||"")}" placeholder="e.g. Instagram"></label><label>Username or email<input id="v-user" value="${esc(v.username||"")}"></label><label>${id?"New password (leave blank to keep current)":"Password"}<input id="v-pass" type="password" autocomplete="new-password" ${id?"":"required"}></label><label>Website<input id="v-site" value="${esc(v.website||"")}" placeholder="https://"></label><label>Notes<textarea id="v-notes">${esc(v.notes||"")}</textarea></label><button class="primary">Save securely</button></form>`);$("credential-form").onsubmit=async e=>{e.preventDefault();const {error}=await supabase.rpc(!cfg.BETA&&role==="staff"?"staff_save_client_credential":"save_client_credential",{target_client_id:activeVaultClient,credential_id:id||null,credential_label:$("v-label").value,credential_username:$("v-user").value,credential_password:$("v-pass").value,credential_website:$("v-site").value,credential_notes:$("v-notes").value});if(error)return flash(error.message);closeModal();await renderPasswords();flash("Password saved securely.",true)}}
async function reauthAndRevealCredential(id){showModal(`<h2>Confirm your identity</h2><div class="notice">Enter your Haus Of Assistants portal password to reveal this saved credential.</div><form id="reauth-form"><label>Portal password<input id="reauth-password" type="password" autocomplete="current-password" required></label><button class="primary">Reveal password</button></form>`);$("reauth-form").onsubmit=async e=>{e.preventDefault();const password=$("reauth-password").value;const auth=await supabase.auth.signInWithPassword({email:session.user.email,password});if(auth.error)return flash("Password confirmation failed.");session=auth.data.session||session;const r=await supabase.rpc(!cfg.BETA&&role==="staff"?"staff_reveal_client_credential":"reveal_client_credential",{credential_id:id});if(r.error)return flash(r.error.message);const v=vaultCredentials.find(x=>x.id===id);showModal(`<h2>${esc(v?.label||"Saved password")}</h2><div class="revealed-secret"><span>Password</span><code id="revealed-password">${esc(r.data||"")}</code></div><button id="copy-revealed" class="primary">Copy password</button><div class="small muted" style="margin-top:12px">Close this window when finished. The password will be hidden again.</div>`);$("copy-revealed").onclick=async()=>{await navigator.clipboard.writeText(r.data||"");flash("Password copied.",true)}}}
async function deleteCredential(id){if(!confirm("Permanently delete this saved password? This cannot be undone."))return;const r=await supabase.rpc(!cfg.BETA&&role==="staff"?"staff_delete_client_credential":"delete_client_credential",{credential_id:id});if(r.error)return flash(r.error.message);await renderPasswords();flash("Saved password permanently deleted.",true)}
$("new-credential-btn").onclick=()=>{if(role!=="client"&&!activeVaultClient){const c=activeClients()[0];if(!c)return flash("Create an active client first.");activeVaultClient=c.client_id}else if(role==="client")activeVaultClient=me.client_id;openCredential("")};


async function liveInvoiceApi(route,body){
 if(cfg.BETA)return {error:"Live invoice email is disabled in previews."};
 const {data}=await supabase.auth.getSession();
 if(!data.session)return {error:"Please sign in again."};
 try{
   const response=await fetch("/api/"+route,{method:body?"POST":"GET",headers:{
     Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"
   },body:body?JSON.stringify(body):undefined});
   const result=await response.json();
   return response.ok?{data:result}:{error:result.error||"Request failed."};
 }catch{return {error:"Unable to reach the invoice service."};}
}
function invoiceTable(rows,readOnly=false){return `<div class="table-wrap"><table class="table"><thead><tr><th>Invoice</th><th>Issue</th><th>Due</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(i=>`<tr><td><strong>${esc(i.invoice_number)}</strong><div class="muted small">${esc(i.description||"")}</div><div class="item-owner">Uploaded by ${identityBadge(i.created_by)}</div></td><td>${fmtDate(i.issue_date)}</td><td>${fmtDate(i.due_date)}</td><td>${fmtMoney(i.amount)}${Number(i.amount_paid||0)>0?`<div class="muted small">Paid: ${fmtMoney(i.amount_paid)} · Remaining: ${fmtMoney(Math.max(0,Number(i.amount)-Number(i.amount_paid)))}</div>`:""}</td><td><span class="badge ${String(i.status).toLowerCase()}">${esc(i.status)}</span></td><td><div class="table-actions">${invoiceActions(i,readOnly)}</div></td></tr>`).join("")||"<tr><td colspan='6' class='muted'>No invoices here.</td></tr>"}</tbody></table></div>`}
function renderInvoices(){const search=($("invoice-search").value||"").toLowerCase(),make=(c,archived=false)=>{const rows=invoices.filter(i=>i.client_id===c.client_id&&(!search||(i.invoice_number+" "+i.description).toLowerCase().includes(search))),open=rows.filter(i=>i.status!=="Paid"),paid=rows.filter(i=>i.status==="Paid");return `<div class="client-section"><div class="client-heading"><div><h3>${esc(c.full_name)}</h3><div class="client-meta">${esc(c.company_name||"No business name")}${archived?" · Archived":""}</div></div></div><h4>Current invoices</h4>${invoiceTable(open,archived)}<details class="archive-panel"><summary>Paid invoices (${paid.length})</summary>${invoiceTable(paid,archived)}</details></div>`};if(role==="admin"){const active=activeClients(),archived=archivedClients();$("invoices-content").innerHTML=(active.map(c=>make(c,false)).join("")||"<div class='empty'>No active clients.</div>")+(archived.length?`<details class="client-section archive-panel"><summary>Archived Clients (${archived.length})</summary>${archived.map(c=>make(c,true)).join("")}</details>`:"")}else $("invoices-content").innerHTML=make(me,false);document.querySelectorAll("[data-invoice-preview]").forEach(b=>b.onclick=()=>previewInvoice(b.dataset.invoicePreview));document.querySelectorAll("[data-invoice-download]").forEach(b=>b.onclick=()=>downloadInvoice(b.dataset.invoiceDownload));for(const [attribute,action] of [["edit",invoice=>invoiceGenerator.edit(invoice)],["duplicate",invoice=>invoiceGenerator.edit(invoice,true)],["publish",invoice=>invoiceGenerator.publish(invoice)]])document.querySelectorAll("[data-draft-"+attribute+"]").forEach(button=>button.onclick=()=>action(invoices.find(i=>i.id===button.getAttribute("data-draft-"+attribute))));document.querySelectorAll("[data-invoice-dates]").forEach(b=>b.onclick=()=>editBetaInvoiceDates(b.dataset.invoiceDates));document.querySelectorAll("[data-invoice-resend]").forEach(b=>b.onclick=()=>resendBetaInvoice(b.dataset.invoiceResend));document.querySelectorAll("[data-invoice-status]").forEach(b=>b.onclick=()=>changeInvoiceStatus(b.dataset.invoiceStatus));document.querySelectorAll("[data-invoice-delete]").forEach(b=>b.onclick=()=>deleteInvoice(b.dataset.invoiceDelete))}$("invoice-search").oninput=renderInvoices;

async function previewInvoice(id){const i=invoices.find(x=>x.id===id);if(!i)return;if(i.generated&&!i.pdf_path&&!i.pdf_url)return invoiceGenerator.pdf(i,false);let url="";if(i.pdf_path){const r=await supabase.storage.from("client-files").createSignedUrl(i.pdf_path,300);if(r.error)return flash(r.error.message);url=r.data.signedUrl}else if(i.pdf_url)url=i.pdf_url;else return flash("No PDF is attached to this invoice.");showModal(`<div class="preview-head"><div><h2>Invoice preview</h2><div class="muted small">${esc(i.invoice_number||"Invoice")}</div></div><button type="button" class="preview-x" onclick="closeModal()" aria-label="Close preview">×</button></div><div class="portal-preview"><iframe class="portal-preview-frame" src="${url}#view=FitH" title="Invoice ${esc(i.invoice_number||"")}"></iframe></div>`,true)}async function downloadInvoice(id){const i=invoices.find(x=>x.id===id);if(!i)return;if(i.generated&&!i.pdf_path&&!i.pdf_url)return invoiceGenerator.pdf(i,true);if(i.pdf_path){const r=await supabase.storage.from("client-files").createSignedUrl(i.pdf_path,300);if(r.error)return flash(r.error.message);window.open(r.data.signedUrl,"_blank");return}if(i.pdf_url){window.open(i.pdf_url,"_blank");return}flash("No PDF is attached to this invoice.")}async function deleteInvoice(id){const i=invoices.find(x=>x.id===id);if(role!=="admin"||!i||!confirm(`Permanently delete invoice ${i.invoice_number||""}? This will remove the invoice record and its uploaded PDF. This cannot be undone.`))return;if(i.pdf_path){const s=await supabase.storage.from("client-files").remove([i.pdf_path]);if(s.error)return flash("Invoice could not be deleted: "+s.error.message)}const r=await supabase.from("invoices").delete().eq("id",id);if(r.error)return flash(r.error.message);await loadInvoices();renderInvoices();renderOverview();flash("Invoice permanently deleted.",true)}
function changeInvoiceStatus(id){
 const invoice=invoices.find(row=>row.id===id);
 if(!invoice||invoice.status==="Draft"||role!=="admin")return;
 showModal(`<h2>Invoice status</h2><form id="status-form"><label>Status<select name="status">${["Unpaid","Paid","Overdue","Partially Paid"].map(status=>`<option ${(status===invoice.status||(status==="Unpaid"&&invoice.status==="Outstanding"))?"selected":""}>${status}</option>`).join("")}</select></label><label id="beta-partial-paid" hidden>Amount paid (AUD)<input name="amount_paid" type="number" min="0.01" step=".01" value="${Number(invoice.amount_paid)||""}" disabled></label><p id="invoice-status-message" role="status" hidden></p><button class="primary">Save status</button></form>`);
 const statusForm=$("status-form");
 const amountInput=statusForm.elements.amount_paid;
 const showPartial=()=>{
   const partial=statusForm.elements.status.value==="Partially Paid";
   $("beta-partial-paid").hidden=!partial;
   amountInput.disabled=!partial;
   amountInput.required=partial;
 };

 statusForm.elements.status.onchange=showPartial;showPartial();
 statusForm.onsubmit=async event=>{
   event.preventDefault();
   const status=event.target.elements.status.value;
   const amountPaid=Number(event.target.elements.amount_paid.value);
   const message=$("invoice-status-message");
   const showError=error=>{
     message.textContent=error;
     message.hidden=false;
   };
   if(status==="Partially Paid"&&!(amountPaid>0&&amountPaid<Number(invoice.amount))){
     return showError("Enter an amount between zero and the invoice total.");
   }
   const button=statusForm.querySelector('button[type="submit"],button.primary');
   button.disabled=true;
   message.hidden=true;
   try {
     const result=!cfg.BETA&&status==="Paid"
       ? await liveInvoiceApi("mark-invoice-paid",{invoiceId:id})
       : (status==="Partially Paid"||!cfg.BETA)
       ? await supabase.from("invoices").update({status:status==="Unpaid"&&!cfg.BETA?"Outstanding":status,amount_paid:status==="Partially Paid"?amountPaid:0,paid_at:null}).eq("id",id).neq("status","Draft").select("id").single()
       : await supabase.rpc("update_beta_invoice_payment",{wanted:id,new_status:status});
     if(result.error)return showError(typeof result.error==="string"?result.error:result.error.message||"Could not save the payment status.");
     closeModal();
     await loadInvoices();
     renderInvoices();
     renderOverview();
     const warning=result.data?.warning;
     flash(warning||"Payment status saved.",!warning);
   } catch(error) {
     showError(error.message||"Could not save the payment status.");
   } finally {
     button.disabled=false;
   }
 };
}
function editBetaInvoiceDates(id){
 const invoice=invoices.find(row=>row.id===id);
 if(role!=="admin"||!invoice||invoice.status==="Draft")return;
 showModal(`<h2>Edit invoice dates</h2><form id="edit-beta-invoice-dates"><label>Issue date<input type="date" name="issue" required value="${esc(invoice.issue_date)}"></label><label>Due date<input type="date" name="due" value="${esc(invoice.due_date)}"></label><button class="primary">Save dates</button></form>`);
 $("edit-beta-invoice-dates").onsubmit=async event=>{
   event.preventDefault();
   const fields=event.currentTarget.elements;
   if(fields.due.value&&fields.due.value<fields.issue.value)return flash("Due date must be on or after the issue date.");
   const {error}=await supabase.from("invoices").update({issue_date:fields.issue.value,due_date:fields.due.value||null}).eq("id",id);
   if(error)return flash(error.message);
   closeModal();await loadInvoices();renderInvoices();flash("Invoice dates updated.",true);
 };
}
async function resendBetaInvoice(id){
 const invoice=invoices.find(row=>row.id===id);
 const client=invoice&&clientById(invoice.client_id);
 if(role!=="admin"||!client||["Paid","Draft"].includes(invoice.status))return;
 if(!confirm("Simulate resending this invoice?"))return;
 if(cfg.BETA)await recordBetaInvoiceEmail(invoice,client,"Resent invoice");
 else await notifyPublishedInvoice(id,"resend");
}
async function notifyPublishedInvoice(id,kind="initial"){
 const result=await liveInvoiceApi(kind==="initial"?"send-invoice":"send-status-email",{
   invoiceId:id,...(kind==="initial"?{}:{kind})
 });
 flash(result.error?"Invoice saved, but email delivery failed: "+result.error:"Invoice email sent.",!result.error);
}
async function recordBetaInvoiceEmail(invoice,client,action){
 const {error}=await supabase.from("simulated_email").insert({
   invoice_id:invoice.id,recipient:client.billing_email?.trim()||client.email,subject:action+" "+invoice.invoice_number,
   body:`Your invoice ${invoice.invoice_number} for ${fmtMoney(invoice.amount)} is available in the portal.`
 });
 flash(error?error.message:"Email simulation recorded in Client Communications → Email History.",!error);
}
function openLegacyInvoiceUpload(){
 if(role!=="admin"||!activeClients().length)return flash("Add an active client before uploading an invoice.");
 showModal(`<h2>Upload invoice PDF</h2><form id="beta-invoice-upload">
 <label>Client<select name="client_id">${activeClients().map(c=>`<option value="${c.client_id}">${esc(clientLabel(c.client_id))}</option>`).join("")}</select></label>
 <label>Invoice number<input name="number" maxlength="64" required></label><label>Description<input name="description"></label>
 <label>Amount (AUD)<input name="amount" type="number" min="0" step=".01" required></label>
 <label>Issue date<input name="issue" type="date" required value="${isoDate(new Date())}"></label><label>Due date<input name="due" type="date"></label>
 <label>Invoice PDF<input name="file" type="file" accept="application/pdf,.pdf" required></label><button class="primary">Upload invoice</button></form>`);
 $("beta-invoice-upload").onsubmit=async event=>{
   event.preventDefault();
   const f=event.currentTarget.elements,client=clientById(f.client_id.value),file=f.file.files[0],number=f.number.value.trim();
   if(!client||!number||!file||!file.name.toLowerCase().endsWith(".pdf"))return flash("Enter an invoice number and select a PDF.");
   if(invoices.some(row=>row.invoice_number===number))return flash("That invoice number is already in use.");
   if(f.due.value&&f.due.value<f.issue.value)return flash("Due date must be on or after the issue date.");
   event.submitter.disabled=true;
   try{
     const path=`${client.client_id}/invoices/${crypto.randomUUID()}.pdf`;
     const bucket=supabase.storage.from("client-files");
     const uploaded=await bucket.upload(path,file,{contentType:"application/pdf",upsert:false});
     if(uploaded.error)return flash(uploaded.error.message);
     const {data,error}=await supabase.from("invoices").insert({
       client_id:client.client_id,invoice_number:number,description:f.description.value,amount:Number(f.amount.value),
       issue_date:f.issue.value,due_date:f.due.value||null,status:cfg.BETA?"Unpaid":"Outstanding",pdf_path:path,created_by:session.user.id
     }).select("*").single();
     if(error){await bucket.remove([path]);return flash(error.message);}
     closeModal();await loadInvoices();renderInvoices();renderOverview();
     if(cfg.BETA)await recordBetaInvoiceEmail(data,client,"New invoice");
     else await notifyPublishedInvoice(data.id,"initial");
   }finally{event.submitter.disabled=false;}
 };
}
$("upload-invoice-btn").onclick=openLegacyInvoiceUpload;
function readableDuration(minutes){const total=Math.max(0,Math.round(Number(minutes)||0)),h=Math.floor(total/60),m=total%60;return h?(m?`${h} hr ${m} min`:`${h} hr`):`${m} min`}
function renderTime(){
 if(role==="admin"&&currentSection==="time")upgrades.descriptions();
 const picker=$("time-client-filter"),selected=picker.value;
 picker.innerHTML='<option value="">All clients</option>'+activeClients().map(c=>`<option value="${c.client_id}">${esc(clientLabel(c.client_id))}</option>`).join("");
 picker.value=selected;
 const start=isoDate(monday()),make=(c,archived=false)=>{const used=hoursFor(c.client_id,start),allowed=Number(c.hours_per_week||0),pct=allowed?Math.min(100,used/allowed*100):0,logs=timeLogs.filter(x=>x.client_id===c.client_id&&x.work_date>=start&&x.work_date<=weekEnd(start)),reports=timeReports.filter(x=>x.client_id===c.client_id);return `<div class="client-section"><div class="client-heading"><div><h3>${esc(c.full_name)}</h3><div class="client-meta">${esc(c.company_name||"No business name")}${role==="staff"?"":` · ${esc(c.package_name)} · ${allowed} hrs/week`}${archived?" · Archived":""}</div></div>${role!=="client"&&!archived?`<button class="mini" data-time-add="${c.client_id}">+ Log time</button>`:""}</div><div class="time-summary"><div class="time-box"><strong>${readableDuration(used*60)}</strong><div class="small muted">Used this week</div></div>${role==="staff"?"":`<div class="time-box"><strong>${readableDuration(Math.max(0,allowed*60-Math.round(used*60)))}</strong><div class="small muted">Remaining</div></div>`}<div class="time-box"><strong>${fmtDate(start)} – ${fmtDate(weekEnd(start))}</strong>${role==="staff"?"":`<div class="progress"><span style="width:${pct}%"></span></div>`}</div></div>${taskTimeTable(logs,!archived)}<div class="week-report" style="margin-top:14px">${role!=="staff"&&!archived?`<button class="mini" data-week-summary="${c.client_id}">Weekly summary</button>`:""} ${role==="admin"&&!archived?`<button class="primary beige" data-close-week="${c.client_id}">Create weekly PDF</button>`:""}${reports.length?`<details class="report-archive report-list"><summary class="report-list-title" style="cursor:pointer;display:list-item;list-style-position:inside">Previous weekly reports <span style="float:right">${reports.length}</span></summary>${reports.map(r=>`<div class="report-row"><div><strong>${fmtDate(r.week_start)} - ${fmtDate(r.week_end)}</strong><small>${readableDuration(r.total_minutes)} tracked</small></div><div class="table-actions"><button class="mini" data-report-preview="${r.id}">Preview</button><button class="mini" data-report-download="${r.id}">Download</button>${role==="admin"?`<button class="mini danger" data-report-delete="${r.id}">Delete</button>`:""}</div></div>`).join("")}</details>`:""}</div></div>`};if(role!=="client"){const active=activeClients().filter(c=>!selected||c.client_id===selected),archived=archivedClients();$("time-content").innerHTML=(active.map(c=>make(c,false)).join("")||"<div class='empty'>No active clients.</div>")+(archived.length?`<details class="client-section archive-panel"><summary>Archived Clients (${archived.length})</summary>${archived.map(c=>make(c,true)).join("")}</details>`:"")}else $("time-content").innerHTML=make(me,false);document.querySelectorAll("[data-time-add]").forEach(b=>b.onclick=()=>openTimeLog(b.dataset.timeAdd));document.querySelectorAll("[data-week-summary]").forEach(b=>b.onclick=()=>openWeeklySummary(b.dataset.weekSummary));document.querySelectorAll("[data-close-week]").forEach(b=>b.onclick=()=>createWeeklyPdf(b.dataset.closeWeek,start));document.querySelectorAll("[data-report-preview]").forEach(b=>b.onclick=()=>previewReport(b.dataset.reportPreview));document.querySelectorAll("[data-report-download]").forEach(b=>b.onclick=()=>downloadReport(b.dataset.reportDownload));document.querySelectorAll("[data-report-delete]").forEach(b=>b.onclick=()=>deleteReport(b.dataset.reportDelete));document.querySelectorAll("[data-time-edit]").forEach(b=>b.onclick=()=>openEditTimeLog(b.dataset.timeEdit));document.querySelectorAll("[data-time-delete]").forEach(b=>b.onclick=()=>deleteTimeLog(b.dataset.timeDelete))}

function openWeeklySummary(cid){
 if(role!=="admin"&&role!=="client")return;
 const client=role==="client"?me:clientById(cid);
 if(!client||client.client_id!==cid)return;
 showModal('<h2>Weekly activity summary</h2><p class="muted">Review the work and hours recorded for this client. Nothing is sent automatically.</p><label>Week (select any day)<input id="summary-week" type="date" value="'+esc(isoDate(monday()))+'"></label><div id="summary-content"></div><div class="table-actions"><button class="primary" id="summary-copy">Copy summary</button><button class="mini" id="summary-download">Download text</button></div><p class="small muted" id="summary-result" role="status"></p>');
 const input=$("summary-week");let text="";
 const render=()=>{if(!input.value)return;const s=weeklySummary(client,timeLogs,tasks,input.value);const duration=n=>readableDuration(n);
 const title=client.company_name||client.full_name||"Client";const lines=[title+" — Weekly activity summary",fmtDate(s.start)+" – "+fmtDate(s.end),"Hours recorded: "+duration(s.minutes),"Current weekly allocation: "+duration(s.allocation),"Remaining: "+duration(s.remaining),...(s.extra?["Additional hours: "+duration(s.extra)]:[]),"","Completed tasks:",...(s.completed.length?s.completed.map(x=>"• "+x):["No dated completions recorded."]),"","Upcoming tasks (next week):",...(s.due.length?s.due.map(x=>"• "+x):["None scheduled."]),"","Allocation uses the current package; historical package changes are not inferred."];
 text=lines.join("\n");$("summary-content").innerHTML='<div class="summary-preview"><h3>'+esc(title)+'</h3><p class="muted">'+esc(fmtDate(s.start))+' – '+esc(fmtDate(s.end))+'</p><div class="time-summary"><div class="time-box"><strong>'+duration(s.minutes)+'</strong><div class="small muted">Logged</div></div><div class="time-box"><strong>'+duration(s.remaining)+'</strong><div class="small muted">Remaining</div></div><div class="time-box"><strong>'+s.completed.length+'</strong><div class="small muted">Completed</div></div></div><h4>Completed tasks</h4><ul>'+ (s.completed.length?s.completed.map(x=>'<li>'+esc(x)+'</li>').join(""):'<li>No dated completions recorded.</li>')+'</ul><h4>Upcoming next week</h4><ul>'+(s.due.length?s.due.map(x=>'<li>'+esc(x)+'</li>').join(""):'<li>None scheduled.</li>')+'</ul><p class="small muted">Based on the current allocation, not historical package changes.</p></div>';
 };
 input.onchange=render;render();
 $("summary-copy").onclick=async()=>{try{await navigator.clipboard.writeText(text);$("summary-result").textContent="Copied. Review before sharing."}catch{$("summary-result").textContent="Clipboard unavailable. Use Download text."}};
 $("summary-download").onclick=()=>{const url=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="HOA-weekly-summary-"+summaryWeek(input.value)+".txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
}

function taskTimeTable(rows,allowDelete=true){return `<div class="table-wrap time-log-scroll"><table class="table"><thead><tr><th>Date</th><th>Work completed</th><th>Time</th>${role==="admin"?"<th></th>":""}</tr></thead><tbody>${rows.map(x=>`<tr><td>${fmtDate(x.work_date)}</td><td>${esc(x.description)}<div class="item-owner">Logged by ${identityBadge(x.created_by)}${role==="staff"?"":" · "+esc(x.billing||"Included")}</div></td><td>${x.start_time&&x.end_time?`<strong>${fmtClock(x.start_time)} – ${fmtClock(x.end_time)}</strong><div class="small muted">${readableDuration(x.minutes)}</div>`:`${readableDuration(x.minutes)}`}</td>${role==="admin"?(allowDelete?`<td><div class="table-actions"><button class="mini" data-time-edit="${x.id}">Edit</button><button class="mini danger" data-time-delete="${x.id}">Delete</button></div></td>`:"<td></td>"):""}</tr>`).join("")||`<tr><td colspan="4" class="muted">No time logged this week.</td></tr>`}</tbody></table></div>`}
$("new-time-btn").onclick=()=>{if(!["admin","staff"].includes(role))return;const c=clients.find(x=>x.status!=="Archived");if(c)openTimeLog(c.client_id)};
function timeFormHtml({cid,date,description="",startTime="",endTime="",editing=false}){return `<h2>${editing?"Edit time log":"Add time log"}</h2><form id="time-form"><label>Client<select id="t-client">${clients.filter(c=>c.status!=="Archived").map(c=>`<option value="${c.client_id}" ${c.client_id===cid?"selected":""}>${esc(clientLabel(c.client_id))}</option>`).join("")}</select></label><label>Date<input id="t-date" type="date" value="${date}" required></label><div class="two-col"><label>Start time<input id="t-start" type="time" value="${startTime}" required></label><label>End time<input id="t-end" type="time" value="${endTime}" required></label></div><div id="t-duration" class="notice small">Choose a start and end time to calculate the total.</div><label>What was completed?<textarea id="t-desc" required>${esc(description)}</textarea></label><button class="primary">${editing?"Save changes":"Add log"}</button></form>`}
function wireTimeDuration(){upgrades.wireDescriptions($("time-form"));const update=()=>{const mins=minutesBetween($("t-start").value,$("t-end").value);$("t-duration").textContent=mins?`Total: ${readableDuration(mins)}`:"Choose a start and end time to calculate the total."};$("t-start").oninput=update;$("t-end").oninput=update;update()}
function openTimeLog(cid){showModal(timeFormHtml({cid,date:isoDate(new Date())}));wireTimeDuration();$("time-form").onsubmit=async e=>{e.preventDefault();const minutes=minutesBetween($("t-start").value,$("t-end").value);if(!minutes)return flash("Please enter a valid start and end time.");const r=await supabase.from("time_logs").insert({client_id:$("t-client").value,work_date:$("t-date").value,description:$("t-desc").value.trim(),start_time:$("t-start").value,end_time:$("t-end").value,minutes,billing:"Included",created_by:session.user.id});if(r.error)return flash(r.error.message);closeModal();await loadTime();if(role!=="staff")renderOverview();if(currentSection==="time")renderTime();flash("Time log added.",true)}}
function openEditTimeLog(id){if(role!=="admin")return;const log=timeLogs.find(x=>x.id===id);if(!log)return;showModal(timeFormHtml({cid:log.client_id,date:log.work_date,description:log.description,startTime:String(log.start_time||"").slice(0,5),endTime:String(log.end_time||"").slice(0,5),editing:true}));wireTimeDuration();$("time-form").onsubmit=async e=>{e.preventDefault();const minutes=minutesBetween($("t-start").value,$("t-end").value);if(!minutes)return flash("Please enter a valid start and end time.");const r=await supabase.from("time_logs").update({client_id:$("t-client").value,work_date:$("t-date").value,description:$("t-desc").value.trim(),start_time:$("t-start").value,end_time:$("t-end").value,minutes}).eq("id",id);if(r.error)return flash(r.error.message);closeModal();await loadTime();renderTime();renderOverview();flash("Time log updated.",true)}}
async function deleteTimeLog(id){if(role!=="admin"||!confirm("Delete this time log?"))return;const r=await supabase.from("time_logs").delete().eq("id",id);if(r.error)return flash(r.error.message);await loadTime();renderTime()}
async function autoCreateCompletedWeeklyReports(){if(role!=="admin")return;const thisWeek=monday(new Date()),prev=new Date(thisWeek);prev.setDate(prev.getDate()-7);const start=isoDate(prev),end=weekEnd(start);for(const client of activeClients()){const hasLogs=timeLogs.some(x=>x.client_id===client.client_id&&x.work_date>=start&&x.work_date<=end),already=timeReports.some(r=>r.client_id===client.client_id&&r.week_start===start);if(hasLogs&&!already)await createWeeklyPdf(client.client_id,start,true)}}
function scheduleWeeklyReportReset(){if(role!=="admin")return;const now=new Date(),next=monday(now);next.setDate(next.getDate()+7);next.setHours(0,0,5,0);const delay=next-now;setTimeout(async()=>{await loadTime();await autoCreateCompletedWeeklyReports();renderTime();scheduleWeeklyReportReset()},Math.max(1000,delay))}
async function createWeeklyPdf(cid,start,silent=false){const c=clientById(cid),end=weekEnd(start),logs=timeLogs.filter(x=>x.client_id===cid&&x.work_date>=start&&x.work_date<=end),total=logs.reduce((a,b)=>a+Number(b.minutes||0),0);if(!logs.length){if(!silent)flash("There are no time logs for this week yet.");return}const doc=await timeReportPdf({c,start,end,logs,total});const blob=doc.output("blob"),path=`${cid}/time-reports/${start}.pdf`;const up=await supabase.storage.from("client-files").upload(path,blob,{contentType:"application/pdf",upsert:true});if(up.error)return flash(up.error.message);const r=await supabase.from("time_week_reports").upsert({client_id:cid,week_start:start,week_end:end,total_minutes:total,pdf_path:path,created_by:session.user.id},{onConflict:"client_id,week_start"});if(r.error)return flash(r.error.message);await loadTime();renderTime();if(!silent)flash("Weekly PDF created and saved to this client.",true)}
async function timeReportPdf({c,start,end,logs,total}){const doc=new jsPDF();const pageW=210,margin=16,contentW=pageW-margin*2;let logoData=null;try{const logoRes=await fetch("haus-of-assistants-logo.png"),logoBlob=await logoRes.blob();logoData=await new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>resolve(fr.result);fr.onerror=reject;fr.readAsDataURL(logoBlob)})}catch(e){}const drawHeader=()=>{if(logoData){try{const props=doc.getImageProperties(logoData),maxW=55,maxH=32,scale=Math.min(maxW/props.width,maxH/props.height),w=props.width*scale,h=props.height*scale;doc.addImage(logoData,"PNG",margin,14,w,h)}catch(e){}}doc.setTextColor(20,20,20);doc.setFont("helvetica","bold");doc.setFontSize(23);doc.text("WEEKLY TIME REPORT",pageW-margin,24,{align:"right"});doc.setFont("helvetica","normal");doc.setFontSize(9);doc.text("Haus Of Assistants",pageW-margin,31,{align:"right"});doc.text("HausOfAssistants@gmail.com",pageW-margin,36,{align:"right"});doc.setDrawColor(35,35,35);doc.setLineWidth(.35);doc.line(margin,51,pageW-margin,51)};drawHeader();doc.setFontSize(8);doc.setFont("helvetica","bold");doc.text("CLIENT",margin,60);doc.text("REPORT PERIOD",112,60);doc.setFont("helvetica","normal");doc.setFontSize(10);doc.text(c.full_name||"",margin,67);if(c.company_name)doc.text(c.company_name,margin,73);doc.text(`${start} to ${end}`,112,67);doc.text(`${c.package_name||""} | ${Number(c.hours_per_week||0)} hrs allocated`,112,73);let y=85;const drawTableHead=()=>{doc.setFillColor(18,18,18);doc.rect(margin,y,contentW,11,"F");doc.setTextColor(255,255,255);doc.setFont("helvetica","bold");doc.setFontSize(8);doc.text("DATE",margin+3,y+7);doc.text("WORK COMPLETED",48,y+7);doc.text("TIME",pageW-margin-3,y+7,{align:"right"});doc.setTextColor(20,20,20);y+=11};drawTableHead();doc.setFont("helvetica","normal");for(const l of logs){const desc=doc.splitTextToSize(l.description||"",108),rowH=Math.max(13,desc.length*5+7);if(y+rowH>258){doc.addPage();y=20;drawTableHead()}doc.setFontSize(8.5);doc.text(fmtDate(l.work_date),margin+3,y+8);doc.text(desc,48,y+8);doc.text(`${readableDuration(l.minutes)}`,pageW-margin-3,y+8,{align:"right"});doc.setDrawColor(220,220,220);doc.line(margin,y+rowH,pageW-margin,y+rowH);y+=rowH}if(y>244){doc.addPage();y=25}y+=9;doc.setDrawColor(20,20,20);doc.line(112,y,pageW-margin,y);y+=9;doc.setFont("helvetica","normal");doc.setFontSize(9);doc.text("Allocated hours",128,y);doc.text(`${readableDuration(Number(c.hours_per_week||0)*60)}`,pageW-margin,y,{align:"right"});y+=8;doc.text("Hours used",128,y);doc.text(`${readableDuration(total)}`,pageW-margin,y,{align:"right"});y+=9;doc.setFont("helvetica","bold");doc.setFontSize(11);doc.text("HOURS REMAINING",112,y);doc.text(`${readableDuration(Math.max(0,Number(c.hours_per_week||0)*60-total))}`,pageW-margin,y,{align:"right"});doc.setFont("helvetica","normal");doc.setFontSize(8);doc.setTextColor(90,90,90);doc.text("HAUS OF ASSISTANTS  •  HausOfAssistants@gmail.com",105,286,{align:"center"});return doc;}
async function snapshotPdf(report){
 const data=report.snapshot;
 return timeReportPdf({
   c:{full_name:data.client,company_name:data.company,package_name:data.package,hours_per_week:data.allocated},
   start:report.week_start,end:report.week_end,total:report.total_minutes,
   logs:data.logs.map(row=>({...row,work_date:row.date}))
 });
}
async function previewReport(id){
 const report=timeReports.find(row=>row.id===id);
 if(!report)return;
 try {
   let url;
   if(report.pdf_path){
     const result=await supabase.storage.from("client-files").createSignedUrl(report.pdf_path,300);
     if(result.error)throw result.error;
     url=result.data.signedUrl;
   }else{
     url=URL.createObjectURL((await snapshotPdf(report)).output("blob"));
     setTimeout(()=>URL.revokeObjectURL(url),60000);
   }
   showModal(`<h2>Weekly time report</h2><iframe class="portal-preview-frame" src="${esc(url)}" title="Time report"></iframe>`,true);
 }catch(error){flash(error.message);}
}
async function downloadReport(id){
 const report=timeReports.find(row=>row.id===id);
 if(!report)return;
 try{
   if(!report.pdf_path)return (await snapshotPdf(report)).save("HOA-time-"+report.week_start+".pdf");
   const result=await supabase.storage.from("client-files").createSignedUrl(report.pdf_path,300,{download:true});
   if(result.error)throw result.error;
   window.location.assign(result.data.signedUrl);
 }catch(error){flash(error.message);}
}
async function deleteReport(id){if(role!=="admin")return;const r=timeReports.find(x=>x.id===id);if(!r||!confirm(`Permanently delete the weekly time report for ${fmtDate(r.week_start)}? This removes the saved PDF and cannot be undone.`))return;if(r.pdf_path){const s=await supabase.storage.from("client-files").remove([r.pdf_path]);if(s.error)return flash("Time report could not be deleted: "+s.error.message)}const d=await supabase.from("time_week_reports").delete().eq("id",id);if(d.error)return flash(d.error.message);await loadTime();renderTime();flash("Weekly time report deleted.",true)}
async function renderPrivateNotes(){
  if(role!=="admin")return;
  const wrap=$("private-notes-list");
  const active=clients.filter(c=>c.status!=="Archived");
  if(!active.length){wrap.innerHTML='<div class="panel muted">No active clients to display.</div>';return}
  wrap.innerHTML=`<div class="notes-workspace"><aside class="notes-client-sidebar"><div class="notes-sidebar-title">CLIENTS <span>${active.length}</span></div><div class="notes-client-nav">${active.map((c,i)=>`<button type="button" class="notes-client-tab ${i===0?"active":""}" data-note-select="${esc(c.client_id)}"><strong>${esc(c.full_name||"Client")}</strong>${c.company_name?`<small>${esc(c.company_name)}</small>`:""}</button>`).join("")}</div></aside><article class="notes-editor-pane"><div class="notes-editor-heading"><div class="eyebrow">PRIVATE CLIENT NOTES</div><h2 data-note-title></h2><div class="muted small" data-note-company></div></div><div class="notes-editor-content"><div class="private-note-label">Notes <span class="muted small" data-note-status></span></div><textarea data-note-editor placeholder="Client preferences, instructions, reminders and follow-ups..." aria-label="Private client notes" disabled></textarea><div class="private-note-actions"><button class="primary" type="button" data-note-save disabled>Save Notes</button></div></div></article></div>`;
  const editor=wrap.querySelector("[data-note-editor]"),status=wrap.querySelector("[data-note-status]"),save=wrap.querySelector("[data-note-save]");
  const title=wrap.querySelector("[data-note-title]"),company=wrap.querySelector("[data-note-company]");
  let selected=null,dirty=false,request=0;
  async function choose(c){
    if(selected?.client_id===c.client_id)return;
    if(dirty&&!window.confirm("You have unsaved notes. Switch clients without saving?"))return;
    selected=c;dirty=false;const current=++request;
    wrap.querySelectorAll("[data-note-select]").forEach(b=>{const on=b.dataset.noteSelect===c.client_id;b.classList.toggle("active",on);b.setAttribute("aria-current",on?"true":"false")});
    title.textContent=c.full_name||"Client";company.textContent=c.company_name||"";
    editor.value="";editor.disabled=true;save.disabled=true;status.textContent="Loading notes...";
    const {data,error}=await supabase.from("client_private_notes").select("notes,updated_at").eq("client_id",c.client_id).maybeSingle();
    if(current!==request)return;
    if(error){status.textContent="Unable to load: "+error.message;return}
    editor.value=data?.notes||"";editor.disabled=false;save.disabled=false;
    status.textContent=data?.updated_at?"Last saved "+new Date(data.updated_at).toLocaleString("en-AU"):"No notes saved yet";
  }
  editor.oninput=()=>{dirty=true;status.textContent="Unsaved changes"};
  save.onclick=async()=>{
    if(!selected)return;
    const clientId=selected.client_id,content=editor.value;
    save.disabled=true;status.textContent="Saving...";
    const {error}=await supabase.from("client_private_notes").upsert({client_id:clientId,notes:content,updated_at:new Date().toISOString(),updated_by:session.user.id},{onConflict:"client_id"});
    if(selected?.client_id!==clientId)return;
    save.disabled=false;
    if(error){status.textContent="Save failed: "+error.message;return}
    dirty=editor.value!==content;
    status.textContent=dirty?"Saved, but newer changes are unsaved":"Saved "+new Date().toLocaleString("en-AU");
  };
  wrap.querySelectorAll("[data-note-select]").forEach(b=>b.onclick=()=>{const c=active.find(x=>x.client_id===b.dataset.noteSelect);if(c)choose(c)});
  await choose(active[0]);
}
function renderClients(){if(role!=="admin")return;const make=(title,rows,archived)=>`<div class="client-section"><div class="group-heading"><h3>${title}</h3><span class="muted small">${rows.length} client${rows.length===1?"":"s"}</span></div><div class="table-wrap"><table class="table"><thead><tr><th>Client</th><th>Business</th><th>Package</th><th>Hours</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(c=>`<tr><td><strong>${esc(c.full_name)}</strong><div class="muted small">${esc(c.email)}</div>${c.billing_email?`<div class="muted small">Email delivery: ${esc(c.billing_email)}</div>`:""}</td><td>${esc(c.company_name||"—")}</td><td>${esc(c.package_name)}</td><td>${c.hours_per_week}</td><td><span class="badge ${archived?"archived":"active"}">${esc(c.status)}</span></td><td><div class="table-actions">${!archived?`<button class="mini" data-client-hub="${c.client_id}">Knowledge &amp; onboarding</button>`:""}<button class="mini" data-edit-client="${c.client_id}">Manage</button><button class="mini ${archived?"":"danger"}" data-archive-client="${c.client_id}" data-action="${archived?"restore":"archive"}">${archived?"Restore":"Archive"}</button></div></td></tr>`).join("")||"<tr><td colspan='6' class='muted'>None.</td></tr>"}</tbody></table></div></div>`;$("clients-content").innerHTML=make("Active clients",clients.filter(c=>c.status!=="Archived"),false)+make("Archived clients",clients.filter(c=>c.status==="Archived"),true);$("clients-content").querySelectorAll("[data-client-hub]").forEach(button=>button.onclick=()=>upgrades.clientHub(clientById(button.dataset.clientHub)));document.querySelectorAll("[data-edit-client]").forEach(b=>b.onclick=()=>editClient(b.dataset.editClient));document.querySelectorAll("[data-archive-client]").forEach(b=>b.onclick=()=>archiveClient(b.dataset.archiveClient,b.dataset.action))}
$("new-client-btn").onclick=()=>cfg.BETA?showCreateClient():showLiveCreateClient();function showCreateClient(){showModal(`<h2>Create client</h2><div class="notice">A temporary password is generated securely and shown once.</div><form id="client-form"><label>Client name<input id="c-name" required></label><label>Fictional email<input id="c-email" type="email" placeholder="client@hoa-beta.example" required></label><label>Company name<input id="c-company"></label><label>Phone<input id="c-phone"></label><label>Package<select id="c-package"><option>Essential</option><option>Professional</option><option>Premium</option></select></label><label>Hours per week<input id="c-hours" type="number" min="0" step=".5" value="3"></label><button class="primary">Create Client</button></form>`);$("client-form").onsubmit=createClientAccount}async function createClientAccount(e){e.preventDefault();const payload={email:$("c-email").value.trim().toLowerCase(),full_name:$("c-name").value.trim(),company_name:$("c-company").value.trim(),phone:$("c-phone").value.trim(),package_name:$("c-package").value,hours_per_week:Number($("c-hours").value)};const {data,error}=await supabase.rpc("create_beta_account",{test_email:payload.email,test_name:payload.full_name,test_role:"client",test_company:payload.company_name,test_phone:payload.phone,test_package:payload.package_name,test_hours:payload.hours_per_week});if(error||!data)return flash(error?.message||"Unable to create test client.");$("modal-body").innerHTML=`<h2>Client created</h2><div class="notice"><strong>Email:</strong> ${esc(data.email)}<br><strong>Temporary password:</strong> ${esc(data.password)}</div><button class="primary" id="close-created">Done</button>`;$("close-created").onclick=async()=>{$("modal").classList.add("hidden");await loadClients();renderClients()}}
function showLiveCreateClient(){showModal(`<h2>Create client</h2><div class="notice">A temporary password is generated securely and shown once.</div><form id="client-form"><label>Client name<input id="c-name" required></label><label>Email<input id="c-email" type="email" required></label><label>Company name<input id="c-company"></label><label>Phone<input id="c-phone"></label><label>Package<select id="c-package"><option>Essential</option><option>Professional</option><option>Premium</option></select></label><label>Hours per week<input id="c-hours" type="number" min="0" step=".5" value="3"></label><button class="primary">Create Client</button></form>`);$("client-form").onsubmit=createLiveClientAccount}async function createLiveClientAccount(e){e.preventDefault();const payload={email:$("c-email").value.trim().toLowerCase(),full_name:$("c-name").value.trim(),company_name:$("c-company").value.trim(),phone:$("c-phone").value.trim(),package_name:$("c-package").value,hours_per_week:Number($("c-hours").value)};const {data,error}=await supabase.functions.invoke("Create-user",{body:payload});if(error||!data?.success)return flash(`Create client failed: ${data?.details||error?.message||"Unknown error"}`);$("modal-body").innerHTML=`<h2>Client created</h2><div class="notice"><strong>Email:</strong> ${esc(data.email)}<br><strong>Temporary password:</strong> ${esc(data.temp_password)}</div><button class="primary" id="close-created">Done</button>`;$("close-created").onclick=async()=>{$("modal").classList.add("hidden");await loadClients();renderClients()}}
async function editClient(id){const c=clientById(id);showModal(`<h2>Manage client</h2><button class="mini" id="client-knowledge-hub">Knowledge hub &amp; onboarding</button><form id="edit-client"><label>Full name<input id="ec-name" value="${esc(c.full_name)}"></label><label>Company<input id="ec-company" value="${esc(c.company_name)}"></label><label>Login email<input type="email" value="${esc(c.email)}" readonly></label><label>Email for invoices &amp; communications<input id="ec-billing-email" type="email" maxlength="254" placeholder="${esc(c.email)}" value="${esc(c.billing_email||"")}"><small class="muted">Leave blank to use the login email. This does not change sign-in or password recovery.</small></label><label>Phone<input id="ec-phone" value="${esc(c.phone)}"></label><label>Package<select id="ec-package">${["Essential","Professional","Premium"].map(x=>`<option ${x===c.package_name?"selected":""}>${x}</option>`).join("")}</select></label><label>Hours/week<input id="ec-hours" type="number" step=".5" value="${c.hours_per_week}"></label><button class="primary">Save changes</button></form><div style="margin-top:24px;border-top:1px solid #ded9d1;padding-top:20px"><h3>Private Notes (Admin only)</h3><p class="muted small">Your ongoing client notes. Never visible to clients.</p><textarea id="private-client-notes" rows="9" style="width:100%;padding:14px;border:1px solid #ded9d1;border-radius:8px;font:inherit;resize:vertical" placeholder="Client preferences, instructions and reminders..."></textarea><div style="display:flex;gap:12px;align-items:center;margin-top:10px"><button class="primary" type="button" id="save-private-client-notes">Save Notes</button><span class="muted small" id="private-notes-status">Loading...</span></div></div>`);$("client-knowledge-hub").onclick=()=>upgrades.clientHub(c);$("edit-client").onsubmit=async e=>{e.preventDefault();const r=await supabase.from("profiles").update({full_name:$("ec-name").value,company_name:$("ec-company").value,phone:$("ec-phone").value,billing_email:$("ec-billing-email").value.trim()||null,package_name:$("ec-package").value,hours_per_week:Number($("ec-hours").value)}).eq("id",c.id).select("id").single();if(r.error||!r.data)return flash(r.error?.message||"Client settings could not be saved.");$("modal").classList.add("hidden");await loadClients();renderClients();flash("Client settings saved.",true)};const field=$("private-client-notes"),status=$("private-notes-status"),save=$("save-private-client-notes");const {data,error}=await supabase.from("client_private_notes").select("notes,updated_at").eq("client_id",id).maybeSingle();if(error){status.textContent="Unable to load notes: "+error.message;save.disabled=true}else{field.value=data?.notes||"";status.textContent=data?.updated_at?"Last saved "+new Date(data.updated_at).toLocaleString("en-AU"):"No notes saved yet"}save.onclick=async()=>{save.disabled=true;status.textContent="Saving...";const {error}=await supabase.from("client_private_notes").upsert({client_id:id,notes:field.value,updated_at:new Date().toISOString(),updated_by:session.user.id},{onConflict:"client_id"});save.disabled=false;status.textContent=error?"Save failed: "+error.message:"Saved "+new Date().toLocaleString("en-AU")};}

async function archiveClient(cid,action){if(!cfg.BETA)return archiveLiveClient(cid,action);const c=clientById(cid);if(!confirm(action==="archive"?`Archive ${c.full_name}? Their portal login will be disabled and ALL saved Password Vault credentials will be permanently deleted. Other archived records will be retained.`:`Restore ${c.full_name}?`))return;const {data,error}=await supabase.from("profiles").update({status:action==="archive"?"Archived":"Active"}).eq("client_id",cid).select("id").single();if(error||!data)return flash(data?.details||error?.message||"Client status could not be changed.");await loadClients();renderClients();flash(action==="archive"?"Client archived. Their login is disabled, other records are retained, and saved passwords have been permanently deleted.":"Client restored and login re-enabled.",true)}
async function archiveLiveClient(cid,action){const c=clientById(cid);if(!confirm(action==="archive"?`Archive ${c.full_name}? Their portal login will be disabled and ALL saved Password Vault credentials will be permanently deleted. Other archived records will be retained.`:`Restore ${c.full_name}?`))return;const signInAgain="Your admin session couldn’t be verified. Log out, sign back in and try again.";
const adminId=me?.id;
if(!adminId||me.role!=="admin")return flash(signInAgain);
try{
  const invoke=async current=>{
    if(!current?.access_token||current.user?.id!==adminId) return {error:{context:{status:401}}};
    return supabase.functions.invoke("manage-client",{
      headers:{Authorization:"Bearer "+current.access_token},
      body:{client_id:cid,action}
    });
  };
  const {data:{session:current}}=await supabase.auth.getSession();
  if(current&&current.user?.id!==adminId)return flash(signInAgain);
  let result=await invoke(current);
  if(result.error?.context?.status===401){
    const fresh=await supabase.auth.refreshSession();
    if(fresh.error||!fresh.data?.session)return flash(signInAgain);
    result=await invoke(fresh.data.session);
  }
  const status=result.error?.context?.status;
  if(status===401)return flash(signInAgain);
  if(status===403)return flash("Only administrators can archive or restore clients.");
  if(status===404)return flash("Client not found. Refresh the client list and try again.");
  if(result.error||!result.data?.success)return flash("Couldn’t confirm the change. Refresh the client list to check the status.");
}catch{
  return flash("Connection interrupted. Refresh the client list to check the status.");
}
await loadClients();renderClients();flash(action==="archive"?"Client archived. Their login is disabled, other records are retained, and saved passwords have been permanently deleted.":"Client restored and login re-enabled.",true)}
async function renderAvatar(p=me){if(!p)return;let src="";if(p.avatar_path){const s=await supabase.storage.from("avatars").createSignedUrl(p.avatar_path,3600);src=s.data?.signedUrl||""}let img=$("side-avatar");if(!img){img=document.createElement("img");img.id="side-avatar";img.className="profile-avatar";document.querySelector(".userbox")?.prepend(img)}img.src=src||"default-avatar.svg";img.alt=(p.full_name||"Profile")+" profile picture"}function renderProfile(){if(!me)return;if(cfg.BETA&&role==="admin"&&$("hoa-mfa-panel")?.hidden)setupMfaPanel(supabase).catch(()=>flash("Unable to check two-factor authentication."));$("profile-name").value=me.full_name||"";$("profile-business").value=me.company_name||"";$("profile-phone").value=me.phone||"";if(!$("avatar-upload-wrap")){$("profile-form").insertAdjacentHTML("afterbegin",`<div id="avatar-upload-wrap" class="avatar-upload"><img id="account-avatar" class="account-avatar" alt="Profile picture"><div><label>Profile picture<input id="profile-avatar-input" type="file" accept="image/jpeg,image/png,image/webp"></label><div class="small muted">JPG, PNG or WebP, up to 5 MB.</div><button id="remove-profile-avatar" type="button" class="mini">Remove photo</button></div></div>`);$("profile-avatar-input").onchange=uploadAvatar;$("remove-profile-avatar").onclick=removeAvatar}renderAccountAvatar()}async function renderAccountAvatar(){if(!$("account-avatar"))return;let src="";if(me.avatar_path){const s=await supabase.storage.from("avatars").createSignedUrl(me.avatar_path,3600);src=s.data?.signedUrl||""}$("account-avatar").src=src||"default-avatar.svg"}async function removeAvatar(){if(!me.avatar_path)return flash("You are already using the default profile picture.");if(!confirm("Remove your profile picture and return to the default image?"))return;const old=me.avatar_path;const r=await supabase.from("profiles").update({avatar_path:null}).eq("id",me.id);if(r.error)return flash(r.error.message);await supabase.storage.from("avatars").remove([old]);me={...me,avatar_path:null};await renderAvatar(me);await renderAccountAvatar();flash("Profile picture removed.",true)}async function uploadAvatar(e){const file=e.target.files?.[0];if(!file)return;if(file.size>5242880)return flash("Profile picture must be 5 MB or smaller.");const ext=(file.name.split(".").pop()||"jpg").toLowerCase(),path=`${session.user.id}/avatar-${Date.now()}.${ext}`;const up=await supabase.storage.from("avatars").upload(path,file,{contentType:file.type,upsert:false});if(up.error)return flash(up.error.message);const old=me.avatar_path;const r=await supabase.from("profiles").update({avatar_path:path}).eq("id",me.id);if(r.error){await supabase.storage.from("avatars").remove([path]);return flash(r.error.message)}if(old)await supabase.storage.from("avatars").remove([old]);me={...me,avatar_path:path};await renderAvatar(me);await renderAccountAvatar();flash("Profile picture updated.",true)}$("profile-form").onsubmit=async e=>{e.preventDefault();const r=await supabase.from("profiles").update({full_name:$("profile-name").value,company_name:$("profile-business").value,phone:$("profile-phone").value}).eq("id",me.id);if(r.error)return flash(r.error.message);me={...me,full_name:$("profile-name").value,company_name:$("profile-business").value,phone:$("profile-phone").value};$("side-name").textContent=me.full_name;flash("Profile saved.",true)};$("password-form").onsubmit=async e=>{e.preventDefault();if($("new-password").value!==$("confirm-password").value)return flash("Passwords do not match.");const r=await supabase.auth.updateUser({password:$("new-password").value});if(r.error)return flash(r.error.message);e.currentTarget.reset();flash("Password updated.",true)};
async function notifyAdmin(event_type,source_id){if(cfg.BETA)return;try{await supabase.functions.invoke("notify-admin",{body:{event_type,source_id}})}catch(e){console.warn("Admin email notification could not be sent",e)}}
async function notifyClient(event_type,source_id){if(cfg.BETA)return;try{const {data,error}=await supabase.functions.invoke("notify-client",{body:{event_type,source_id}});if(error||!data?.success)console.warn("Client email notification could not be sent",data?.error||error)}catch(e){console.warn("Client email notification could not be sent",e)}}
function setupNotificationUI(){
 $("notification-shortcut").onclick=()=>go("notifications");
 $("hoa-mark-all").onclick=markAllNotificationsRead;
 $("hoa-clear-all").onclick=clearAllNotifications;
}
async function loadNotifications(){if(role!=="admin")return;const r=await supabase.from("admin_notifications").select("*").order("created_at",{ascending:false}).limit(50);notifications=r.data||[];renderNotifications()}
function renderNotifications(){if(role!=="admin"||!$("hoa-notify-list"))return;const unread=notifications.filter(n=>!n.is_read).length;$("hoa-notify-count").textContent=unread;$("hoa-notify-count").hidden=!unread;$("hoa-notify-list").innerHTML=notifications.map(n=>`<div class="hoa-note ${n.is_read?"":"unread"}" data-note="${n.id}" data-note-type="${esc(n.event_type)}" data-note-client="${esc(n.client_id)}"><strong>${esc(n.title)}</strong><div>${esc(n.body||"")}</div><small>${new Date(n.created_at).toLocaleString("en-AU")}</small><button class="hoa-note-delete" data-note-delete="${n.id}" aria-label="Delete notification">×</button></div>`).join("")||"<div class='muted small'>No notifications yet.</div>";document.querySelectorAll("[data-note]").forEach(x=>x.onclick=async e=>{if(e.target.closest("[data-note-delete]"))return;await supabase.from("admin_notifications").update({is_read:true}).eq("id",x.dataset.note);if(x.dataset.noteType==="message"){activeChatClient=x.dataset.noteClient;go("chat")}else if(x.dataset.noteType==="task")go("tasks");await loadNotifications()});document.querySelectorAll("[data-note-delete]").forEach(b=>{b.onclick=null;b.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation()});b.addEventListener("click",async e=>{e.preventDefault();e.stopPropagation();const id=b.getAttribute("data-note-delete");const r=await supabase.from("admin_notifications").delete().eq("id",id).select("id");if(r.error)return flash("Notification could not be deleted: "+r.error.message);notifications=notifications.filter(n=>String(n.id)!==String(id));renderNotifications();flash("Notification deleted.",true)})})}
async function markAllNotificationsRead(){await supabase.from("admin_notifications").update({is_read:true}).eq("is_read",false);await loadNotifications()}async function deleteNotification(id){const r=await supabase.from("admin_notifications").delete().eq("id",id);if(r.error)return flash(r.error.message);await loadNotifications()}async function clearAllNotifications(){if(!notifications.length)return;if(!confirm("Clear all notifications? This only removes the alerts, not the original messages or tasks."))return;const ids=notifications.map(n=>n.id).filter(Boolean);if(!ids.length)return;const r=await supabase.from("admin_notifications").delete().in("id",ids).select("id");if(r.error)return flash("Notifications could not be cleared: "+r.error.message);notifications=[];renderNotifications();flash("All notifications cleared.",true)}
function subscribeRealtime(){if(channel)supabase.removeChannel(channel);channel=supabase.channel("hoa-portal-"+me.id).on("postgres_changes",{event:"*",schema:"public",table:"messages"},async()=>{await loadMessages();renderOverview()}).on("postgres_changes",{event:"*",schema:"public",table:"tasks"},async()=>{await loadTasks();if(currentSection==="tasks")renderTasks();if(currentSection==="staff-workspace")upgrades.staffWorkspace();else renderOverview()}).on("postgres_changes",{event:"*",schema:"public",table:"invoices"},async()=>{await loadInvoices();if(currentSection==="invoices")renderInvoices();renderOverview()}).on("postgres_changes",{event:"*",schema:"public",table:"files"},async()=>{await loadFiles();if(currentSection==="files")renderFiles()}).on("postgres_changes",{event:"*",schema:"public",table:"time_logs"},async()=>{await loadTime();if(currentSection==="time")renderTime();renderOverview()}).on("postgres_changes",{event:"*",schema:"public",table:"time_week_reports"},async()=>{await loadTime();if(currentSection==="time")renderTime()}).on("postgres_changes",{event:"INSERT",schema:"public",table:"admin_notifications"},async()=>{if(role==="admin")await loadNotifications()}).subscribe()}
supabase?.auth.onAuthStateChange((_event,s)=>{session=s});

const invoiceGenerator=setupInvoiceGenerator({
 $,esc,supabase,showModal,closeModal,flash,clients:activeClients,session:()=>session,
 beta:cfg.BETA===true,notifyPublished:notifyPublishedInvoice,
 reload:async()=>{await loadInvoices();renderInvoices();renderOverview();}
});
$("new-invoice-btn").onclick=()=>{if(role==="admin")invoiceGenerator.edit();};

function invoiceActions(invoice,readOnly){
 const preview=(invoice.generated||invoice.pdf_path||invoice.pdf_url)
   ? `<button class="mini" data-invoice-preview="${invoice.id}">Preview</button><button class="mini" data-invoice-download="${invoice.id}">Download PDF</button>`:"";
 if(role!=="admin"||readOnly)return preview;
 if(invoice.status==="Draft")return preview+`<button class="mini" data-draft-edit="${invoice.id}">Edit</button><button class="mini" data-draft-duplicate="${invoice.id}">Duplicate</button><button class="mini" data-draft-publish="${invoice.id}">${cfg.BETA===true?"Publish test invoice":"Publish invoice"}</button><button class="mini danger" data-invoice-delete="${invoice.id}">Delete draft</button>`;
 return preview+`<button class="mini" data-invoice-dates="${invoice.id}">Edit dates</button><button class="mini" data-invoice-status="${invoice.id}">Change status</button>${invoice.status!=="Paid"?`<button class="mini" data-invoice-resend="${invoice.id}">Resend Invoice</button>`:""}<button class="mini danger" data-invoice-delete="${invoice.id}">Delete</button>`;
}

const upgrades=setupUpgrades({
 $,esc,supabase,showModal,closeModal,flash,go,money:fmtMoney,
 markSidebarThread,
 markStaffWorkspaceViewed:()=>{if(currentSection==="staff-workspace")renderSidebarBadges("staff-workspace");},
 chatClients:()=>clients,
 chatSenderName:id=>identityFor(id)?.full_name,
 refreshChatUnread:async()=>{await loadMessages();renderOverview();},
 data:()=>({role,me,currentSection,clients:activeClients(),tasks,timeLogs,timeReports,files,invoices}),
 weekStart:()=>isoDate(monday()),weekEnd,
 reloadClients:async()=>{await loadClients();renderClients();},
 reloadTasks:loadTasks,reloadTime:loadTime,downloadTimeReport:downloadReport,
 quick:(type,id)=>{
   if(type==="password"){activeVaultClient=id;return go("passwords");}
   if(type==="task")return openTask(id||"");
   if(type==="time")return $("new-time-btn").click();
   if(type==="file")return previewStoredFile(id);
   if(type==="invoice")return previewInvoice(id);
 }
});
$("time-client-filter").onchange=renderTime;
if(!handlingRecovery)boot();
