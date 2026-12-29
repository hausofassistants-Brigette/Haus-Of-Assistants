const crypto=require('node:crypto');
const BASE='https://pwbrreezfrjiprdolxfv.supabase.co/rest/v1';
const expected='2fc39a7b6b4eb59cf0d67b5a226d2b9385b973f6bd64f03028438e19f382802a';
const enabled=()=>process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='hoa-shop-beta'&&process.env.HOA_SHOP_PREVIEW_TOKEN&&process.env.HOA_SHOP_PREVIEW_ANON;
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed.'});
 if(!enabled())return res.status(503).json({error:'Free download preview unavailable.'});
 if(!req.headers.host?.endsWith('.vercel.app')||req.headers.origin!=='https://'+req.headers.host)return res.status(403).json({error:'Invalid origin.'});
 try{
  const b=typeof req.body==='string'?JSON.parse(req.body):req.body||{},name=typeof b.name==='string'?b.name.trim():'',email=typeof b.email==='string'?b.email.trim().toLowerCase():'';
  if(!name||name.length>80||email.length>254||!/^[^\s@]+@example\.(com|org|net)$/.test(email)||b.australia!==true||typeof b.marketing!=='boolean')return res.status(400).json({error:'Use a test name, an email ending in @example.com, @example.org or @example.net, and confirm Australia.'});
  if(b.website) return res.status(400).json({error:'Invalid request.'});
  const headers={'apikey':process.env.HOA_SHOP_PREVIEW_ANON,'x-hoa-shop-token':process.env.HOA_SHOP_PREVIEW_TOKEN,'Content-Type':'application/json'};
  const file=await fetch(BASE+'/hoa_shop_free_pdf_parts?select=part,content&order=part.asc',{headers});
  if(!file.ok)throw Error('File unavailable');
  const parts=await file.json();
  if(parts.length!==18||parts.some((p,i)=>p.part!==i||typeof p.content!=='string'||!/^\\x[0-9a-f]+$/i.test(p.content)))throw Error('Missing file parts');
  const pdf=Buffer.concat(parts.map(p=>Buffer.from(p.content.slice(2),'hex')));
  if(crypto.createHash('sha256').update(pdf).digest('hex')!==expected)throw Error('File integrity error');
  const log=await fetch(BASE+'/hoa_shop_free_download_events',{method:'POST',headers:{...headers,Prefer:'return=minimal'},body:JSON.stringify({first_name:name,email,sku:'C30',australia_confirmed:true,marketing_opt_in:b.marketing,consent_version:'preview-2026-12-29',request_id:crypto.randomUUID()})});
  if(!log.ok)throw Error('Record unavailable');
  res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="Whats-for-Dinner-7-Easy-Dinner-Recipes.pdf"');
  return res.status(200).send(pdf);
 }catch(e){return res.status(502).json({error:'The test download could not be prepared. Please try again. No payment or email was sent.'})}
};
