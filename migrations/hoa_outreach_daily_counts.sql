create table public.outreach_daily_counts (
  client_id uuid not null references public.profiles(client_id),
  work_date date not null,
  new_leads integer not null default 0 check (new_leads >= 0),
  replies integer not null default 0 check (replies >= 0),
  active_conversations integer not null default 0 check (active_conversations >= 0),
  follow_ups integer not null default 0 check (follow_ups >= 0),
  calls_offered integer not null default 0 check (calls_offered >= 0),
  calls_booked integer not null default 0 check (calls_booked >= 0),
  conversions integer not null default 0 check (conversions >= 0),
  primary key (client_id, work_date)
);
alter table public.outreach_daily_counts enable row level security;
grant select, insert, update on public.outreach_daily_counts to authenticated;
create policy outreach_counts_admin on public.outreach_daily_counts
  to authenticated using (public.is_admin()) with check (public.is_admin());
create policy outreach_counts_staff_read on public.outreach_daily_counts
  for select to authenticated using (public.staff_has_client(client_id));
