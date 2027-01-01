-- HOA security hardening: access rules only; no customer or storage data changes.
-- Keep existing permissive policies and add restrictive gates (AND, never OR).
create policy hoa_secure_client_file_insert on storage.objects as restrictive for insert to authenticated
with check (bucket_id is distinct from 'client-files' or public.is_admin() or
  (split_part(name,'/',2)='files' and
   (split_part(name,'/',1)=public.my_client_id()::text or
    public.staff_has_client(case when split_part(name,'/',1) ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then split_part(name,'/',1)::uuid end))));
create policy hoa_secure_client_file_update on storage.objects as restrictive for update to authenticated
using (bucket_id is distinct from 'client-files' or public.is_admin() or
  (split_part(name,'/',2)='files' and owner_id=auth.uid()::text))
with check (bucket_id is distinct from 'client-files' or public.is_admin() or
  (split_part(name,'/',2)='files' and owner_id=auth.uid()::text));
create policy hoa_secure_client_file_delete on storage.objects as restrictive for delete to authenticated
using (bucket_id is distinct from 'client-files' or public.is_admin() or
  (split_part(name,'/',2)='files' and owner_id=auth.uid()::text));

-- Bind file metadata to the actual uploader and to the same authorized client's
-- ordinary files directory. The existing rename workflow moves the owned object
-- first, then updates the path, so only validate the new path's actual owner.
create policy hoa_secure_file_metadata_insert on public.files as restrictive for insert to authenticated
with check (public.is_admin() or (uploaded_by=auth.uid() and
  (client_id=public.my_client_id() or public.staff_has_client(client_id)) and
  split_part(path,'/',1)=client_id::text and split_part(path,'/',2)='files' and
  exists(select 1 from storage.objects o where o.bucket_id='client-files' and o.name=files.path and o.owner_id=auth.uid()::text)));
create policy hoa_secure_file_metadata_update on public.files as restrictive for update to authenticated
using (public.is_admin() or (uploaded_by=auth.uid() and
  (client_id=public.my_client_id() or public.staff_has_client(client_id))))
with check (public.is_admin() or (uploaded_by=auth.uid() and
  (client_id=public.my_client_id() or public.staff_has_client(client_id)) and
  split_part(path,'/',1)=client_id::text and split_part(path,'/',2)='files' and
  exists(select 1 from storage.objects o where o.bucket_id='client-files' and o.name=files.path and o.owner_id=auth.uid()::text)));
create policy hoa_secure_file_metadata_delete on public.files as restrictive for delete to authenticated
using (public.is_admin() or (uploaded_by=auth.uid() and
  (client_id=public.my_client_id() or public.staff_has_client(client_id))));

create policy hoa_secure_message_update on public.messages as restrictive for update to authenticated
using (public.is_admin() or (sender_id=auth.uid() and client_id=public.my_client_id()))
with check (public.is_admin() or (sender_id=auth.uid() and client_id=public.my_client_id()));
create policy hoa_secure_message_delete on public.messages as restrictive for delete to authenticated
using (public.is_admin() or (sender_id=auth.uid() and client_id=public.my_client_id()));

-- Do not permit sessions for non-active administrators to exercise admin access.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path to 'public'
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and status='Active'); $$;

-- Trigger functions cannot be called as ordinary RPCs; remove needless grants.
-- Keep policy helpers and authenticated user-facing RPCs intact.
do $$
declare f record;
begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prorettype='trigger'::regtype
   and p.proname in ('enforce_client_profile_update','enforce_client_task_update','handle_new_user','protect_client_profile_fields','touch_updated_at')
 loop
  execute format('revoke execute on function %s from public, anon, authenticated',f.signature);
 end loop;
 if to_regprocedure('public.touch_updated_at()') is not null then
  execute 'alter function public.touch_updated_at() set search_path to public, pg_temp';
 end if;
end $$;
revoke execute on function public.get_portal_identities(uuid[]) from public, anon;
grant execute on function public.get_portal_identities(uuid[]) to authenticated;
revoke execute on function public.mark_messages_read(uuid) from public, anon;
grant execute on function public.mark_messages_read(uuid) to authenticated;
revoke execute on function public.staff_client_labels() from public, anon;
grant execute on function public.staff_client_labels() to authenticated;
