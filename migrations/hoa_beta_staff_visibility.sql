-- Beta only. Staff access is read-only except for their existing time log action.
create policy staff_client_tasks on public.tasks for select to authenticated using (public.staff_has_client(client_id));
create policy staff_client_messages on public.messages for select to authenticated using (public.staff_has_client(client_id));
create policy staff_client_files on public.files for select to authenticated using (public.staff_has_client(client_id));
create policy staff_client_time on public.time_logs for select to authenticated using (public.staff_has_client(client_id));
create policy staff_client_time_reports on public.time_week_reports for select to authenticated using (public.staff_has_client(client_id));
create policy staff_client_leads on public.leads for select to authenticated using (public.staff_has_client(client_id));
create policy staff_client_performance on public.performance_reports for select to authenticated using (public.staff_has_client(client_id));

-- Restrict file paths to the two operational folders, excluding invoice PDFs.
create policy staff_client_operational_download on storage.objects for select to authenticated using (
  bucket_id='client-files' and (storage.foldername(name))[2] in ('files','time-reports')
  and public.staff_has_client(case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then ((storage.foldername(name))[1])::uuid else null end)
);

-- The original hub row stays admin-only. Explicitly allowlist operational fields.
create function public.staff_client_knowledge(wanted uuid)
returns table(details jsonb, checklist jsonb)
language sql stable security definer set search_path='' as $$
  select coalesce((
    select jsonb_object_agg(entry.key,entry.value)
    from jsonb_each(h.details) entry
    where entry.key in ('Business information','Contact details','Contracts','Messaging templates','Tone of voice',
      'Ideal client profiles','Coaching services','Discovery call availability','Time zones',
      'Client rules and restrictions','Important links','Frequently asked questions')
  ),'{}'::jsonb), h.checklist
  from public.client_hubs h where h.client_id=wanted and public.staff_has_client(wanted);
$$;
revoke execute on function public.staff_client_knowledge(uuid) from public,anon;
grant execute on function public.staff_client_knowledge(uuid) to authenticated;
