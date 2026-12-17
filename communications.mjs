import {initial,esc,letter,personalise} from './letter.mjs'
const offline=false
const $=id=>document.getElementById(id)
let adminEmail=''
let delivery=false, demo=true, auth, key, people=[], docs=[], current, dirty=false, busy=false, logo='./haus-of-assistants-logo.png'
const uid=()=>crypto.randomUUID()
const say=t=>{$('status').textContent=t;$('feedback').textContent=t}
async function api(action,data={}){
 const token=(await auth.auth.getSession()).data.session?.access_token
 if(!token)throw Error('Please sign in again.')
 const r=await fetch('/api/communications',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,...data})})
 const result=await r.json()
 if(!r.ok)throw Error(result.error||'Could not save. Please check history before retrying.')
 return result
}
const fresh=()=>({id:uid(),subject:'',body:'',ids:[],when:'',state:'draft'})
const time=d=>new Date(d).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium',timeStyle:'short'})+' AEST'
function storeDocs(next){
 if(demo)localStorage.setItem(key,JSON.stringify(next))
 docs=next
}
function commit(doc){storeDocs([doc,...docs.filter(x=>x.id!==doc.id)])}
function read(){
 return {...current,subject:$('subject').value.trim(),body:$('body').value,ids:[...$('people').querySelectorAll(':checked')].map(x=>x.value),when:$('when').value}
}
function preview(){
 const d=read(), name=people.find(p=>p.id===$('sample').value)?.name||'Alex'
 $('heading').textContent=personalise(d.subject,name)
 $('paper').innerHTML=letter(personalise(d.body,name),logo)
 $('count').textContent=d.ids.length+' selected'
 $('all').checked=!!people.length&&d.ids.length===people.length
 $('all').indeterminate=!!d.ids.length&&d.ids.length<people.length
 if(demo||delivery)$('review').textContent='Send now'
}
function openDraft(d){
 current=d;dirty=false
 for(const k of ['subject','body','when'])$(k).value=d[k]||''
 $('people').innerHTML=people.map(p=>'<label><input type="checkbox" value="'+esc(p.id)+'" '+(d.ids.includes(p.id)?'checked':'')+'> '+esc(p.name)+'</label>').join('')
 $('sample').value=d.ids.find(id=>people.some(p=>p.id===id))||people[0]?.id||''
 view('compose');preview();say('Draft • No delivery scheduled')
}
function question(title,msg,label,action){
 $('title').textContent=title;$('msg').textContent=msg;$('ok').textContent=label;$('ok').hidden=!action
 $('ok').onclick=async()=>{$('confirm').close();await run(action)}
 $('confirm').showModal()
}
$('close').onclick=()=>$('confirm').close()
async function run(fn){
 if(busy)return
 busy=true;$('app').inert=true
 try{await fn()}catch(e){say(e.message)}finally{busy=false;$('app').inert=false}
}
async function save(){
 if(!dirty)return
 const doc={...read(),updated:new Date().toISOString()}
 if(!demo)await api('save',{doc})
 commit(doc);current=doc;dirty=false;say('Draft saved')
}
async function dispatch(d,test){
 if(test){const result=await api('test',{doc:{...d,ids:[],when:''}});if(result.doc)commit(result.doc);say('Test submitted to your admin inbox only.');return}
 if(!demo){
  const result=await api('send',{doc:d})
  commit(result.doc)
 }else commit({...d,state:d.when?'scheduled':'simulated',updated:new Date().toISOString(),results:people.filter(p=>d.ids.includes(p.id)).map(p=>({name:p.name,status:d.when?'Simulated schedule':'Simulated only'}))})
 openDraft(fresh());view(d.when?'scheduled':'history')
 say(demo?'Simulation saved. No email will leave this device.':'Review individual recipient statuses below.')
}
async function review(test,schedule=false){
 const d=read()
 if(!d.subject||!d.body.trim())throw Error('Add a subject and message first.')
 if(!demo&&!delivery){
  await save()
  const names=people.filter(p=>d.ids.includes(p.id)).map(p=>p.name+' <'+p.email+'>')
  question('Draft review',d.subject+'\n\n'+(names.join('\n')||'No recipients selected')+'\n\nSending and scheduling are locked.','',null)
  return
 }
 if(!test&&!d.ids.length)throw Error('Select at least one recipient first.')
 if(schedule&&!d.when){$('when').focus();throw Error('Choose a date and time to schedule your email.')}
 const override=!test&&!schedule&&!!d.when
 if(!test&&!schedule)d.when=''
 const t=Date.parse(d.when+':00+10:00')
 if(!test&&d.when&&!(t>Date.now()+60000&&t<=Date.now()+30*86400000))throw Error('Choose a Brisbane time between 1 minute and 30 days from now.')

 const names=people.filter(p=>d.ids.includes(p.id)).map(p=>p.name+' <'+p.email+'>').join('\n')
 const title=test?'Admin test':d.when?'Review schedule':'Send now?'
 const details=test?'Only to your admin inbox'+(adminEmail?' ('+adminEmail+')':'')+'\nNo clients will receive this test. It sends immediately and leaves your draft in place.':(d.when?time(t):override?'Send immediately instead of the date entered.':'Send immediately.')+'\nOne private email per recipient\n'+names
 question(title,d.subject+'\n\n'+details+(demo?'\n\nPreview only. No emails will be sent.':''),demo?(test?'Close preview':'Simulate only'):(test?'Send test to me':d.when?'Confirm schedule':'Confirm send'),demo&&test?null:async()=>{
  if(!test){
   if(override){$('when').value='';dirty=true}
   await save()
  }
  await dispatch(d,test)
 })
}
let invoices=[],historyNotice='',revision=0
async function refreshHistory(){
 const request=++revision
 historyNotice='Loading history…'
 renderHistory()
 try{
  if(offline){
   invoices=['Invoice sent','Payment confirmation','Overdue reminder'].map((kind,i)=>({
    subject:'DEMO 00'+(i+1)+' · '+kind,client:people[i].name,to:people[i].email,
    created_at:new Date(Date.now()-(i+1)*86400000).toISOString(),status:'Simulated',body:'Sample invoice activity only. No email was sent.'
   }))
  }else if(demo){
   const {data,error}=await auth.from('simulated_email').select('*').order('created_at',{ascending:false}).limit(100)
   if(error)throw error
   invoices=data.map(row=>({...row,to:row.recipient}))
  }else{
   const token=(await auth.auth.getSession()).data.session?.access_token
   if(!token)throw Error()
   const r=await fetch('/api/email-history',{headers:{Authorization:'Bearer '+token},cache:'no-store'})
   if(!r.ok)throw Error()
   const data=await r.json()
   if(request!==revision)return
   invoices=data.emails
  }
  historyNotice=offline?'Sample records only. No emails were sent.':'Includes up to 100 recent invoice emails. All times are Brisbane time.'
 }catch{historyNotice='Invoice history unavailable. Try Refresh again.'}
 if(request===revision&&!$('tools').hidden)renderHistory()
}
function renderHistory(){
 if($('tools').hidden)return
 const rows=invoices.map(r=>({kind:'Invoices',subject:r.subject||'Invoice email',status:r.status||'Unknown',at:r.created_at,
  who:[r.client,r.to].filter(Boolean).join(' · '),body:[r.invoice_number,r.body,r.error].filter(Boolean).join('\n')}))
 for(const d of docs.filter(d=>d.state!=='draft')){
  const kind=d.state==='test'?'Tests':'Announcements'
  for(const r of d.results?.length?d.results:[{name:'',status:d.state}]){
   rows.push({kind,subject:personalise(d.subject,r.name),who:[r.name,r.email].filter(Boolean).join(' · '),
   status:r.status||d.state,at:d.updated,body:(d.when?'Scheduled for '+d.when.replace('T',' ')+' AEST\n\n':'')+personalise(d.body,r.name)})
  }
 }
 const q=$('search').value.toLowerCase().trim(),type=$('type').value
 const visible=rows.filter(x=>(!type||x.kind===type)&&[x.subject,x.who,x.status,x.kind].join(' ').toLowerCase().includes(q))
 visible.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
 $('info').textContent=historyNotice
 $('list').replaceChildren()
 if(!visible.length)$('list').textContent='No matching emails.'
 for(const r of visible){
  const el=document.createElement('div');el.className='row item'
  const date=r.at?time(r.at):'Date unavailable'
  el.innerHTML='<div><small>'+esc(r.kind)+' · '+esc(date)+'</small><br><strong>'+esc(r.subject)+'</strong><br>'+esc(r.who)+'</div><button>View details</button>'
  const button=el.querySelector('button')
  button.textContent=(r.status||'Unknown')+'  ›'
  button.setAttribute('aria-label','View details for '+r.subject+' · '+r.status)
  button.onclick=()=>question(r.subject,[date,r.who,r.status,r.body].filter(Boolean).join('\n\n'),'',null)
  $('list').append(el)
 }
}
$('search').oninput=renderHistory
$('type').onchange=renderHistory
$('refresh').onclick=()=>run(async()=>{
 if(!demo){const data=await api('load');docs=data.docs}
 await refreshHistory()
})

function view(tab){
 if(tab!=='compose')say('')
 for(const id of ['compose','drafts','scheduled','history'])$(id).classList.toggle('on',tab===id)
 $('list').hidden=tab==='compose';$('editor').hidden=tab!=='compose'
 $('tools').hidden=tab!=='history'
 if(tab==='history'){refreshHistory();return}
 if(tab==='compose')return
 const entries=docs.filter(d=>tab==='drafts'?d.state==='draft':tab==='scheduled'?d.state==='scheduled':d.state!=='draft')
 $('list').replaceChildren()
 if(!entries.length)$('list').textContent='No '+(tab==='history'?'email activity':tab==='drafts'?'saved drafts':'scheduled emails')+' yet.'
 for(const d of entries){
  const el=document.createElement('div');el.className='row item'
  const detail=(d.results||[]).map(r=>r.name+' · '+r.status).join(', ')
  el.innerHTML='<div><strong>'+esc(d.subject||'Untitled')+'</strong><br><small>'+esc([d.state,d.when?d.when.replace('T',' ')+' AEST':d.updated?time(d.updated):'',detail].filter(Boolean).join(' · '))+'</small></div>'
  function button(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=fn;el.append(b)}
  if(d.state==='draft')button('Edit',()=>openDraft(d))
  else button('View',()=>question(d.subject,d.body+'\n\n'+detail,'',null))
  if(d.state==='scheduled')button('Cancel schedule',()=>question('Cancel schedule?',d.subject,'Confirm cancellation',async()=>{
    commit(demo?{...d,state:'cancelled',results:[]}:(await api('cancel',{id:d.id})).doc)
    view('history');say('Check the updated status below.')
  }))
  $('list').append(el)
 }
}
async function start(){
 if(!offline){
  const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')
  const cfg=window.HOA_CONFIG
  auth=createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY)
  const {data:{user}}=await auth.auth.getUser()
  if(!user)throw Error('Sign in to the portal as an administrator to continue.')
  const {data:p}=await auth.from('profiles').select('role,status').eq('id',user.id).single()
  if(p?.role!=='admin'||p.status!=='Active')throw Error('Administrator access required.')
  auth.auth.onAuthStateChange((_,s)=>{if(s?.user.id!==user.id)location.replace('/portal')})
  adminEmail=user.email||''
  key='hoa-preview-v1-'+user.id
  if(!cfg.BETA){
   const data=await api('load');people=data.people;docs=data.docs;delivery=data.delivery===true;demo=false;logo=undefined
  }
 }else{$('back').remove();key='hoa-offline-v1'}
 if(demo){
  people=['Alex Green','Sam Riley','Mia Rose','Charlie Lee'].map((name,i)=>({name,id:String(i),email:'sample'+i+'@example.invalid'}))
  docs=JSON.parse(localStorage.getItem(key)||'null')||[{...fresh(),...initial}]
  $('banner').textContent='Private preview  •  Sample clients only. Drafts stay in this browser. Tests and schedules are simulations and cannot send email.'
 }else{
  $('banner').textContent='Admin only  •  Times are Brisbane time. Each client receives a separate email.'
  if(delivery)$('test').textContent='Review test'
  else{
   $('banner').textContent='Admin only  •  Drafts and previews only. Sending and scheduling are locked. Invoice emails are unchanged.'
   $('when').hidden=true
   document.querySelector('label[for=when]').hidden=true
   $('test').hidden=true
   $('review').textContent='Review draft'
  }
 }
 $('sample').innerHTML=people.map(p=>'<option value="'+esc(p.id)+'">Preview as '+esc(p.name.split(' ')[0])+'</option>').join('')
 $('sample').onchange=preview
 $('editor').oninput=e=>{
  if(e.target===$('sample'))return
  if(e.target===$('all'))for(const x of $('people').querySelectorAll('input'))x.checked=e.target.checked
  if(e.target.closest('#people')&&e.target.checked)$('sample').value=e.target.value
  dirty=true;preview();say('Unsaved changes')
 }
 $('name').onclick=()=>{let b=$('body');b.setRangeText('[Name]',b.selectionStart,b.selectionEnd,'end');b.focus();b.dispatchEvent(new Event('input',{bubbles:true}))}
 $('save').onclick=()=>run(async()=>{dirty=true;await save()})
 $('new').onclick=()=>run(async()=>{await save();openDraft(fresh())})
 for(const id of ['compose','drafts','scheduled','history'])$(id).onclick=()=>run(async()=>{await save();view(id)})
 if(demo||delivery){
  const schedule=document.createElement('button')
  schedule.id='schedule';schedule.type='button';schedule.textContent='Schedule'
  schedule.onclick=()=>run(()=>review(false,true))
  $('review').before(schedule)
  $('actions').style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr))'
  $('when').previousElementSibling.textContent='Schedule date and time (Brisbane) · Optional'
 }
 $('review').onclick=()=>run(()=>review(false))
 $('test').onclick=()=>run(()=>review(true))
 window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
 window.addEventListener('pageshow',e=>{if(e.persisted&&!offline)location.reload()})
 $('app').hidden=false
 openDraft(docs.find(d=>d.state==='draft')||fresh())
}
start().catch(e=>say(e.message))
