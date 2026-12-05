const livePortalHosts = new Set(["portal.hausofassistants.com.au", "haus-of-assistants.vercel.app", "haus-of-assistants-haus-of-assistants.vercel.app", "haus-of-assistants-git-main-haus-of-assistants.vercel.app"]);
window.HOA_CONFIG = livePortalHosts.has(window.location.hostname) ? {
  SUPABASE_URL: "https://qitbfjlsebdkejsnzcap.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_JDGKvGDqY-usJTnUgRvPJg_XnfqLq84"
} : {
  BETA: true,
  SUPABASE_URL: "https://pwbrreezfrjiprdolxfv.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_C-kHo5JmmXrwl-OcypRQTw_YDNmV63P"
};
