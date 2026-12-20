-- Prepared waitlist abuse protection. Do not apply without explicit approval.
-- December 20, 2026.
-- Keeps pilot_waitlist insert-only for anon and authenticated.
-- Does not grant SELECT, UPDATE, or DELETE to browser roles.

alter table public.pilot_waitlist
  drop constraint if exists pilot_waitlist_parent_email_format;

alter table public.pilot_waitlist
  add constraint pilot_waitlist_parent_email_format
  check (parent_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$');

alter table public.pilot_waitlist
  drop constraint if exists pilot_waitlist_interest_type_allowed;

alter table public.pilot_waitlist
  add constraint pilot_waitlist_interest_type_allowed
  check (interest_type in ('focus_flame_lab', 'b4_tools', 'general_pilot'));

alter table public.pilot_waitlist
  drop constraint if exists pilot_waitlist_parent_name_present;

alter table public.pilot_waitlist
  add constraint pilot_waitlist_parent_name_present
  check (length(btrim(parent_name)) between 1 and 160);

alter table public.pilot_waitlist
  drop constraint if exists pilot_waitlist_source_present;

alter table public.pilot_waitlist
  add constraint pilot_waitlist_source_present
  check (length(btrim(source)) between 1 and 80);
