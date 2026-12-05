-- Extend the beta invoice states to restore the original partial-payment option.
alter table public.invoices drop constraint invoices_status_check;
alter table public.invoices add constraint invoices_status_check
  check (status in ('Draft','Unpaid','Outstanding','Paid','Overdue','Partially Paid'));
