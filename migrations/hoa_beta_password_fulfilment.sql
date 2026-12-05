-- Beta only. Passwords are encrypted in Vault; request rows store no credential.
create extension if not exists supabase_vault with schema vault;
create schema if not exists hoa_private;
revoke all on schema hoa_private from public,anon,authenticated;
create table hoa_private.password_grants (
  request_id uuid primary key references public.beta_password_requests(id),
  secret_id uuid not null,
  granted_by uuid not null references public.profiles(id),
  granted_at timestamptz not null default now()
);
create function public.beta_password_granted(wanted uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from hoa_private.password_grants g join public.beta_password_requests r on r.id=g.request_id
    where g.request_id=wanted and r.status='Approved'
      and (public.is_admin() or (r.requested_by=auth.uid() and public.staff_has_client(r.client_id)))
  );
$$;
create function public.beta_approve_password(wanted uuid, credential text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.beta_password_requests; secret uuid;
begin
  if not public.is_admin() then raise exception 'Administrator access required'; end if;
  if credential is null or length(btrim(credential)) not between 1 and 512 then raise exception 'Enter a test password of up to 512 characters'; end if;
  select * into r from public.beta_password_requests where id=wanted for update;
  if not found or r.status not in ('Pending','Approved')
    or exists(select 1 from hoa_private.password_grants where request_id=wanted) then
    raise exception 'This request cannot be approved';
  end if;
  if not exists (select 1 from public.staff_allocations a join public.profiles p on p.id=a.staff_id
    where a.staff_id=r.requested_by and a.client_id=r.client_id and p.status='Active' and p.role='staff') then
    raise exception 'The requester must be active and assigned to this client';
  end if;
  secret := vault.create_secret(credential);
  insert into hoa_private.password_grants(request_id,secret_id,granted_by) values (wanted,secret,auth.uid());
  update public.beta_password_requests set status='Approved' where id=wanted;
end;
$$;
create function public.beta_reveal_password(wanted uuid) returns text
language plpgsql security definer set search_path='' as $$
declare value text;
begin
  select s.decrypted_secret into value
  from public.beta_password_requests r join hoa_private.password_grants g on g.request_id=r.id
  join vault.decrypted_secrets s on s.id=g.secret_id
  where r.id=wanted and r.status='Approved' and r.requested_by=auth.uid() and public.staff_has_client(r.client_id);
  if not found then raise exception 'No approved password is available for this request'; end if;
  return value;
end;
$$;
revoke execute on function public.beta_password_granted(uuid),public.beta_approve_password(uuid,text),public.beta_reveal_password(uuid) from public,anon;
grant execute on function public.beta_password_granted(uuid),public.beta_approve_password(uuid,text),public.beta_reveal_password(uuid) to authenticated;
