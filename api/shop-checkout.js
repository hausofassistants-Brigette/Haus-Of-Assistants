const crypto = require('node:crypto');
const manifest={"N01":{"bytes":131127,"sha256":"17445dcc6f9a67df5f479a944b4d0db6e4de2279d0e121cc5eabe23d38546e66","parts":2},"N02":{"bytes":147229,"sha256":"e47925c5c70cf9f765e83b0f72a9d9b0ec28fe243171e1abab8ebfbe29de22ec","parts":2},"N03":{"bytes":98176,"sha256":"3ba305384cb1902c27712dd2556ccdbfe75157d846b170f824c27cb347d10a88","parts":2},"N04":{"bytes":90824,"sha256":"30c6e82c92a2833923799ba3b664afd3f3228d2616dcd4162a07f838b5e7259f","parts":1},"N05":{"bytes":137350,"sha256":"21db125ff3cb14ef5035b14437a6c821489c85cc104a8dcfdf60cb457b877c08","parts":2},"N06":{"bytes":130213,"sha256":"9e1d0b4754a22c3795166b590fa70abf6291ea3d153f754006b3f42cd6af38f0","parts":2},"N07":{"bytes":89843,"sha256":"8147f04c60445f480859f14f9d333dc9cbb9352a82d74a92ddf6672aee85beb3","parts":1},"N08":{"bytes":116521,"sha256":"4540439c116759619523b76cfc95dfb939ad1d9e963ca3469dca69e5c626892f","parts":2},"N09":{"bytes":68296,"sha256":"80b099684f61be4cc7a018c55afcd107efa7d767af93b65b3b2bb5887b99a573","parts":1},"N10":{"bytes":68692,"sha256":"f4c45adbf84e5a358b87b7f68cae9c3a1d007c157b315a79386709069ca9cb33","parts":1},"N11":{"bytes":69090,"sha256":"53e9526d367a74c71bfe61967bc805632b7e586bc0aa99a36ce4c34888e8f267","parts":1},"N12":{"bytes":69100,"sha256":"c897542c9cb400aaa853956fd261c5ec506a323cfb817df31e0f7cecb6db1d7b","parts":1},"N13":{"bytes":68742,"sha256":"200a487d4b48a5fa7c3c5156ac591b898d1d475d4cf0c8872bd3fb9c3255ed47","parts":1},"N14":{"bytes":68771,"sha256":"f28b60d3925b0442e6437ff8025cd07117a003b0492cf8dc5e0b52166611b018","parts":1},"N15":{"bytes":68711,"sha256":"8ffffd85889c496917a3033cf3ff27db82a20695f2710b76e1f6d05aa094e7fc","parts":1},"N16":{"bytes":230034,"sha256":"08f8f36187f5ab3c91283f58929db7a3b1466b72fdfee35a7517af671856bcbd","parts":3},"N17":{"bytes":230473,"sha256":"532ca1ae181fe313ba63f03b50b3f848615cf95ba791bf17a205f9cb4814b49c","parts":3},"N18":{"bytes":230471,"sha256":"96e2e735d1293be143b3fb917ec37aac6c559a29649eafe3ba6b716dc4c9028f","parts":3},"N19":{"bytes":230425,"sha256":"2d8b6f35563a17b6a5d5dfad81b7918b970d95d16d3a7b5dbce31ccca538da9a","parts":3},"N20":{"bytes":230248,"sha256":"17cf34318bc3c5eaa649ccf26daa1abd52f6806320a1988670fbd73c69c3589d","parts":3},"N21":{"bytes":230261,"sha256":"d0ff0aa72da598b9bdc6c0202bb02d56e6648c0f552c1ed8c046bb77484fc9b1","parts":3},"N22":{"bytes":230342,"sha256":"cc6069ce5d129874f2623912d800861a4b825f0d81fe1f682ea1b1af1361bc74","parts":3},"S01":{"bytes":161461,"sha256":"78e144bd5aac504dd41d1a8f0e72e8f3586a954d759f34b738803120bc746209","parts":2},"S02":{"bytes":169283,"sha256":"011372df498c987a7c5f0ad77959658d19f5300c71761ecfb397d8d0b814e160","parts":2},"S03":{"bytes":128026,"sha256":"0ccb1ce80b06c73abfd9dc0023031494dcd4aff9e530d635aa124295bb75a2e4","parts":2},"S04":{"bytes":112873,"sha256":"e55d76684faf0001ba233862b9a54a2f0508c4f6324016bc48edc1fd7dbea99d","parts":2},"S05":{"bytes":158853,"sha256":"524945e15a5f51b7bf9642e976b08587421c36d1c42647032a54b2ae24fe9871","parts":2},"S06":{"bytes":152841,"sha256":"2d1679edc64963338d288b0a05b3e1d83b3e2f8fbdc17a009bacd6ad4da51c62","parts":2},"S07":{"bytes":111495,"sha256":"1ca2b64f26fa10502b10a4f3a4b7895bacedb5662cf0b01f7dc71533108b64b5","parts":2},"S08":{"bytes":138035,"sha256":"342a47603f8157d24479365a80d2ab93ed6a11f9f9727e8891969f658a3f20ac","parts":2},"S09":{"bytes":90359,"sha256":"20bcf5ff33437b6cb9fe17a82b2760a39d5fcb30268e4c14d0d8a814e6004bd8","parts":1},"S10":{"bytes":98846,"sha256":"fb343c2dbfd65988e7929337b98fe1e133b0fd52a7f997d6dd5b1c1b79b3c65e","parts":2},"S11":{"bytes":99796,"sha256":"639130b72b9152bb411f086882d5375b291d5d26bf856fec900e6cf68de35d5d","parts":2},"S12":{"bytes":91331,"sha256":"367bf5105a2a817ebfafe16874f1727f8d5b2778732d22364697edcd75f787f5","parts":1},"S13":{"bytes":90806,"sha256":"903ff7bdd535a32b60654f7ef7829d7dd74dc7a6bc64e9e2c51e87659b738986","parts":1},"S14":{"bytes":90793,"sha256":"f2623bb36b69078777b38999c8d594a2f41217e9756d0433ef4aa414b1b5c36f","parts":1},"S15":{"bytes":90654,"sha256":"29f9d4c8b79eef27959bd9aa3635f93cbee81ba57fa8a4241e1cd0888bfaddc7","parts":1},"S16":{"bytes":253544,"sha256":"ee1a97045e2de7d942ad2fb40cccb96524d7ac8017ff83b8b5716d7e8e64457c","parts":3},"S17":{"bytes":254001,"sha256":"9df35e57268ef8e8561d9fd6a4c121dfa8f702a3a96f1d0dc4ad8c4762ec0c66","parts":3},"S18":{"bytes":254081,"sha256":"dbed03d9d95068d048368ceb0c72c2b4168fcc6dff7a5b8f86cb19cc926973ea","parts":3},"S19":{"bytes":254119,"sha256":"2d3c268c255b45cd356153798c3bedb7e770dd78db2b9a2511f09b0cacf59c76","parts":3},"S20":{"bytes":253719,"sha256":"28e180435f7225d90a085b9d2bda508a87098fbe92004c7fe2eaf233835f4f30","parts":3},"S21":{"bytes":253330,"sha256":"328e113dbde17f89cc408bc81bc59702decb1c2dfe6b9e6d67046565476bf856","parts":3},"S22":{"bytes":253789,"sha256":"167dce90f55ffa4ea611b8b39369de832cfcfaf6ad4ed4f3d06bcdb1f8ec9e77","parts":3},"N26":{"bytes":186431,"sha256":"8108a77b75fe1f0d026c3e790b0e72a379e2d3bd3da5178ed92bbbdf765bd349","parts":2},"S26":{"bytes":216161,"sha256":"657fd87d846cb7ed775226cbd7027f24e7c19d8d949f767e42da9883c7b23b11","parts":3},"N27":{"bytes":201797,"sha256":"73e62e53f7a01e0ffc19bf6f1a314019a23c0c895edef46e21851fc9f197d032","parts":3},"S27":{"bytes":228919,"sha256":"d6c6d41095cbeaa2a23b83b9006bf8f6aff22b208e9a79cb7e646b7a6ce8f54f","parts":3},"C31":{"bytes":4305172,"sha256":"49a75db4d75552651adfd1edfdcca5280916c6a5b81d67ae55047aea004e7220","parts":45},"X01":{"bytes":12880,"sha256":"6ddf5ad0fbf888196cc69fbc18ce5301f7f3fc7729d112c806026817bd059d30","parts":1},"X02":{"bytes":11150,"sha256":"9f90b78a8bc007a6ec92f25481d704b7e9e4e7c1a5990549463e31ab308aa4b1","parts":1},"X03":{"bytes":14217,"sha256":"894ae168a3c48fa6d476eeda04e2b3cd2bd1c5d9c19573b57e332a2c6058c357","parts":1},"X04":{"bytes":11376,"sha256":"29eb45553049e9947c00a6d3277b573582318111c14186d8d3a43041aa708ea2","parts":1},"X05":{"bytes":12779,"sha256":"417d2bb30b39e4a10faaddea77eda01d88a13efc36983deb072c92c8ad0c9ad2","parts":1},"X06":{"bytes":12201,"sha256":"c934279d2232eb65005d5d4b9e3cb61f6aaee02c6757446afa604bfd5cbd514f","parts":1},"X07":{"bytes":18335,"sha256":"5b24da2aefe879991f1bf99378a2d8fed226308058b9a6dead550fe2284242b2","parts":1}};
const BASE='https://pwbrreezfrjiprdolxfv.supabase.co/rest/v1';
const dbReady=()=>Boolean(process.env.HOA_SHOP_PREVIEW_TOKEN&&process.env.HOA_SHOP_PREVIEW_ANON);
const dbHeaders=()=>({'apikey':process.env.HOA_SHOP_PREVIEW_ANON,'x-hoa-shop-token':process.env.HOA_SHOP_PREVIEW_TOKEN,'Content-Type':'application/json'});
async function getFile(sku){const m=manifest[sku];if(!m)throw Error('Invalid delivery SKU');const r=await fetch(BASE+'/hoa_shop_paid_pdf_parts?sku=eq.'+encodeURIComponent(sku)+'&select=part,content&order=part.asc',{headers:dbHeaders()});if(!r.ok)throw Error('Private file unavailable');const rows=await r.json();if(rows.length!==m.parts||rows.some((p,i)=>p.part!==i||typeof p.content!=='string'||!/^\\x[0-9a-f]+$/i.test(p.content)))throw Error('File parts missing');const b=Buffer.concat(rows.map(p=>Buffer.from(p.content.slice(2),'hex')));if(b.length!==m.bytes||crypto.createHash('sha256').update(b).digest('hex')!==m.sha256)throw Error('File integrity error');return b;}

const catalog = [...require('../shop-catalogue.json'), ...require('../shop-smart-catalogue.json')];
const products = Object.fromEntries(catalog.map(p=>[p.sku,p]));
const deliverySkus = skus => skus.flatMap(sku=>products[sku].includedSkus ? deliverySkus(products[sku].includedSkus) : [sku]);
const fileType=k=>/^X0[1-7]$/.test(k)?{ext:'xlsx',mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}:{ext:'pdf',mime:'application/pdf'};
const receiptFiles=delivery=>delivery.map(k=>({sku:k,title:products[k].title,edition:products[k].edition,format:fileType(k).ext}));
async function verifyFiles(delivery){for(let i=0;i<delivery.length;i+=4)await Promise.all(delivery.slice(i,i+4).map(getFile));}
const secret = () => process.env.SHOP_STRIPE_SECRET_KEY || '';
const enabled = () => process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_REF === 'hoa-shop-beta' && /^sk_test_/.test(secret());
const signature = (nonce) => crypto.createHmac('sha256',secret()).update(nonce).digest('hex');
const recoveryLifetime=7*24*60*60;
const recoveryMac=payload=>crypto.createHmac('sha256',secret()).update('hoa-shop-recovery-v1:'+payload).digest('base64url');
function issueRecovery(s){const expires=s.created+recoveryLifetime;if(!Number.isSafeInteger(expires)||expires<=Math.floor(Date.now()/1000))return null;const p=Buffer.from(JSON.stringify({session:s.id,exp:expires})).toString('base64url');return {token:p+'.'+recoveryMac(p),expires};}
function readRecovery(token){try{if(typeof token!=='string'||token.length>1200||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]{43}$/.test(token))return null;const [p,mac]=token.split('.');if(!crypto.timingSafeEqual(Buffer.from(mac),Buffer.from(recoveryMac(p))))return null;const v=JSON.parse(Buffer.from(p,'base64url').toString('utf8'));if(typeof v.session!=='string'||!/^cs_test_[A-Za-z0-9_]+$/.test(v.session)||!Number.isSafeInteger(v.exp)||v.exp<=Math.floor(Date.now()/1000))return null;return v;}catch{return null}}
// Only the private fictional marker can trigger a beta email; the recipient is
// fixed on the server and never taken from a buyer's checkout input.
async function betaDeliveryEmail(s,skus,recovery){
 const marker=process.env.HOA_SHOP_TEST_EMAIL_MARKER,recipient=process.env.HOA_SHOP_TEST_EMAIL_TO,key=process.env.RESEND_API_KEY;
 if(!enabled()||!marker||s.customer_details?.email?.toLowerCase()!==marker.toLowerCase())return 'preview';
 if(!key||!recipient||!recovery)return 'unavailable';
 let host;try{const u=new URL(s.success_url);if(u.protocol!=='https:'||!u.hostname.endsWith('.vercel.app')||u.pathname!=='/shop.html'||u.port||u.username||u.password)return 'unavailable';host=u.hostname}catch{return 'unavailable'}
 const url='https://'+host+'/shop.html#recover='+encodeURIComponent(recovery.token);
 const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const amount=new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(s.amount_total/100);
 const date=new Date(recovery.expires*1000).toLocaleDateString('en-AU',{day:'numeric',month:'long',year:'numeric',timeZone:'Australia/Brisbane'});
 const lines=skus.map(k=>products[k].title+' — '+products[k].edition);
 const subject='[TEST] Your Haus of Assistants digital order is ready';
 const plain='HAUS OF ASSISTANTS | DIGITAL STUDIO\n\nThis is a sandbox test; no real payment was taken.\n\nThank you for your order! Your digital files are ready.\n\n'+lines.join('\n')+'\nTest total: '+amount+' AUD\n\nOpen your private downloads: '+url+'\n\nLink expires '+date+' (Brisbane time). Keep it private. If you need assistance, reply to this email.\n\nHaus of Assistants';
 const html='<html lang="en-AU"><body style="margin:0;background:#f5f0eb;color:#382d27;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" style="max-width:560px;background:white;border:1px solid #e4d9cf;border-radius:16px" cellspacing="0" cellpadding="0"><tr><td style="padding:32px"><p style="letter-spacing:2px;font-size:12px;color:#795b49;margin:0">HAUS OF ASSISTANTS · DIGITAL STUDIO</p><p style="background:#f5eee8;padding:12px;font-size:13px">SANDBOX TEST — no real payment was taken.</p><h1 style="font-family:Georgia,serif;font-weight:400;font-size:30px;line-height:1.2">Your digital order is ready.</h1><p style="line-height:1.6">Thank you for your order! Your digital files are ready to download.</p><ul style="line-height:1.7">'+lines.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><p style="font-weight:bold">Test total: '+esc(amount)+' AUD</p><p style="margin:24px 0"><a href="'+esc(url)+'" style="display:inline-block;background:#62473a;color:#fff;padding:15px 22px;border-radius:8px;text-decoration:none;font-weight:bold">Open private downloads</a></p><p style="font-size:13px;line-height:1.5">If the button does not open, copy and paste this private link into your browser:</p><p style="font-size:12px;line-height:1.5;word-break:break-all;overflow-wrap:anywhere"><a style="color:#62473a;text-decoration:underline" href="'+esc(url)+'">'+esc(url)+'</a></p><p style="font-size:13px;line-height:1.6">Your private link expires '+esc(date)+' (Brisbane time). Please do not share it. If you need assistance, reply to this email.</p><p style="font-size:14px">Haus of Assistants</p></td></tr></table></td></tr></table></body></html>';
 try{
  const result=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'hoa-shop-beta-order/'+s.id},body:JSON.stringify({from:'Haus of Assistants <orders@hausofassistants.com.au>',to:[recipient],reply_to:recipient,subject,text:plain,html,tags:[{name:'environment',value:'hoa-shop-beta'}]}),signal:AbortSignal.timeout(10000)});
  return result.ok?'sent':'failed';
 }catch{return 'failed'}
}
async function stripe(path, data, idem) {
  const headers={Authorization:'Bearer '+secret()};
  const options={headers};
  if(data){options.method='POST';headers['Content-Type']='application/x-www-form-urlencoded';options.body=new URLSearchParams(data);if(idem)headers['Idempotency-Key']=idem;}
  const r=await fetch('https://api.stripe.com/v1/'+path,options);
  const j=await r.json();if(!r.ok){const e=new Error('Stripe sandbox request failed.');const clean=v=>typeof v==='string'&&/^[a-zA-Z0-9_\[\].-]{1,100}$/.test(v)?v:undefined;e.diagnostic=[r.status,clean(j.error?.type),clean(j.error?.code),clean(j.error?.param)].filter(Boolean).join(' / ');throw e;}return j;
}
// Stripe webhook processing is disabled unless a dedicated sandbox signing
// secret is configured on this preview branch. Never accept client assertions.
async function verifiedWebhook(req){
 const wh=process.env.HOA_SHOP_STRIPE_WEBHOOK_SECRET||'';
 if(!/^whsec_/.test(wh))return {status:503};
 const header=req.headers['stripe-signature'];if(typeof header!=='string'||header.length>4096)return {status:400};
 const fields=header.split(',').map(x=>x.trim().split('=')),ts=fields.find(x=>x[0]==='t')?.[1],sigs=fields.filter(x=>x[0]==='v1').map(x=>x[1]);
 if(!/^\d{1,12}$/.test(ts||'')||Math.abs(Math.floor(Date.now()/1000)-Number(ts))>300||!sigs.length)return {status:400};
 let raw;try{const parts=[];let size=0;for await(const chunk of req){const b=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);size+=b.length;if(size>1024*1024)return {status:413};parts.push(b)}raw=Buffer.concat(parts)}catch{return {status:400}}
 const mac=crypto.createHmac('sha256',wh).update(ts+'.').update(raw).digest();
 if(!sigs.some(x=>typeof x==='string'&&/^[a-f0-9]{64}$/i.test(x)&&crypto.timingSafeEqual(Buffer.from(x,'hex'),mac)))return {status:400};
 let e;try{e=JSON.parse(raw.toString('utf8'))}catch{return {status:400}}
 if(e.livemode!==false||!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(e.type)||e.data?.object?.metadata?.purpose!=='hoa_shop_beta')return {ignore:true};
 const session=e.data.object.id;if(typeof session!=='string'||!/^cs_test_[A-Za-z0-9_]+$/.test(session))return {status:400};
 return {session};
}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store, private');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method==='GET')return res.status(200).json({sandbox:enabled()&&dbReady()});
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  if(!enabled()||!dbReady())return res.status(503).json({error:'Stripe sandbox is not configured.'});
  try {
    const host=process.env.VERCEL_URL;
    if(!host||!host.endsWith('.vercel.app'))return res.status(503).json({error:'Preview host not configured.'});
    const origin='https://'+host; 
    // Checkout redirects must return to this deployment (not a client-selected URL).
    if(req.headers.origin && req.headers.origin!==origin && req.headers.origin!=='https://'+req.headers.host)return res.status(403).json({error:'Invalid origin'});
    if(!req.headers.host?.endsWith('.vercel.app'))return res.status(403).json({error:'Invalid preview host'});
    const returnOrigin='https://'+req.headers.host;
    const webhook=Boolean(req.headers['stripe-signature'])||req.query?.webhook==='1';
    let body;
    if(!webhook&&req.headers.origin!==returnOrigin)return res.status(403).json({error:'Invalid origin'});
    if(webhook){
      const event=await verifiedWebhook(req);
      if(event.status)return res.status(event.status).json({error:'Sandbox webhook not verified or configured'});
      if(event.ignore)return res.status(200).json({received:true,ignored:true});
      body={session:event.session};
    } else body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
    if(body.session||body.recovery){
      const recovering=Boolean(body.recovery);
      if(recovering&&body.session)return res.status(400).json({error:'Choose one recovery method.'});
      const recovered=recovering?readRecovery(body.recovery):null;
      if(recovering&&!recovered)return res.status(403).json({error:'This private download link is invalid or expired. Contact HOA for assistance.'});
      const session=recovering?recovered.session:body.session;
      if(typeof session!=='string'||!/^cs_test_[A-Za-z0-9_]+$/.test(session))return res.status(400).json({error:'Invalid test session'});
      const s=await stripe('checkout/sessions/'+encodeURIComponent(session)+'?expand%5B%5D=payment_intent.latest_charge');
      const nonce=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('hoa_shop_nonce='))?.slice(15);
      if((recovering?recovered.exp!==s.created+recoveryLifetime:(!webhook&&(!nonce||!s.metadata?.nonce||signature(nonce)!==s.metadata.nonce)))||s.livemode!==false||s.status!=='complete'||s.metadata?.purpose!=='hoa_shop_beta')return res.status(403).json({error:'Session could not be verified in this browser.'});
      const pi=s.payment_intent; if(!pi||pi.livemode!==false||pi.currency!=='aud'||pi.amount!==s.amount_total)return res.status(400).json({error:'Payment could not be verified.'});
      const country=s.customer_details?.address?.country;
      const chargeCountry=pi.latest_charge?.billing_details?.address?.country;
      if(recovering&&(pi.status!=='succeeded'||s.payment_status!=='paid'))return res.status(403).json({error:'This order is not paid.'});
      if(pi.latest_charge?.refunded||pi.latest_charge?.amount_refunded>0||pi.latest_charge?.disputed)return res.status(403).json({error:'This order is not available for automatic download. Contact HOA for assistance.'});
      if(country!=='AU'||chargeCountry!=='AU'){
        if(pi.status==='requires_capture')await stripe('payment_intents/'+pi.id+'/cancel',{},'hoa-cancel-'+pi.id);
        return webhook?res.status(200).json({received:true,rejected:'non-AU'}):res.status(400).json({error:'Australian billing address required. Test authorisation was not captured.'});
      }
      const skus=(s.metadata.skus||'').split(',');if(!skus.length||skus.some(x=>!Object.hasOwn(products,x)||products[x].price<=0)||new Set(skus).size!==skus.length||skus.reduce((a,x)=>a+(s.metadata.price_version==='styled-v2'?products[x].price:(products[x].previousPrice??products[x].price)),0)!==s.amount_total)return res.status(400).json({error:'Invalid order contents.'});
      const delivery=deliverySkus(skus);if(delivery.some(k=>!Object.hasOwn(manifest,k))||new Set(delivery).size!==delivery.length||delivery.join(',')!==s.metadata.delivery_skus)return res.status(400).json({error:'Invalid delivery contents.'});
      if(!dbReady())return res.status(503).json({error:'Private delivery is not yet configured. Test payment was not captured.'});
      if(body.downloadSku){
        if(pi.status!=='succeeded'||s.payment_status!=='paid'||!delivery.includes(body.downloadSku))return res.status(403).json({error:'This digital file is not available for this order.'});
        const file=await getFile(body.downloadSku),type=fileType(body.downloadSku);const name=products[body.downloadSku].title.replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'')+'-'+body.downloadSku+'.'+type.ext;res.setHeader('Content-Type',type.mime);res.setHeader('Content-Disposition','attachment; filename="'+name+'"');return res.status(200).send(file);
      }
      if(recovering)return res.status(200).json({confirmed:true,delivery:receiptFiles(delivery),recovery:issueRecovery(s)});
      if(pi.status==='requires_capture'){try{await verifyFiles(delivery)}catch{return res.status(503).json({error:'Private delivery could not be verified. Test payment has not been captured.'})}const captured=await stripe('payment_intents/'+pi.id+'/capture',{},'hoa-capture-'+pi.id);if(captured.status!=='succeeded')return res.status(400).json({error:'Test payment was not confirmed.'});}
      else if(pi.status!=='succeeded')return res.status(400).json({error:'Test payment is not ready to capture.'});
      const inputEmail=(s.customer_details?.email||'').toLowerCase();const email=/^[^\s@]+@example\.(com|org|net)$/.test(inputEmail)?inputEmail:null;
      const log=await fetch(BASE+'/hoa_shop_test_orders',{method:'POST',headers:{...dbHeaders(),Prefer:'return=minimal'},body:JSON.stringify({session_id:s.id,email,sku_list:skus,delivery_skus:delivery,amount_cents:s.amount_total,currency:'aud',billing_country:'AU'})});if(!log.ok&&log.status!==409)throw Error('Order record unavailable');
      const recovery=issueRecovery(s);
      // Keep provider idempotency inside its 24-hour retention window.
      const withinRetryWindow=Date.now()/1000-s.created<23*60*60;
      const emailStatus=log.status===409&&!withinRetryWindow?'already-recorded':await betaDeliveryEmail(s,skus,recovery);
      if(webhook)return (emailStatus==='failed'||emailStatus==='unavailable')?res.status(502).json({error:'Owner test email not accepted; retry later'}):res.status(200).json({received:true,confirmed:true});
      return res.status(200).json({confirmed:true,delivery:receiptFiles(delivery),recovery,emailStatus});
    }
    if(body.australia!==true||body.accepted!==true||!Array.isArray(body.skus)||!body.skus.length||body.skus.length>catalog.length||new Set(body.skus).size!==body.skus.length||body.skus.some(s=>typeof s!=='string'||(!Object.hasOwn(products,s)||products[s].hidden||products[s].price<=0)))return res.status(400).json({error:'Invalid bag or purchase confirmation.'});
    const delivery=deliverySkus(body.skus);
    if(delivery.some(k=>!Object.hasOwn(manifest,k)))return res.status(503).json({error:'A digital file is unavailable. No checkout was created.'});
    if(new Set(delivery).size!==delivery.length)return res.status(400).json({error:'Your bag contains overlapping digital products. Remove duplicate files before checkout.'});
    const nonce=crypto.randomBytes(32).toString('hex'),params={mode:'payment','allowed_payment_method_types[0]':'card',billing_address_collection:'required',success_url:returnOrigin+'/shop.html?session_id={CHECKOUT_SESSION_ID}',cancel_url:returnOrigin+'/shop.html?cancelled=1','payment_intent_data[capture_method]':'manual','metadata[purpose]':'hoa_shop_beta','metadata[price_version]':'styled-v2','metadata[nonce]':signature(nonce),'metadata[skus]':body.skus.join(','),'metadata[delivery_skus]':delivery.join(','),'payment_intent_data[metadata][purpose]':'hoa_shop_beta'};
    body.skus.forEach((sku,i)=>{const p=products[sku],k='line_items['+i+']';params[k+'[price_data][currency]']='aud';params[k+'[price_data][unit_amount]']=String(p.price);params[k+'[price_data][product_data][name]']=p.title+' — '+p.edition;params[k+'[quantity]']='1'});
    const s=await stripe('checkout/sessions',params);
    if(s.livemode!==false||!s.url?.startsWith('https://checkout.stripe.com/'))throw Error('Unexpected Stripe session.');
    res.setHeader('Set-Cookie','hoa_shop_nonce='+nonce+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600');
    return res.status(200).json({url:s.url});
  }catch(e){return res.status(502).json({error:'Sandbox checkout could not complete. Please retry or contact HOA. No purchased files were released by this request.'});}
};
