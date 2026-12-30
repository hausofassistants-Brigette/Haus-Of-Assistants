import assert from 'node:assert/strict'
import send,{deliver} from './api/send-invoice.js'
import markPaid from './api/mark-invoice-paid.js'
import resend from './api/send-status-email.js'
import history from './api/email-history.js'
Object.assign(process.env,{VERCEL_ENV:'production',SUPABASE_SERVICE_ROLE_KEY:'mock',RESEND_API_KEY:'mock'})
const id='00000000-0000-4000-8000-000000000001', client='00000000-0000-4000-8000-000000000002'
const invoice={id,client_id:client,invoice_number:'TEST',amount:100,amount_paid:0,due_date:'2000-01-01',status:'Outstanding',pdf_path:'test.pdf'}
let profile,mail=[],logs=[],isAdmin=true
global.fetch=async(url,options={})=>{
 const body=options.body&&JSON.parse(options.body)
 if(url.includes('api.resend.com')){mail.push(body);return Response.json({id:'mock-resend'})}
 if(url.includes('/auth/v1/user'))return Response.json({id:'admin'})
 if(url.includes('/storage/v1/'))return new Response('mock PDF')
 if(url.includes('profiles')&&url.includes('role=eq.admin'))return Response.json(isAdmin?[{id:'admin'}]:[])
 if(url.includes('profiles'))return Response.json([profile])
 if(url.includes('invoices?'))return Response.json([invoice])
 if(url.includes('invoice_email_deliveries')||url.includes('invoice_manual_email_log')){
  if(options.method==='POST'){logs.push(body);return Response.json([{id:'log'}])}
  if(options.method==='PATCH')return Response.json([])
  if(url.includes('order=created_at'))return Response.json([{invoice_id:id,kind:'initial',recipient_email:'old@example.invalid',status:'sent',created_at:'2020-01-01'}])
  return Response.json([])
 }
 throw Error('Unexpected URL in mock: '+url)
}
async function call(handler,method='POST',body={invoiceId:id,kind:'resend'}){
 let status=200,result
 await handler({method,headers:{authorization:'Bearer mock'},body},{status(n){status=n;return this},json(v){result=v;return v}})
 return {status,result}
}
for(const billing_email of ['billing@example.invalid',null,'']){
 profile={id:client,client_id:client,email:'login@example.invalid',billing_email,full_name:'Test User'}
 mail=[];logs=[]
 assert.equal((await call(send)).status,200)
 assert.equal((await deliver(id,'overdue')).sent,true)
 assert.equal((await call(markPaid)).result.emailSent,true)
 assert.equal((await call(resend)).result.sent,true)
 assert.equal(mail.length,4)
 const expected=billing_email||profile.email
 for(const message of mail)assert.deepEqual(message.to,[expected])
 for(const log of logs)assert.equal(log.recipient_email,expected)
 assert.equal(profile.email,'login@example.invalid')
}
const h=await call(history,'GET')
assert.equal(h.status,200)
assert(h.result.emails.every(e=>e.to==='old@example.invalid'))
isAdmin=false
assert.equal((await call(send)).status,403)
assert.equal((await call(markPaid)).status,403)
assert.equal((await call(resend)).status,403)
console.log('Invoice routing, fallback, historical recipient, and admin access mock checks passed')
