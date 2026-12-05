-- Apply and commit before hoa_production_candidate.sql so its policies can use the enum value.
alter type public.user_role add value if not exists 'staff';
