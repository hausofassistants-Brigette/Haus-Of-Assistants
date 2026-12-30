-- Separate delivery email from account/login identity. Null uses the original email.
alter table public.profiles add column if not exists billing_email text;
alter table public.profiles add constraint profiles_billing_email_format check (
  billing_email is null or (
    char_length(billing_email) <= 254 and billing_email = btrim(billing_email)
    and billing_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  )
);
comment on column public.profiles.billing_email is 'Optional admin-managed destination for client invoice and communication emails. Not a login identifier.';
-- Existing protect_profile_access triggers deny non-admin edits to fields outside their basic contact allowlist.
alter table if exists public.invoice_email_deliveries add column if not exists recipient_email text;
alter table if exists public.invoice_manual_email_log add column if not exists recipient_email text;
