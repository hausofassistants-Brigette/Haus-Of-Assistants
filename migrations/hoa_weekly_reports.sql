-- Run only after the beta schema. Supabase Cron uses UTC.
create extension if not exists pg_cron;
alter table time_week_reports alter column pdf_path drop not null;
alter table time_week_reports add column snapshot jsonb;

create function archive_sunday_timesheets() returns void language sql security invoker set search_path=public as $$
 with period as (
   select date_trunc('week',now() at time zone 'Australia/Brisbane')::date as start_date
 ), reports as (
   select l.client_id, p.start_date, p.start_date+6 as end_date,
     sum(l.minutes)::integer as minutes,
     jsonb_build_object('client',c.full_name,'company',c.company_name,'package',c.package_name,'allocated',c.hours_per_week,
       'logs',jsonb_agg(jsonb_build_object('date',l.work_date,'description',l.description,'minutes',l.minutes) order by l.work_date,l.start_time)) as snapshot
   from period p join time_logs l on l.work_date between p.start_date and p.start_date+6
   join profiles c on c.client_id=l.client_id
   group by l.client_id,p.start_date,c.full_name,c.company_name,c.package_name,c.hours_per_week
 )
 insert into time_week_reports(client_id,week_start,week_end,total_minutes,snapshot)
 select client_id,start_date,end_date,minutes,snapshot from reports
 on conflict(client_id,week_start) do nothing;
$$;
revoke execute on function archive_sunday_timesheets() from public,anon,authenticated;
select cron.schedule('hoa-beta-sunday-timesheets','59 13 * * 0','select public.archive_sunday_timesheets()');
