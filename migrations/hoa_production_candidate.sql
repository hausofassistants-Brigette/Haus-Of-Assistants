-- Candidate for the existing HOA production schema. Rehearse on a schema-only copy first.
-- Existing client rows, IDs, storage locations and credentials stay in their current tables.
-- Prerequisite: apply and commit hoa_production_00_staff_role.sql first.
begin;
alter table public.profiles add column if not exists billing_address text not null default '';
alter table public.tasks add column if not exists completed_at timestamptz;
alter table public.invoices add column if not exists generated jsonb, add column if not exists paid_at timestamptz;

-- Keep existing invoice rows and their unknown historical payment dates intact.
create function public.hoa_record_invoice_payment() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.status <> 'Paid' then
    new.paid_at := null;
  elsif tg_op = 'INSERT' then
    new.paid_at := coalesce(new.paid_at, now());
  elsif old.status is distinct from new.status then
    new.paid_at := coalesce(new.paid_at, now());
  end if;
  return new;
end;
$$;
create trigger hoa_record_invoice_payment before insert or update of status
on public.invoices for each row execute function public.hoa_record_invoice_payment();
alter table public.time_logs add column if not exists billing text not null default 'Included'
  check(billing in ('Included','Additional','Unbilled'));
alter table public.time_week_reports add column if not exists snapshot jsonb;
alter table public.time_week_reports alter column pdf_path drop not null;
alter table public.time_week_reports alter column created_by drop not null;

-- Existing invoice policies are permissive; a restrictive policy also protects drafts from older callers.
create policy hoa_invoice_drafts_private on public.invoices as restrictive for select to authenticated
 using (public.is_admin() or status <> 'Draft');
create table staff_allocations (
  staff_id uuid references profiles(id) on delete cascade,
  client_id uuid references profiles(client_id) on delete cascade,
  primary key(staff_id, client_id)
);
create function staff_has_client(wanted uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from staff_allocations a join profiles p on p.id=a.staff_id
    where p.id=auth.uid() and p.role='staff' and p.status='Active' and a.client_id=wanted);
$$;
create or replace function public.my_client_id() returns uuid
language sql stable security definer set search_path=public as $$
 select client_id from public.profiles where id=auth.uid() and role='client' and status<>'Archived' limit 1;
$$;
create function protect_profile_access() returns trigger language plpgsql set search_path=public as $$
begin
  if current_user = 'authenticated' and not is_admin()
      and (to_jsonb(new) - array['full_name','company_name','phone','avatar_path'])
      <> (to_jsonb(old) - array['full_name','company_name','phone','avatar_path']) then
    raise exception 'Only an administrator can change access settings';
  end if;
  return new;
end;
$$;
create trigger protect_profile_access before update on profiles for each row execute function protect_profile_access();
create table invoice_brand (id boolean primary key default true check(id), details jsonb not null);
create table saved_time_descriptions (id uuid primary key default gen_random_uuid(), description text not null);
create table leads (
 id uuid primary key default gen_random_uuid(), client_id uuid not null references profiles(client_id), name text not null,
 instagram text, status text not null default 'New engagement', notes text, follow_up date, discovery_call timestamptz,
 created_at timestamptz not null default now()
);
create table lead_events (
 id bigint generated always as identity primary key, lead_id uuid not null references leads on delete cascade,
 status text not null, created_at timestamptz not null default now()
);
create function record_lead_status() returns trigger language plpgsql set search_path=public as $$
begin
 if tg_op='INSERT' or old.status is distinct from new.status then
   insert into lead_events(lead_id,status) values(new.id,new.status);
 end if;
 return new;
end;
$$;
create trigger record_lead_status after insert or update on leads for each row execute function record_lead_status();
create table client_hubs (
 client_id uuid primary key references profiles(client_id), details jsonb not null default '{}',
 checklist jsonb not null default '[]', pinned boolean not null default false, automatic_reports boolean not null default false
);
create table performance_reports (
 id uuid primary key default gen_random_uuid(), client_id uuid not null references profiles(client_id),
 week_start date not null, report jsonb not null, unique(client_id,week_start)
);
create table activity_history (id bigint generated always as identity primary key, action text not null, created_at timestamptz not null default now());

do $$
declare t text;
begin
 foreach t in array array['staff_allocations','invoice_brand','saved_time_descriptions','leads','lead_events','client_hubs','performance_reports','activity_history'] loop
   execute format('alter table public.%I enable row level security',t);
   execute format('grant select, insert, update, delete on public.%I to authenticated',t);
   execute format('create policy admin_only on public.%I to authenticated using (public.is_admin()) with check (public.is_admin())',t);
 end loop;
end;
$$;
grant usage, select on sequence lead_events_id_seq,activity_history_id_seq to authenticated;
create policy staff_time_insert on time_logs for insert to authenticated with check (created_by=auth.uid() and staff_has_client(client_id));
create policy staff_allocations_read on staff_allocations for select to authenticated using (staff_id=auth.uid() and staff_has_client(client_id));
create policy published_invoice_brand on invoice_brand for select to authenticated using (
  exists (select 1 from invoices where client_id=my_client_id() and status <> 'Draft' and generated is not null)
);

create function staff_client_labels() returns table(client_id uuid, full_name text, company_name text)
language sql stable security definer set search_path=public as $$
 select p.client_id,p.full_name,p.company_name from profiles p where staff_has_client(p.client_id);
$$;
create function set_beta_staff_access(person uuid,new_status text,clients uuid[],assigned_tasks uuid[]) returns void
language plpgsql security invoker set search_path=public as $$
begin
 if not is_admin() or new_status not in ('Active','Paused') then raise exception 'Invalid status or permission'; end if;
 perform 1 from profiles where id=person and role='staff' for update;
 if not found then raise exception 'Staff account does not exist'; end if;
 if exists(select 1 from tasks where id=any(assigned_tasks) and (not(client_id=any(clients)) or (assigned_to is not null and assigned_to<>person))) then
   raise exception 'Task access has changed; refresh and try again';
 end if;
 update profiles set status=new_status where id=person;
 delete from staff_allocations where staff_id=person and not(client_id=any(clients));
 insert into staff_allocations(staff_id,client_id) select person,unnest(clients) on conflict do nothing;
 update tasks set assigned_to=null where assigned_to=person and not(id=any(assigned_tasks));
 update tasks set assigned_to=person where id=any(assigned_tasks) and (assigned_to is null or assigned_to=person);
end;
$$;

create function public.hoa_record_task_completion() returns trigger language plpgsql set search_path='' as $$
begin
 if new.status='Completed' then new.completed_at:=coalesce(new.completed_at,now());
 else new.completed_at:=null; end if;
 return new;
end;
$$;
create trigger hoa_record_task_completion before insert or update of status on public.tasks
for each row execute function public.hoa_record_task_completion();
create table finance_usage (
 id boolean primary key default true check(id),
 phone_pct numeric(5,2) not null default 0 check(phone_pct between 0 and 100),
 internet_pct numeric(5,2) not null default 0 check(internet_pct between 0 and 100)
);
alter table finance_usage enable row level security;
grant select,insert,update on finance_usage to authenticated;
create policy finance_usage_admin on finance_usage to authenticated using (is_admin()) with check (is_admin());

-- Beta only. Staff access is read-only except for their existing time log action.
create policy staff_client_tasks on public.tasks for select to authenticated using (public.staff_has_client(client_id));
create policy staff_client_files on public.files for select to authenticated using (public.staff_has_client(client_id));
create policy staff_client_time on public.time_logs for select to authenticated using (public.staff_has_client(client_id));
create policy staff_client_time_reports on public.time_week_reports for select to authenticated using (public.staff_has_client(client_id));
create policy staff_client_leads on public.leads for select to authenticated using (public.staff_has_client(client_id));
create policy staff_client_performance on public.performance_reports for select to authenticated using (public.staff_has_client(client_id));

-- Restrict file paths to the two operational folders, excluding invoice PDFs.
create policy staff_client_operational_download on storage.objects for select to authenticated using (
  bucket_id='client-files' and (storage.foldername(name))[2] in ('files','time-reports')
  and public.staff_has_client(case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then ((storage.foldername(name))[1])::uuid else null end)
);

-- The original hub row stays admin-only. Explicitly allowlist operational fields.
create function public.staff_client_knowledge(wanted uuid)
returns table(details jsonb, checklist jsonb)
language sql stable security definer set search_path='' as $$
  select coalesce((
    select jsonb_object_agg(entry.key,entry.value)
    from jsonb_each(h.details) entry
    where entry.key in ('Business information','Contact details','Contracts','Messaging templates','Tone of voice',
      'Ideal client profiles','Coaching services','Discovery call availability','Time zones',
      'Client rules and restrictions','Important links','Frequently asked questions')
  ),'{}'::jsonb), h.checklist
  from public.client_hubs h where h.client_id=wanted and public.staff_has_client(wanted);
$$;
revoke execute on function public.staff_client_knowledge(uuid) from public,anon;
grant execute on function public.staff_client_knowledge(uuid) to authenticated;
-- Apply to Haus Of Assistants - Beta only.
create function public.beta_chat_allowed(sender uuid, recipient uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.profiles a cross join public.profiles b
    where a.id=sender and b.id=recipient and a.id<>b.id
      and a.status='Active' and b.status='Active'
      and (a.role='admin' or b.role='admin'
        or (a.role='staff' and b.role='client' and exists (
          select 1 from public.staff_allocations x where x.staff_id=a.id and x.client_id=b.client_id
        ))
        or (a.role='client' and b.role='staff' and exists (
          select 1 from public.staff_allocations x where x.staff_id=b.id and x.client_id=a.client_id
        )))
  );
$$;
create function public.beta_chat_contacts()
returns table(id uuid, full_name text, company_name text, role text)
language sql stable security definer set search_path='' as $$
  select p.id,p.full_name,p.company_name,p.role from public.profiles p
  where public.beta_chat_allowed(auth.uid(),p.id) order by p.full_name;
$$;
revoke execute on function public.beta_chat_allowed(uuid,uuid),public.beta_chat_contacts() from public,anon;
grant execute on function public.beta_chat_allowed(uuid,uuid),public.beta_chat_contacts() to authenticated;

create table public.beta_direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id),
  recipient_id uuid not null references public.profiles(id),
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index beta_direct_messages_participants on public.beta_direct_messages(sender_id,recipient_id,created_at);
alter table public.beta_direct_messages enable row level security;
revoke all on public.beta_direct_messages from anon,authenticated;
grant select on public.beta_direct_messages to authenticated;
grant insert(sender_id,recipient_id,body) on public.beta_direct_messages to authenticated;
create policy direct_messages_participants on public.beta_direct_messages for select to authenticated using (
  (sender_id=auth.uid() or recipient_id=auth.uid()) and public.beta_chat_allowed(sender_id,recipient_id)
);
create policy direct_messages_send on public.beta_direct_messages for insert to authenticated with check (
  sender_id=auth.uid() and public.beta_chat_allowed(sender_id,recipient_id)
);

-- Staff chat goes through the participant-scoped inbox.
create policy staff_client_upload_metadata on public.files for insert to authenticated with check (
  uploaded_by=auth.uid() and public.staff_has_client(client_id) and split_part(path,'/',1)=client_id::text
  and split_part(path,'/',2)='files'
);
create policy staff_client_upload_object on storage.objects for insert to authenticated with check (
  bucket_id='client-files' and (storage.foldername(name))[2]='files'
  and public.staff_has_client(case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then ((storage.foldername(name))[1])::uuid else null end)
);


create function public.publish_hoa_invoice(wanted uuid,attachment text) returns void
language plpgsql security invoker set search_path='' as $$
declare client uuid;
begin
 if not public.is_admin() then raise exception 'Administrator access required'; end if;
 select client_id into client from public.invoices where id=wanted and status='Draft' and generated is not null for update;
 if not found then raise exception 'The invoice is no longer a draft'; end if;
 if attachment !~ ('^'||client::text||'/invoices/[0-9a-f-]{36}[.]pdf$')
   or not exists(select 1 from storage.objects where bucket_id='client-files' and name=attachment) then
    raise exception 'The invoice PDF could not be verified';
 end if;
 update public.invoices set pdf_path=attachment,status='Outstanding' where id=wanted;
end;
$$;
revoke execute on function public.publish_hoa_invoice(uuid,text) from public,anon;
grant execute on function public.publish_hoa_invoice(uuid,text) to authenticated;
-- Staff use the existing encrypted vault only for current assignments.
create function public.staff_list_client_credentials(target_client_id uuid)
returns table(id uuid,label text,username text,website text,notes text)
language sql stable security definer set search_path='' as $$
 select c.id,c.label,c.username,c.website,c.notes from private.client_credentials c
 where c.client_id=target_client_id and public.staff_has_client(c.client_id)
 order by c.label,c.id;
$$;
create function public.staff_save_client_credential(target_client_id uuid,credential_id uuid,credential_label text,
 credential_username text,credential_password text,credential_website text,credential_notes text) returns uuid
language plpgsql security definer set search_path='' as $$
declare old_secret uuid; new_secret uuid; saved uuid;
begin
 if not public.staff_has_client(target_client_id) then raise exception 'Client vault access required'; end if;
 if length(btrim(coalesce(credential_label,''))) not between 1 and 140
    or length(coalesce(credential_password,''))>512 then raise exception 'Check the service name and password'; end if;
 if credential_id is not null then
   select secret_id into old_secret from private.client_credentials
   where id=credential_id and client_id=target_client_id for update;
   if not found then raise exception 'Credential unavailable'; end if;
 elsif coalesce(credential_password,'')='' then raise exception 'Password is required';
 end if;
 new_secret:=old_secret;
 if coalesce(credential_password,'')<>'' then new_secret:=vault.create_secret(credential_password); end if;
 if credential_id is null then
   insert into private.client_credentials(client_id,label,username,website,notes,secret_id,created_by)
   values(target_client_id,btrim(credential_label),coalesce(credential_username,''),coalesce(credential_website,''),coalesce(credential_notes,''),new_secret,auth.uid())
   returning id into saved;
 else
   update private.client_credentials set label=btrim(credential_label),username=coalesce(credential_username,''),
    website=coalesce(credential_website,''),notes=coalesce(credential_notes,''),secret_id=new_secret,updated_at=now() where id=credential_id;
   if new_secret<>old_secret then delete from vault.secrets where id=old_secret; end if;
   saved:=credential_id;
 end if;
 return saved;
end;
$$;
create function public.staff_reveal_client_credential(credential_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare value text;
begin
 select s.decrypted_secret into value from private.client_credentials c
 join vault.decrypted_secrets s on s.id=c.secret_id where c.id=credential_id and public.staff_has_client(c.client_id);
 if not found then raise exception 'Credential unavailable'; end if;
 return value;
end;
$$;
create function public.staff_delete_client_credential(credential_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare deleted_secret uuid;
begin
 delete from private.client_credentials c where c.id=credential_id and public.staff_has_client(c.client_id)
 returning secret_id into deleted_secret;
 if not found then raise exception 'Credential unavailable'; end if;
 delete from vault.secrets where id=deleted_secret;
end;
$$;
revoke execute on function public.staff_list_client_credentials(uuid),public.staff_save_client_credential(uuid,uuid,text,text,text,text,text),
 public.staff_reveal_client_credential(uuid),public.staff_delete_client_credential(uuid) from public,anon;
grant execute on function public.staff_list_client_credentials(uuid),public.staff_save_client_credential(uuid,uuid,text,text,text,text,text),
 public.staff_reveal_client_credential(uuid),public.staff_delete_client_credential(uuid) to authenticated;

create function archive_sunday_timesheets() returns void language sql security invoker set search_path=public as $$
 with period as (
   select date_trunc('week',now() at time zone 'Australia/Brisbane')::date as start_date
 ), reports as (
   select l.client_id, p.start_date, p.start_date+6 as end_date,
     sum(l.minutes)::integer as minutes,
     jsonb_build_object('client',c.full_name,'company',c.company_name,'package',c.package_name,'allocated',c.hours_per_week,
       'logs',jsonb_agg(jsonb_build_object('date',l.work_date,'description',l.description,'minutes',l.minutes) order by l.work_date,l.start_time)) as snapshot
   from period p join time_logs l on l.work_date between p.start_date and p.start_date+6
   join profiles c on c.client_id=l.client_id
   group by l.client_id,p.start_date,c.full_name,c.company_name,c.package_name,c.hours_per_week
 )
 insert into time_week_reports(client_id,week_start,week_end,total_minutes,snapshot)
 select client_id,start_date,end_date,minutes,snapshot from reports
 on conflict(client_id,week_start) do nothing;
$$;
revoke execute on function archive_sunday_timesheets() from public,anon,authenticated;
select cron.schedule('hoa-sunday-timesheets','59 13 * * 0','select public.archive_sunday_timesheets()');

commit;
