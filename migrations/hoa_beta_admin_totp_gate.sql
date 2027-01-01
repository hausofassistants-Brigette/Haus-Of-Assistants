-- Beta-only rollout: no data rows changed. Active admins who have set up
-- a verified factor must use an AAL2 session for administrator privileges.
create or replace function public.hoa_admin_mfa_ok() returns boolean
language sql stable security definer set search_path=''
as $$
 select not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')
  or not exists(select 1 from auth.mfa_factors f where f.user_id=auth.uid() and f.status='verified')
  or coalesce(auth.jwt()->>'aal'='aal2',false);
$$;
revoke execute on function public.hoa_admin_mfa_ok() from public, anon;
grant execute on function public.hoa_admin_mfa_ok() to authenticated;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path='public'
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and status='Active') and public.hoa_admin_mfa_ok(); $$;
create policy hoa_mfa_direct_messages on public.beta_direct_messages as restrictive for all to authenticated
using (public.hoa_admin_mfa_ok()) with check (public.hoa_admin_mfa_ok());
create or replace function public.beta_chat_contacts()
returns table(id uuid,full_name text,company_name text,role text)
language sql stable security definer set search_path=''
as $$ select p.id,p.full_name,p.company_name,p.role from public.profiles p
 where public.hoa_admin_mfa_ok() and public.beta_chat_allowed(auth.uid(),p.id) order by p.full_name; $$;
