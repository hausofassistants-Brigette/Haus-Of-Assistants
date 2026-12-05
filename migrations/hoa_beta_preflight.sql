-- Include this guard at the beginning of the same migration transaction.
-- The caller must also explicitly select the Haus Of Assistants - Beta project.
do $$
begin
  if exists (
    select 1 from pg_catalog.pg_class relation
    join pg_catalog.pg_namespace namespace on namespace.oid=relation.relnamespace
    where namespace.nspname='public' and relation.relkind in ('r','p')
  ) or exists (select 1 from auth.users)
    or exists (select 1 from storage.buckets where id in ('client-files','finance-receipts','avatars')) then
    raise exception 'HOA Beta setup requires an empty application schema, no auth users, and no HOA storage buckets';
  end if;
end;
$$;
