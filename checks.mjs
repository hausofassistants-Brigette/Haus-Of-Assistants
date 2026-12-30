import handler from './api/communications.js'
import assert from 'node:assert/strict'
let actor='admin', row, mail=[]
let a=crypto.randomUUID(),b=crypto.randomUUID()
const clients=[{id:a,email:'a@example.invalid',billing_email:'billing-a@example.invalid',full_name:'Alex Green'},{id:b,email:'b@example.invalid',full_name:'Sam Hill'}]
global.fetch=async(url,opt)=>{
 let data=opt.body&&JSON.parse(opt.body)
 if(url.includes('api.resend.com')){mail.push(data);return Response.json({id:crypto.randomUUID()})}
 if(url.includes('auth/v1'))return Response.json({id:crypto.randomUUID(),email:'owner@example.invalid'})
 if(url.includes('profiles'))return Response.json(url.includes('eq.admin')?(actor==='admin'?[{full_name:'Owner'}]:[]):clients)
 if(data)row=data
 return Response.json(row?[row]:[])
}
const doc={id:crypto.randomUUID(),subject:'News',body:'Hi [Name]',ids:[a,b],when:new Date(Date.now()+86400000).toISOString().slice(0,16)}
async function call(action,expected=200){
 let status=200,resp
 await handler({headers:{authorization:'Bearer mock'},method:'POST',body:{action,doc,id:doc.id}},{setHeader(){},status(n){status=n;return this},json(v){resp=v}})
 assert.equal(status,expected,JSON.stringify(resp))
 return resp
}
Object.assign(process.env,{VERCEL_ENV:'preview',SUPABASE_SERVICE_ROLE_KEY:'mock',RESEND_API_KEY:'mock',HOA_COMMUNICATIONS:'enabled',HOA_MAIL_DELIVERY:'enabled'})
await call('send',403)
process.env.VERCEL_ENV='production'
actor='staff';await call('load',403);actor='client';await call('send',403);actor='admin'
process.env.HOA_MAIL_DELIVERY='off';await call('save');await call('send',403)
assert.equal(mail.length,0)
process.env.HOA_MAIL_DELIVERY='enabled'
await call('test');assert.deepEqual(mail[0].to,['owner@example.invalid'])
row=null;await call('save');await call('send')
assert.deepEqual(mail.slice(1).map(x=>x.to),clients.map(c=>[c.billing_email||c.email]))
assert.equal(mail[1].text,'Hi Alex');assert.equal(mail[2].text,'Hi Sam')
assert(mail[2].scheduled_at);await call('send',409);await call('cancel')
assert.equal(row.doc.state,'cancelled');console.log('Mock server checks passed')
