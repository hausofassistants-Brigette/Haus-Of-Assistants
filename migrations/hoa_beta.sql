-- Apply after schema.sql. Test data is provisioned independently.
alter table profiles add column avatar_path text, add column billing_address text not null default '';
alter table profiles drop constraint profiles_role_check, add check (role in ('admin','client','staff'));
alter table profiles drop constraint profiles_status_check, add check (status in ('Active','Paused','Closed','Archived'));
alter table tasks add column created_by uuid references auth.users, add column assigned_to uuid references auth.users, add column completed_at timestamptz;
alter table messages add column read_at timestamptz;
alter table invoices add column pdf_path text, add column amount_paid numeric(12,2) not null default 0,
  add column created_by uuid references auth.users, add column paid_at timestamptz, add column generated jsonb;
alter table invoices drop constraint invoices_status_check, add check (status in ('Draft','Unpaid','Outstanding','Paid','Overdue'));
create unique index generated_invoice_number on invoices(invoice_number) where generated is not null;
drop policy invoices_select on invoices;
create policy invoices_select on invoices for select to authenticated using
  (is_admin() or (status <> 'Draft' and client_id=my_client_id()));

create table staff_allocations (
  staff_id uuid references profiles(id) on delete cascade,
  client_id uuid references profiles(client_id) on delete cascade,
  primary key(staff_id, client_id)
);
create function staff_has_client(wanted uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from staff_allocations a join profiles p on p.id=a.staff_id
    where p.id=auth.uid() and p.role='staff' and p.status='Active' and a.client_id=wanted);
$$;
create or replace function is_admin() returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from profiles where id=auth.uid() and role='admin' and status='Active');
$$;
create or replace function my_client_id() returns uuid language sql stable security definer set search_path=public as $$
  select client_id from profiles where id=auth.uid() and role='client' and status='Active';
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
create policy staff_assigned_tasks on tasks for select to authenticated using (assigned_to=auth.uid() and staff_has_client(client_id));

create table time_logs (
 id uuid primary key default gen_random_uuid(), client_id uuid not null references profiles(client_id),
 work_date date not null, description text not null, start_time time not null, end_time time not null,
 minutes integer not null check(minutes>0), created_by uuid references auth.users, created_at timestamptz default now(),
 billing text not null default 'Included' check(billing in ('Included','Additional','Unbilled'))
);
create table time_week_reports (
 id uuid primary key default gen_random_uuid(), client_id uuid not null references profiles(client_id),
 week_start date not null, week_end date not null, total_minutes integer not null, pdf_path text not null,
 created_by uuid references auth.users, created_at timestamptz default now(), unique(client_id,week_start)
);
create table client_private_notes (client_id uuid primary key references profiles(client_id), notes text not null default '', updated_at timestamptz default now(), updated_by uuid references auth.users);
create table admin_notifications (id uuid primary key default gen_random_uuid(), title text not null, body text, event_type text, client_id uuid, source_id uuid, is_read boolean default false, created_at timestamptz default now());
create table finance_expenses (id uuid primary key default gen_random_uuid(), expense_date date not null, supplier text not null, category text not null, amount numeric(12,2) not null check(amount>=0), business_use_pct numeric(5,2) not null check(business_use_pct between 0 and 100), description text, receipt_path text, created_by uuid references auth.users);
create table finance_tax_transfers (id uuid primary key default gen_random_uuid(), transfer_date date not null, direction text not null, amount numeric(12,2) not null check(amount>=0), note text, created_by uuid references auth.users);
create table invoice_brand (id boolean primary key default true check(id), details jsonb not null);
create table simulated_email (
 id uuid primary key default gen_random_uuid(), invoice_id uuid references invoices on delete set null, recipient text not null,
 subject text not null, body text not null, status text not null default 'Simulated', created_at timestamptz not null default now()
);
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
 foreach t in array array['staff_allocations','time_logs','time_week_reports','client_private_notes','admin_notifications','finance_expenses','finance_tax_transfers','invoice_brand','simulated_email','saved_time_descriptions','leads','lead_events','client_hubs','performance_reports','activity_history'] loop
   execute format('alter table public.%I enable row level security',t);
   execute format('grant select, insert, update, delete on public.%I to authenticated',t);
   execute format('create policy admin_only on public.%I to authenticated using (public.is_admin()) with check (public.is_admin())',t);
 end loop;
end;
$$;
grant select, insert, update, delete on profiles,tasks,messages,files,invoices to authenticated;
grant usage, select on sequence lead_events_id_seq,activity_history_id_seq to authenticated;
create policy client_time_read on time_logs for select to authenticated using (client_id=my_client_id());
create policy staff_time_read on time_logs for select to authenticated using (created_by=auth.uid() and staff_has_client(client_id));
create policy staff_time_insert on time_logs for insert to authenticated with check (created_by=auth.uid() and staff_has_client(client_id));
create policy staff_allocations_read on staff_allocations for select to authenticated using (staff_id=auth.uid() and staff_has_client(client_id));
create policy client_time_reports_read on time_week_reports for select to authenticated using (client_id=my_client_id());
create policy files_update on files for update to authenticated using (is_admin() or uploaded_by=auth.uid()) with check (is_admin() or (uploaded_by=auth.uid() and client_id=my_client_id()));
create policy client_files_update on storage.objects for update to authenticated using
 (bucket_id='client-files' and (is_admin() or (storage.foldername(name))[1]=my_client_id()::text))
 with check (bucket_id='client-files' and (is_admin() or (storage.foldername(name))[1]=my_client_id()::text));
insert into storage.buckets(id,name,public) values ('finance-receipts','finance-receipts',false),('avatars','avatars',false);
create policy finance_receipts_admin on storage.objects for all to authenticated using
 (bucket_id='finance-receipts' and is_admin()) with check(bucket_id='finance-receipts' and is_admin());
create policy avatars_self on storage.objects for all to authenticated using
 (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text)
 with check(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);

create function get_portal_identities(user_ids uuid[]) returns table(id uuid, full_name text, role text, avatar_path text)
language sql stable security definer set search_path=public as $$
 select p.id,p.full_name,p.role,p.avatar_path from profiles p where p.id=any(user_ids)
   and (is_admin() or p.id=auth.uid() or (my_client_id() is not null and p.role='admin'));
$$;
create function publish_beta_invoice(wanted uuid) returns void language plpgsql security invoker set search_path=public as $$
declare invoice invoices%rowtype; recipient_email text;
begin
 if not is_admin() then raise exception 'Administrator access required'; end if;
 update invoices set status=case when due_date < (now() at time zone 'Australia/Brisbane')::date then 'Overdue' else 'Unpaid' end
 where id=wanted and status='Draft' and generated is not null returning * into invoice;
 if not found then raise exception 'The draft has already changed'; end if;
 select email into recipient_email from profiles where client_id=invoice.client_id;
 insert into simulated_email(invoice_id, recipient, subject, body)
 values(invoice.id,recipient_email,'Your invoice '||invoice.invoice_number||' | Haus of Assistants',
   format(E'Hello,\n\nYour invoice %s for AUD %s is available in the portal. Payment is due %s.\n\nThank you for your business x\nHaus of Assistants',
     invoice.invoice_number,invoice.amount,invoice.due_date));
 insert into activity_history(action) values ('Published test invoice '||invoice.invoice_number);
end;
$$;

create policy published_invoice_brand on invoice_brand for select to authenticated using (
  exists (select 1 from invoices where client_id=my_client_id() and status <> 'Draft' and generated is not null)
);

create function update_beta_invoice_payment(wanted uuid, new_status text) returns void
language plpgsql security invoker set search_path=public as $$
declare invoice invoices%rowtype;
begin
 if not is_admin() or new_status not in ('Unpaid','Paid','Overdue') then raise exception 'Invalid status or permission'; end if;
 update invoices set status=new_status,
   amount_paid=case when new_status='Paid' then amount else 0 end,
   paid_at=case when new_status='Paid' then coalesce(paid_at,now()) else null end
 where id=wanted and status<>'Draft' and status<>new_status returning * into invoice;
 if found and new_status='Paid' then
   insert into simulated_email(invoice_id,recipient,subject,body)
   select invoice.id,email,'Payment received for '||invoice.invoice_number,
     'Thank you for your payment of AUD '||invoice.amount||' for invoice '||invoice.invoice_number||'.'
   from profiles where client_id=invoice.client_id;
 end if;
end;
$$;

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

alter table tasks add column recurring_days text[] not null default '{}', add column recurring_end_date date,
 add column recurring_indefinite boolean not null default false, add column recurrence_group uuid,
 add column recurrence_template boolean not null default false;
create function track_task_completion() returns trigger language plpgsql set search_path=public as $$
begin
 if current_user='authenticated' and not is_admin() then
   if tg_op='UPDATE' then
     if (to_jsonb(new)-array['title','description']) <> (to_jsonb(old)-array['title','description']) then
       raise exception 'Clients can only update the title and description';
     end if;
   elsif new.assigned_to is not null or new.status <> 'Not Started' or new.actual_hours <> 0 then
     raise exception 'Invalid client task settings';
   end if;
 end if;
 if new.status = 'Completed' then new.completed_at := coalesce(new.completed_at,now());
 else new.completed_at := null;
 end if;
 return new;
end;
$$;
create trigger track_task_completion before insert or update on tasks for each row execute function track_task_completion();
create function mark_messages_read(target_client_id uuid) returns void language sql security definer set search_path=public as $$
 update messages set read_at=now() where client_id=target_client_id and sender_id<>auth.uid()
   and read_at is null and (is_admin() or target_client_id=my_client_id());
$$;

create table finance_usage (
 id boolean primary key default true check(id),
 phone_pct numeric(5,2) not null default 0 check(phone_pct between 0 and 100),
 internet_pct numeric(5,2) not null default 0 check(internet_pct between 0 and 100)
);
alter table finance_usage enable row level security;
grant select,insert,update on finance_usage to authenticated;
create policy finance_usage_admin on finance_usage to authenticated using (is_admin()) with check (is_admin());

-- This RPC intentionally accepts only fictional test addresses. It creates a
-- confirmed account directly and therefore does not use the mail provider.
create function create_beta_account(test_email text, test_name text, test_role text, test_company text,
    test_phone text default '', test_package text default 'Essential', test_hours numeric default 3)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare uid uuid := gen_random_uuid(); password text := encode(gen_random_bytes(18),'hex');
begin
 if not is_admin() then raise exception 'Administrator access required'; end if;
 if test_role not in ('client','staff') or test_email !~ '^[a-z0-9._+-]+@hoa-beta[.]example$' then
   raise exception 'Use an @hoa-beta.example fictional address and select client or staff';
 end if;
 insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
   raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new)
 values ('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',test_email,
   crypt(password,gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
 insert into auth.identities(provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
 values(uid::text,uid,jsonb_build_object('sub',uid,'email',test_email,'email_verified',true),'email',now(),now(),now());
 insert into profiles(id,email,full_name,company_name,phone,role,package_name,hours_per_week)
 values(uid,test_email,test_name,test_company,test_phone,test_role,test_package,test_hours);
 return jsonb_build_object('email',test_email,'password',password);
end;
$$;
revoke execute on function create_beta_account(text,text,text,text,text,text,numeric) from public,anon;
grant execute on function create_beta_account(text,text,text,text,text,text,numeric) to authenticated;
