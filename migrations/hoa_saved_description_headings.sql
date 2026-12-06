alter table public.saved_time_descriptions
  add column heading text,
  add constraint saved_time_descriptions_heading_length
    check (heading is null or char_length(btrim(heading)) between 1 and 100);
