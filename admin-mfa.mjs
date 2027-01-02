// Administrator authenticator app setup. No secrets are stored locally or logged.
async function assurance(sb){const {data,error}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();if(error)throw error;return data}
export async function requireAdminMfa(sb,profile,onVerified){
 if(profile.role!=="admin")return true;
 const a=await assurance(sb);if(a.currentLevel==="aal2"||a.nextLevel!=="aal2")return true;
 const {data,error}=await sb.auth.mfa.listFactors();if(error)throw error;
 const factors=(data?.totp||[]).filter(f=>f.status==="verified");if(!factors.length)throw Error("No verified authenticator is available. Contact your administrator.");
 const form=document.getElementById("hoa-mfa-login"),login=document.getElementById("login-form"),app=document.getElementById("app-view");
 document.getElementById("login-view").classList.remove("hidden");app.classList.add("hidden");login.hidden=true;form.hidden=false;
 const select=form.querySelector("select");select.replaceChildren(...factors.map((f,i)=>{const o=document.createElement("option");o.value=f.id;o.textContent=f.friendly_name||"Authenticator "+(i+1);return o}));
 const msg=form.querySelector("[role=status]"),code=form.querySelector("input"),btn=form.querySelector("[type=submit]");
 msg.textContent="";code.value="";
 form.onsubmit=async e=>{e.preventDefault();btn.disabled=true;msg.textContent="Verifying…";try{const result=await sb.auth.mfa.challengeAndVerify({factorId:select.value,code:code.value.trim()});if(result.error)throw result.error;code.value="";form.hidden=true;login.hidden=false;await onVerified()}catch(err){msg.textContent=err.message||"Invalid code. Try again."}finally{btn.disabled=false}};
 form.querySelector("[data-cancel]").onclick=async()=>{await sb.auth.signOut();location.reload()};code.focus();return false;
}
export async function setupMfaPanel(sb){
 const panel=document.getElementById("hoa-mfa-panel");if(!panel)return;panel.hidden=false;
 const status=panel.querySelector("[data-mfa-status]"),setup=panel.querySelector("[data-mfa-setup]"),enrollment=panel.querySelector("[data-mfa-enrollment]"),form=enrollment.querySelector("form"),qr=enrollment.querySelector("img"),code=form.querySelector("input"),msg=form.querySelector("[role=status]");let pending=null;
 const {data,error}=await sb.auth.mfa.listFactors();if(error){status.textContent="Unable to check 2FA. Try again later.";return}
 const factors=(data?.totp||[]).filter(f=>f.status==="verified");
 status.textContent=factors.length?"Enabled · authenticator required on future sign-ins":"Not enabled · set up an authenticator to protect your admin account";
 setup.textContent=factors.length?"Add backup authenticator":"Set up authenticator app";
 setup.onclick=async()=>{setup.disabled=true;try{const r=await sb.auth.mfa.enroll({factorType:"totp",friendlyName:"HOA administrator authenticator "+Date.now()});if(r.error)throw r.error;
 pending=r.data.id;const uri=r.data.totp?.qr_code;if(typeof uri!=="string"||!uri.startsWith("data:image/"))throw Error("Authenticator QR unavailable");qr.src=uri;enrollment.hidden=false;msg.textContent="";code.value="";code.focus()}catch(e){status.textContent=e.message||"Unable to start setup";setup.disabled=false}};
 form.onsubmit=async e=>{e.preventDefault();if(!pending)return;const b=form.querySelector("[type=submit]");b.disabled=true;msg.textContent="Verifying…";try{const r=await sb.auth.mfa.challengeAndVerify({factorId:pending,code:code.value.trim()});if(r.error)throw r.error;pending=null;qr.removeAttribute("src");code.value="";location.reload()}catch(e){msg.textContent=e.message||"Verification failed";b.disabled=false}};
 form.querySelector("[data-cancel]").onclick=async()=>{if(pending){const r=await sb.auth.mfa.unenroll({factorId:pending});if(r.error){msg.textContent=r.error.message;return}}pending=null;qr.removeAttribute("src");code.value="";enrollment.hidden=true;setup.disabled=false};
}
