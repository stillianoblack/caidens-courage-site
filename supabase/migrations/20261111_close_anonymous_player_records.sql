-- Close anonymous access to student progress, coins, and badges.
-- Prepared only. Do not apply until a separate staging approval.
-- Apply after the two 20261110 Academy access migrations. They touch different tables.
-- Does not enable ACADEMY_MEMBERSHIP_GATE_ENABLED.
-- Does not delete or rewrite existing progress, coin, or badge rows.

revoke all privileges on table public.player_progress from public, anon, authenticated;
revoke all privileges on table public.player_wallets from public, anon, authenticated;
revoke all privileges on table public.player_badges from public, anon, authenticated;

grant select, insert, update on table public.player_progress to service_role;
grant select, insert, update on table public.player_wallets to service_role;
grant select, insert, update on table public.player_badges to service_role;

drop policy if exists "player_progress_anon_select" on public.player_progress;
drop policy if exists "player_progress_anon_insert" on public.player_progress;
drop policy if exists "player_wallets_anon_select" on public.player_wallets;
drop policy if exists "player_wallets_anon_insert" on public.player_wallets;
drop policy if exists "player_wallets_anon_update" on public.player_wallets;
drop policy if exists "player_badges_anon_select" on public.player_badges;
drop policy if exists "player_badges_anon_insert" on public.player_badges;
