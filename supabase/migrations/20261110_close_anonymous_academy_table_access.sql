-- Close anonymous and browser-authenticated access to Academy adventures and play sessions.
-- Prepared only. Do not apply until a separate staging approval.
-- Does not enable ACADEMY_MEMBERSHIP_GATE_ENABLED.
-- Does not change existing rows, entitlements, claims, or the digital novel.
-- Public story pages, bookstore, and coloring pages do not read these tables.
-- Netlify functions use the service role, which keeps authorized Family, Student, and school/camp access.

revoke all privileges on table public.adventures from public, anon, authenticated;
revoke all privileges on table public.kid_play_sessions from public, anon, authenticated;

grant select, insert, update on table public.adventures to service_role;
grant select, insert, update on table public.kid_play_sessions to service_role;

drop policy if exists "adventures_anon_select" on public.adventures;
drop policy if exists "adventures_anon_insert" on public.adventures;
drop policy if exists "adventures_anon_update" on public.adventures;

drop policy if exists "kid_play_sessions_anon_select" on public.kid_play_sessions;
drop policy if exists "kid_play_sessions_anon_insert" on public.kid_play_sessions;
drop policy if exists "kid_play_sessions_anon_update" on public.kid_play_sessions;
