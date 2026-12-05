import { randomBytes } from "node:crypto";

const base = "https://qitbfjlsebdkejsnzcap.supabase.co";

export default async function handler(request, response) {
  response.setHeader("Cache-Control","no-store");
  if (process.env.VERCEL_ENV !== "production") return response.status(403).json({error:"Staff creation is available only in production."});
  if (request.method !== "POST") return response.status(405).json({error:"Method not allowed."});
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const token=request.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!secret || !token) return response.status(401).json({error:"Administrator sign-in required."});
  const service={apikey:secret,Authorization:"Bearer "+secret,"Content-Type":"application/json"};
  const {email:rawEmail,name:rawName}=request.body??{};
  const email=typeof rawEmail==="string"?rawEmail.trim().toLowerCase():"";
  const name=typeof rawName==="string"?rawName.trim():"";
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.endsWith(".example")||email.length>254||!name||name.length>140)
    return response.status(400).json({error:"Enter a real staff email and name."});
  let newId;
  try {
    const auth=await fetch(base+"/auth/v1/user",{headers:{apikey:secret,Authorization:"Bearer "+token}});
    if(!auth.ok)return response.status(401).json({error:"Please sign in again."});
    const {id}=await auth.json();
    const profile=await fetch(base+"/rest/v1/profiles?id=eq."+encodeURIComponent(id)+"&role=eq.admin&status=eq.Active&select=id",{headers:service});
    if(!profile.ok||!(await profile.json()).length)return response.status(403).json({error:"Administrator access required."});
    const password=randomBytes(21).toString("base64url");
    const created=await fetch(base+"/auth/v1/admin/users",{method:"POST",headers:service,body:JSON.stringify({email,password,email_confirm:true})});
    if(!created.ok)return response.status(400).json({error:"Unable to create staff. Check whether that email already has an account."});
    ({id:newId}=await created.json());
    const saved=await fetch(base+"/rest/v1/profiles",{method:"POST",headers:{...service,Prefer:"resolution=merge-duplicates"},body:JSON.stringify({
      id:newId,client_id:newId,email,full_name:name,role:"staff",status:"Active"
    })});
    if(!saved.ok)throw Error("Profile could not be created");
    return response.status(201).json({email,password});
  } catch {
    // Only remove an Auth account created by this request when its profile is confirmed absent.
    if(newId){
      try {
        const check=await fetch(base+"/rest/v1/profiles?id=eq."+encodeURIComponent(newId)+"&select=id",{headers:service});
        if(check.ok&&!(await check.json()).length)
          await fetch(base+"/auth/v1/admin/users/"+encodeURIComponent(newId),{method:"DELETE",headers:service});
      } catch {}
    }
    return response.status(500).json({error:"Staff setup did not complete. Check Staff before retrying."});
  }
}
