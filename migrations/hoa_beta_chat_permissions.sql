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
drop policy if exists staff_client_messages on public.messages;
create policy staff_client_upload_metadata on public.files for insert to authenticated with check (
  uploaded_by=auth.uid() and public.staff_has_client(client_id) and split_part(path,'/',1)=client_id::text
  and split_part(path,'/',2)='files'
);
create policy staff_client_upload_object on storage.objects for insert to authenticated with check (
  bucket_id='client-files' and (storage.foldername(name))[2]='files'
  and public.staff_has_client(case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then ((storage.foldername(name))[1])::uuid else null end)
);

create table public.beta_password_requests (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid not null default auth.uid() references public.profiles(id),
  client_id uuid not null references public.profiles(client_id),
  service text not null check (length(btrim(service)) between 1 and 120),
  reason text not null check (length(btrim(reason)) between 1 and 800),
  status text not null default 'Pending' check (status in ('Pending','Approved','Declined')),
  created_at timestamptz not null default now()
);
alter table public.beta_password_requests enable row level security;
revoke all on public.beta_password_requests from anon,authenticated;
grant select on public.beta_password_requests to authenticated;
grant insert(client_id,service,reason),update(status) on public.beta_password_requests to authenticated;
create policy password_requests_read on public.beta_password_requests for select to authenticated using (
  public.is_admin() or (requested_by=auth.uid() and public.staff_has_client(client_id))
);
create policy password_requests_create on public.beta_password_requests for insert to authenticated with check (
  requested_by=auth.uid() and public.staff_has_client(client_id) and status='Pending'
);
create policy password_requests_decide on public.beta_password_requests for update to authenticated using (
  public.is_admin() and status='Pending'
) with check (public.is_admin() and status in ('Approved','Declined'));
create policy staff_unlinked_upload_cleanup on storage.objects for delete to authenticated using (
  bucket_id='client-files' and (storage.foldername(name))[2]='files' and owner_id=auth.uid()::text
  and public.staff_has_client(case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then ((storage.foldername(name))[1])::uuid else null end)
  and not exists (select 1 from public.files where path=storage.objects.name)
);
