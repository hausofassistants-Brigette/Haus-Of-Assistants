export const initial={subject:'Sample client update',body:'Hi [Name],\n\nThis is a sample message for review.'}
export const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
export const personalise=(s,name)=>s.replaceAll('[Name]',()=>name?.trim().split(/\s+/)[0]||'there')
export function letter(message,logo='https://haus-of-assistants.vercel.app/haus-of-assistants-logo.png'){
 return `<div style="max-width:560px;margin:auto;background:white;color:#392b25;padding:26px 9%;font:15px/1.65 Arial,sans-serif;overflow-wrap:anywhere"><div style="text-align:center;border-bottom:1px solid #e9dfd5;padding-bottom:17px"><img width="102" alt="Haus of Assistants" src="${logo}"></div><div style="padding:20px 0">${esc(message).replaceAll('\n','<br>')}</div><div style="border-top:1px solid #e9dfd5;text-align:center;padding-top:18px;font-size:10px;letter-spacing:3px">HAUS OF ASSISTANTS</div></div>`
}
