export const initial = {
  subject:'A little update for 2027 🤎',
  body:`Hi [Name],

As we head into 2027, I wanted to share a little update with you regarding our pricing at Haus of Assistants.

From 1 January 2027, we’ll be introducing a revised pricing structure across all of our packages.

As an existing client, I want to reassure you that your current package, pricing and agreement will remain exactly as they are. You'll continue to receive the same support at your existing rate for as long as you remain on your current package.

Should you decide to change your package in the future, the updated pricing will apply at that time.

There’s absolutely nothing you need to do. I simply wanted to keep you in the loop and ensure there are no surprises if you come across our updated pricing online.

I’m incredibly grateful for your continued support and for trusting me to be a part of your business. I’ve loved working alongside you and look forward to continuing to support you throughout 2027.

Wishing you and your family a beautiful Christmas and a happy New Year!

Brigette
Haus of Assistants 🤎`
}
export const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
export const personalise=(s,name)=>s.replaceAll('[Name]',()=>name?.trim().split(/\s+/)[0]||'there')
export function letter(message,logo='https://haus-of-assistants.vercel.app/haus-of-assistants-logo.png'){
 return `<div style="max-width:560px;margin:auto;background:white;color:#392b25;padding:26px 9%;font:15px/1.65 Arial,sans-serif;overflow-wrap:anywhere"><div style="text-align:center;border-bottom:1px solid #e9dfd5;padding-bottom:17px"><img width="102" alt="Haus of Assistants" src="${logo}"></div><div style="padding:20px 0">${esc(message).replaceAll('\n','<br>')}</div><div style="border-top:1px solid #e9dfd5;text-align:center;padding-top:18px;font-size:10px;letter-spacing:3px">HAUS OF ASSISTANTS</div></div>`
}
