-- Production release: additive schema only; no existing rows or files modified.
alter table public.leads add column if not exists follow_up_completed_at timestamptz;
create schema if not exists hoa_followup_private;
revoke all on schema hoa_followup_private from public, anon;
grant usage on schema hoa_followup_private to authenticated;
create or replace function hoa_followup_private.own_followups() returns table(name text,status text,follow_up date,discovery_call timestamptz,follow_up_completed_at timestamptz)
language sql stable security definer set search_path='' as $$
select l.name,l.status,l.follow_up,l.discovery_call,l.follow_up_completed_at
from public.leads l join public.profiles p on p.client_id=l.client_id
where p.id=(select auth.uid()) and p.role='client' and p.status='Active'
and (l.follow_up is not null or l.discovery_call is not null or l.status='Follow-up')
order by l.follow_up nulls last,l.discovery_call nulls last,l.name
$$;
revoke all on function hoa_followup_private.own_followups() from public,anon,authenticated;
grant execute on function hoa_followup_private.own_followups() to authenticated;
create or replace function public.hoa_client_followups() returns table(name text,status text,follow_up date,discovery_call timestamptz,follow_up_completed_at timestamptz)
language sql stable security invoker set search_path='' as $$select * from hoa_followup_private.own_followups()$$;
revoke all on function public.hoa_client_followups() from public,anon,authenticated;
grant execute on function public.hoa_client_followups() to authenticated;