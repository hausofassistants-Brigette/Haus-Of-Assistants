const crypto = require('node:crypto');
const catalog = require('../shop-catalogue.json');
const products = Object.fromEntries(catalog.map(p=>[p.sku,p]));
const deliverySkus = skus => skus.flatMap(sku=>products[sku].includedSkus || [sku]);
const secret = () => process.env.SHOP_STRIPE_SECRET_KEY || '';
const enabled = () => process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_REF === 'hoa-shop-beta' && /^sk_test_/.test(secret());
const signature = (nonce) => crypto.createHmac('sha256',secret()).update(nonce).digest('hex');
async function stripe(path, data, idem) {
  const headers={Authorization:'Bearer '+secret()};
  const options={headers};
  if(data){options.method='POST';headers['Content-Type']='application/x-www-form-urlencoded';options.body=new URLSearchParams(data);if(idem)headers['Idempotency-Key']=idem;}
  const r=await fetch('https://api.stripe.com/v1/'+path,options);
  const j=await r.json();if(!r.ok){const e=new Error('Stripe sandbox request failed.');const clean=v=>typeof v==='string'&&/^[a-zA-Z0-9_\[\].-]{1,100}$/.test(v)?v:undefined;e.diagnostic=[r.status,clean(j.error?.type),clean(j.error?.code),clean(j.error?.param)].filter(Boolean).join(' / ');throw e;}return j;
}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET')return res.status(200).json({sandbox:enabled()});
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  if(!enabled())return res.status(503).json({error:'Stripe sandbox is not configured.'});
  try {
    const host=process.env.VERCEL_URL;
    if(!host||!host.endsWith('.vercel.app'))return res.status(503).json({error:'Preview host not configured.'});
    const origin='https://'+host; 
    // Checkout redirects must return to this deployment (not a client-selected URL).
    if(req.headers.origin && req.headers.origin!==origin && req.headers.origin!=='https://'+req.headers.host)return res.status(403).json({error:'Invalid origin'});
    if(!req.headers.host?.endsWith('.vercel.app'))return res.status(403).json({error:'Invalid preview host'});
    const returnOrigin='https://'+req.headers.host;
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
    if(body.session){
      if(typeof body.session!=='string'||!/^cs_test_[A-Za-z0-9_]+$/.test(body.session))return res.status(400).json({error:'Invalid test session'});
      const s=await stripe('checkout/sessions/'+encodeURIComponent(body.session)+'?expand%5B%5D=payment_intent.latest_charge');
      const nonce=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('hoa_shop_nonce='))?.slice(15);
      if(!nonce||!s.metadata?.nonce||signature(nonce)!==s.metadata.nonce||s.livemode!==false||s.status!=='complete'||s.metadata?.purpose!=='hoa_shop_beta')return res.status(403).json({error:'Session could not be verified in this browser.'});
      const pi=s.payment_intent; if(!pi||pi.livemode!==false||pi.currency!=='aud'||pi.amount!==s.amount_total)return res.status(400).json({error:'Payment could not be verified.'});
      const country=s.customer_details?.address?.country;
      const chargeCountry=pi.latest_charge?.billing_details?.address?.country;
      if(country!=='AU'||chargeCountry!=='AU'){
        if(pi.status==='requires_capture')await stripe('payment_intents/'+pi.id+'/cancel',{},'hoa-cancel-'+pi.id);
        return res.status(400).json({error:'Australian billing address required. Test authorisation was not captured.'});
      }
      if(pi.status==='requires_capture')await stripe('payment_intents/'+pi.id+'/capture',{},'hoa-capture-'+pi.id);
      else if(pi.status!=='succeeded')return res.status(400).json({error:'Test payment is not ready to capture.'});
      return res.status(200).json({confirmed:true,delivery:false});
    }
    if(body.australia!==true||body.accepted!==true||!Array.isArray(body.skus)||!body.skus.length||body.skus.length>catalog.length||new Set(body.skus).size!==body.skus.length||body.skus.some(s=>typeof s!=='string'||(!Object.hasOwn(products,s)||products[s].price<=0)))return res.status(400).json({error:'Invalid bag or purchase confirmation.'});
    const delivery=deliverySkus(body.skus);
    if(new Set(delivery).size!==delivery.length)return res.status(400).json({error:'Your bag contains overlapping digital products. Remove duplicate PDFs before checkout.'});
    const nonce=crypto.randomBytes(32).toString('hex'),params={mode:'payment','allowed_payment_method_types[0]':'card',billing_address_collection:'required',success_url:returnOrigin+'/shop.html?session_id={CHECKOUT_SESSION_ID}',cancel_url:returnOrigin+'/shop.html?cancelled=1','payment_intent_data[capture_method]':'manual','metadata[purpose]':'hoa_shop_beta','metadata[nonce]':signature(nonce),'metadata[skus]':body.skus.join(','),'metadata[delivery_skus]':delivery.join(','),'payment_intent_data[metadata][purpose]':'hoa_shop_beta'};
    body.skus.forEach((sku,i)=>{const p=products[sku],k='line_items['+i+']';params[k+'[price_data][currency]']='aud';params[k+'[price_data][unit_amount]']=String(p.price);params[k+'[price_data][product_data][name]']=p.title+' — '+p.edition;params[k+'[quantity]']='1'});
    const s=await stripe('checkout/sessions',params);
    if(s.livemode!==false||!s.url?.startsWith('https://checkout.stripe.com/'))throw Error('Unexpected Stripe session.');
    res.setHeader('Set-Cookie','hoa_shop_nonce='+nonce+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600');
    return res.status(200).json({url:s.url});
  }catch(e){const detail=e.diagnostic||'request failed before Stripe response';return res.status(502).json({error:'Sandbox checkout could not complete ('+detail+'). No purchased files were released.'});}
};
