-- The profiles_touch trigger updates updated_at before this access check runs.
create or replace function public.protect_profile_access()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and not is_admin()
      and (to_jsonb(new) - array['full_name','company_name','phone','avatar_path','updated_at'])
      <> (to_jsonb(old) - array['full_name','company_name','phone','avatar_path','updated_at']) then
    raise exception 'Only an administrator can change access settings';
  end if;
  return new;
end;
$$;
