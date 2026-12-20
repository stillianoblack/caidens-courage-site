-- Targeted family/student access lockdown proposal.
-- Disposable/local review only. Do not apply to production without separate approval.
-- Production metadata is still required before any production change.
--
-- Compatibility:
--   Browser clients currently read participants and student_family_links with the anon key.
--   Server functions using the service role continue to work.
--   Student PIN login, facilitator roster, B-4, and family progress that still depend on
--   direct browser table access will fail closed until those reads move server-side.
--
-- Keep existing uniqueness constraints. Do not drop student_family_links_student_camp_unique.

alter table public.student_family_links enable row level security;
alter table public.student_family_links force row level security;
alter table public.participants enable row level security;
alter table public.participants force row level security;

drop policy if exists "student_family_links_anon_select" on public.student_family_links;
drop policy if exists "student_family_links_anon_insert" on public.student_family_links;
drop policy if exists "student_family_links_anon_update" on public.student_family_links;
drop policy if exists "participants_anon_insert" on public.participants;
drop policy if exists "participants_anon_select" on public.participants;
drop policy if exists "participants_anon_update" on public.participants;

revoke all on table public.student_family_links from public, anon, authenticated;
revoke all on table public.participants from public, anon, authenticated;

grant select, insert, update, delete on table public.student_family_links to service_role;
grant select, insert, update, delete on table public.participants to service_role;

revoke select (
  family_claim_code,
  family_claim_code_created_at,
  family_claim_code_used_at,
  family_claim_code_expires_at,
  family_claim_code_revoked_at,
  guardian_email,
  guardian_phone,
  student_pin_hash,
  student_pin_fingerprint,
  student_pin_reveal_value
) on table public.participants from public, anon, authenticated;
