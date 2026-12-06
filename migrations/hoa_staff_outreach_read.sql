-- Outreach history follows the same assigned-client scope as the lead itself.
create policy staff_client_lead_events on public.lead_events
for select to authenticated
using (
  exists (
    select 1 from public.leads lead
    where lead.id = lead_id and public.staff_has_client(lead.client_id)
  )
);
