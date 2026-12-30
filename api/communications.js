// Inline renderer for the standalone serverless function. Keep in sync with letter.mjs.
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const personalise=(s,name)=>s.replaceAll('[Name]',()=>name?.trim().split(/\s+/)[0]||'there')
function letter(message,logo='https://haus-of-assistants.vercel.app/haus-of-assistants-logo.png'){
 return `<div style="max-width:560px;margin:auto;background:white;color:#392b25;padding:26px 9%;font:15px/1.65 Arial,sans-serif;overflow-wrap:anywhere"><div style="text-align:center;border-bottom:1px solid #e9dfd5;padding-bottom:17px"><img width="102" alt="Haus of Assistants" src="${logo}"></div><div style="padding:20px 0">${esc(message).replaceAll('\n','<br>')}</div><div style="border-top:1px solid #e9dfd5;text-align:center;padding-top:18px;font-size:10px;letter-spacing:3px">HAUS OF ASSISTANTS</div></div>`
}
const base='https://qitbfjlsebdkejsnzcap.supabase.co'
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const env=process.env
 if(req.method!=='POST'||env.VERCEL_ENV!=='production'||env.HOA_COMMUNICATIONS==='disabled')
  return res.status(403).json({error:'Live communications are disabled.'})
 const key=env.SUPABASE_SERVICE_ROLE_KEY
 try{
  if(!key||!/^Bearer [^ ]+$/.test(req.headers.authorization||''))fail(401,'Please sign in.')
  const auth=await fetch(base+'/auth/v1/user',{headers:{apikey:key,Authorization:req.headers.authorization}})
  if(!auth.ok)fail(401,'Please sign in.')
  const user=await auth.json()
  if(!uuid.test(user.id))fail(403,'Access denied.')
  async function db(path,method='GET',body){
   const r=await fetch(base+'/rest/v1/'+path,{method,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(body)})
   if(!r.ok)fail(409,'Could not save. Reload history before retrying.')
   return r.json()
  }
  const [admin]=await db('profiles?id=eq.'+user.id+'&role=eq.admin&status=eq.Active&select=full_name')
  if(!admin)fail(403,'Administrator access required.')
  const table='hoa_communications',mine=table+'?owner_id=eq.'+user.id
  const {action,doc,id}=req.body||{}
  async function clients(){
   const rows=await db('profiles?role=eq.client&status=eq.Active&select=id,full_name,email,billing_email&order=full_name')
   return rows.map(p=>({id:p.id,name:p.full_name||'there',email:(p.billing_email?.trim()||p.email?.trim()||'').toLowerCase()})).filter(p=>p.email)
  }
  if(action==='load')return res.json({delivery:env.HOA_MAIL_DELIVERY==='enabled'&&!!env.RESEND_API_KEY,people:await clients(),docs:(await db(mine+'&select=doc&order=updated.desc')).map(x=>x.doc)})
  if(!['load','save','test','send','cancel'].includes(action))fail(400,'Unknown action.')
  if(action!=='save'&&(!env.RESEND_API_KEY||env.HOA_MAIL_DELIVERY!=='enabled'))fail(403,'Email delivery is locked.')
  const target=action==='cancel'?id:doc?.id
  if(typeof target!=='string'||!uuid.test(target))fail(400,'Invalid draft.')
  const path=mine+'&id=eq.'+target
  const [existing]=await db(path+'&select=doc')
  const stamp=()=>new Date().toISOString()
  async function update(d,expected){
   const updated=stamp()
   const rows=await db(path+'&doc->>state=eq.'+expected,'PATCH',{doc:d,updated})
   if(rows.length!==1)fail(409,'Status changed. Reload before continuing.')
  }
  async function provider(endpoint,body,k){
   const resp=await fetch('https://api.resend.com/emails'+endpoint,{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':k},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)})
   if(!resp.ok)throw Error('Provider declined request')
   return resp.json()
  }
  if(action==='cancel'){
   const d=existing?.doc
   if(d?.state!=='scheduled')fail(409,'No active schedule.')
   for(const r of d.results.filter(x=>x.status==='scheduled')){
    try{await provider('/'+encodeURIComponent(r.providerId)+'/cancel',{},'cancel-'+r.providerId);r.status='cancelled'}
    catch{r.status='Cancellation unconfirmed. Check Resend.'}
   }
   d.state=d.results.every(x=>x.status==='cancelled')?'cancelled':'check provider'
   await update(d,'scheduled');return res.json({doc:d})
  }
  const {subject,body,ids,when}=doc
  if(typeof subject!=='string'||subject.length>180||/[\r\n]/.test(subject)||typeof body!=='string'||body.length>12000||!Array.isArray(ids)||ids.length>50||ids.some(v=>!uuid.test(v))||typeof when!=='string'||when.length>16)fail(400,'Check email fields and recipients.')
  const d={id:target,subject,body,ids,when,state:'draft',updated:stamp()}
  if(action==='save'){
   if(existing)await update(d,'draft')
   else await db(table,'POST',{owner_id:user.id,id:target,doc:d})
   return res.json({doc:d})
  }
  if(!['test','send'].includes(action)||!subject.trim()||!body.trim())fail(400,'Incomplete message.')
  const test=action==='test'
  const sendAt=!test&&when?Date.parse(when+':00+10:00'):null
  if(sendAt!==null&&!(sendAt>Date.now()+60000&&sendAt<=Date.now()+2592000000))fail(400,'Invalid schedule.')
  const people=test?[{name:admin.full_name,email:user.email,id:user.id}]:(await clients()).filter(c=>ids.includes(c.id))
  if(!people.length||(!test&&people.length!==ids.length)||new Set(people.map(p=>p.email)).size!==people.length)fail(409,'Review active clients and duplicate email addresses.')
  if(test){d.id=crypto.randomUUID();d.ids=[];d.when=''}
  d.results=people.map(p=>({name:p.name,email:p.email,status:'pending'}))
  d.state='processing'
  if(test)await db(table,'POST',{owner_id:user.id,id:d.id,doc:d})
  else{
   if(!existing||existing.doc.state!=='draft'||['subject','body','when','ids'].some(k=>JSON.stringify(existing.doc[k])!==JSON.stringify(d[k])))fail(409,'Reload and review this draft.')
   await update(d,'draft')
  }
  for(const [i,p] of people.entries()){
   const text=personalise(body,p.name),result=d.results[i]
   try{
    const sent=await provider('',{from:'Haus of Assistants <notifications@hausofassistants.com.au>',reply_to:'hausofassistants@gmail.com',to:[p.email],subject:(test?'[Test] ':'')+personalise(subject,p.name),text,html:letter(text),...(sendAt?{scheduled_at:new Date(sendAt).toISOString()}:{})},d.id+'-'+p.id)
    if(!sent.id)throw Error()
    result.providerId=sent.id;result.status=sendAt?'scheduled':'accepted'
   }catch{result.status='Unconfirmed. Check Resend before retrying.'}
   await db(mine+'&id=eq.'+d.id,'PATCH',{doc:d,updated:stamp()})
  }
  d.state=d.results.some(r=>r.status==='scheduled')?'scheduled':d.results.some(r=>!r.providerId)?'check provider':test?'test':'submitted'
  await db(mine+'&id=eq.'+d.id,'PATCH',{doc:d,updated:stamp()})
  if(test&&d.state!=='test')fail(502,'Test unconfirmed. Check Resend.')
  return res.json({doc:d})
 }catch(e){return res.status(e.status||500).json({error:e.status?e.message:'Request interrupted. Check history before retrying.'})}
}
