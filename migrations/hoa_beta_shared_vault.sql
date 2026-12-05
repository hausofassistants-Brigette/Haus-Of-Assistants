-- Beta only. A credential belongs to a client workspace.
create table hoa_private.client_credentials (
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references public.profiles(client_id),
 label text not null, username text not null, website text not null, notes text not null,
 secret_id uuid not null unique
);
create function hoa_private.can_use_client_vault(wanted uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select public.is_admin() or public.staff_has_client(wanted)
   or coalesce(public.my_client_id()=wanted,false);
$$;
create function public.list_client_credentials(target_client_id uuid)
returns table(id uuid,label text,username text,website text,notes text)
language sql stable security definer set search_path='' as $$
 select c.id,c.label,c.username,c.website,c.notes from hoa_private.client_credentials c
 where c.client_id=target_client_id and hoa_private.can_use_client_vault(c.client_id)
 order by c.label,c.id;
$$;
create function public.save_client_credential(target_client_id uuid,credential_id uuid,credential_label text,
 credential_username text,credential_password text,credential_website text,credential_notes text) returns uuid
language plpgsql security definer set search_path='' as $$
declare old_secret uuid; new_secret uuid; saved uuid;
begin
 if not hoa_private.can_use_client_vault(target_client_id) then raise exception 'Client vault access required'; end if;
 if length(btrim(coalesce(credential_label,''))) not between 1 and 140
    or length(coalesce(credential_password,''))>512 then raise exception 'Check the service name and password'; end if;
 if credential_id is not null then
   select secret_id into old_secret from hoa_private.client_credentials
   where id=credential_id and client_id=target_client_id for update;
   if not found then raise exception 'Credential unavailable'; end if;
 elsif coalesce(credential_password,'')='' then raise exception 'Password is required';
 end if;
 new_secret:=old_secret;
 if coalesce(credential_password,'')<>'' then new_secret:=vault.create_secret(credential_password); end if;
 if credential_id is null then
   insert into hoa_private.client_credentials(client_id,label,username,website,notes,secret_id)
   values(target_client_id,btrim(credential_label),coalesce(credential_username,''),coalesce(credential_website,''),coalesce(credential_notes,''),new_secret)
   returning id into saved;
 else
   update hoa_private.client_credentials set label=btrim(credential_label),username=coalesce(credential_username,''),
    website=coalesce(credential_website,''),notes=coalesce(credential_notes,''),secret_id=new_secret where id=credential_id;
   if new_secret<>old_secret then delete from vault.secrets where id=old_secret; end if;
   saved:=credential_id;
 end if;
 return saved;
end;
$$;
create function public.reveal_client_credential(credential_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare value text;
begin
 select s.decrypted_secret into value from hoa_private.client_credentials c
 join vault.decrypted_secrets s on s.id=c.secret_id where c.id=credential_id and hoa_private.can_use_client_vault(c.client_id);
 if not found then raise exception 'Credential unavailable'; end if;
 return value;
end;
$$;
create function public.delete_client_credential(credential_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare deleted_secret uuid;
begin
 delete from hoa_private.client_credentials c where c.id=credential_id and hoa_private.can_use_client_vault(c.client_id)
 returning secret_id into deleted_secret;
 if not found then raise exception 'Credential unavailable'; end if;
 delete from vault.secrets where id=deleted_secret;
end;
$$;
revoke execute on function public.list_client_credentials(uuid),public.save_client_credential(uuid,uuid,text,text,text,text,text),
 public.reveal_client_credential(uuid),public.delete_client_credential(uuid) from public,anon;
grant execute on function public.list_client_credentials(uuid),public.save_client_credential(uuid,uuid,text,text,text,text,text),
 public.reveal_client_credential(uuid),public.delete_client_credential(uuid) to authenticated;
revoke all on public.beta_password_requests from anon,authenticated;
revoke execute on function public.beta_password_granted(uuid),public.beta_approve_password(uuid,text),public.beta_reveal_password(uuid) from public,anon,authenticated;
