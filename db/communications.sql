-- Apply only when enabling the live feature. No automatic jobs.
create table public.hoa_communications (
 owner_id uuid not null references auth.users(id),
 id uuid not null,
 doc jsonb not null,
 updated timestamptz not null default now(),
 primary key(owner_id,id)
);
alter table public.hoa_communications enable row level security;
revoke all on public.hoa_communications from anon,authenticated,public;
grant select,insert,update on public.hoa_communications to service_role;
