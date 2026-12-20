-- Documents the December 19, 2026 production incident containment.
-- This records the containment that was already applied in production.
-- Do not apply this file again to production.
-- Safe to apply to the disposable isolated database so local tests match production.
--
-- Confirmed production state:
--   RLS is enabled on participants and student_family_links.
--   Eight previous permissive policies used unrestricted true conditions.
--   Anonymous and authenticated SELECT, INSERT, UPDATE, DELETE, and TRUNCATE are revoked.
--   Service-role permissions remain intact.
--   Restrictive policies incident_containment_deny_clients use a false condition.
--
-- Rollback must never restore those permissive policies or the revoked grants.

alter table public.participants enable row level security;
alter table public.student_family_links enable row level security;

revoke select, insert, update, delete, truncate
  on table public.participants
  from public, anon, authenticated;

revoke select, insert, update, delete, truncate
  on table public.student_family_links
  from public, anon, authenticated;

drop policy if exists "participants_anon_select" on public.participants;
drop policy if exists "participants_anon_insert" on public.participants;
drop policy if exists "participants_anon_update" on public.participants;
drop policy if exists "student_family_links_anon_select" on public.student_family_links;
drop policy if exists "student_family_links_anon_insert" on public.student_family_links;
drop policy if exists "student_family_links_anon_update" on public.student_family_links;

drop policy if exists incident_containment_deny_clients on public.participants;
create policy incident_containment_deny_clients
  on public.participants
  as restrictive
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists incident_containment_deny_clients on public.student_family_links;
create policy incident_containment_deny_clients
  on public.student_family_links
  as restrictive
  for all
  to anon, authenticated
  using (false)
  with check (false);

grant select, insert, update, delete on table public.participants to service_role;
grant select, insert, update, delete on table public.student_family_links to service_role;
