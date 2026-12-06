create table public.staff_chat_permissions (
  staff_id uuid primary key references public.profiles(id) on delete cascade,
  can_message_clients boolean not null
);

alter table public.staff_chat_permissions enable row level security;
revoke all on public.staff_chat_permissions from public, anon, authenticated;
grant select, insert, update on public.staff_chat_permissions to authenticated;
create policy staff_chat_permissions_read on public.staff_chat_permissions
  for select to authenticated using (staff_id = auth.uid() or public.is_admin());
create policy staff_chat_permissions_insert on public.staff_chat_permissions
  for insert to authenticated with check (public.is_admin());
create policy staff_chat_permissions_update on public.staff_chat_permissions
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create function public.save_staff_access_with_chat(
  person uuid, new_status text, clients uuid[], assigned_tasks uuid[], allow_client_messages boolean
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Only administrators can manage staff access.' using errcode = '42501';
  end if;
  perform public.set_beta_staff_access(person, new_status, clients, assigned_tasks);
  insert into public.staff_chat_permissions (staff_id, can_message_clients)
  values (person, allow_client_messages)
  on conflict (staff_id) do update set can_message_clients = excluded.can_message_clients;
end;
$$;
revoke execute on function public.save_staff_access_with_chat(uuid,text,uuid[],uuid[],boolean)
  from public, anon;
grant execute on function public.save_staff_access_with_chat(uuid,text,uuid[],uuid[],boolean)
  to authenticated;

create function public.staff_client_message_allowed(recipient uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and not exists (
    select 1
    from public.staff_chat_permissions permission
    join public.profiles sender on sender.id = permission.staff_id
    join public.profiles target on target.id = recipient
    where sender.id = auth.uid() and sender.role = 'staff' and target.role = 'client'
      and not permission.can_message_clients
  );
$$;
revoke execute on function public.staff_client_message_allowed(uuid) from public, anon;
grant execute on function public.staff_client_message_allowed(uuid) to authenticated;

create policy staff_client_message_permission on public.beta_direct_messages
  as restrictive for insert to authenticated
  with check (public.staff_client_message_allowed(recipient_id));
