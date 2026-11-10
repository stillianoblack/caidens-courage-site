-- Close the remaining anonymous Academy metadata, upload, and reward-claim paths.
-- Prepared only. Do not apply until a separate staging approval.
-- Does not enable ACADEMY_MEMBERSHIP_GATE_ENABLED.
-- Does not change existing rows, entitlements, claims, or the digital novel.
-- Public adventure-asset reads stay available. Uploads become admin-only.

revoke all privileges on table public.adventure_months from public, anon, authenticated;
revoke all privileges on table public.player_reward_claims from public, anon, authenticated;

grant select, insert, update on table public.adventure_months to service_role;
grant select, insert, update on table public.player_reward_claims to service_role;

drop policy if exists adventure_months_select_all on public.adventure_months;
drop policy if exists adventure_months_insert_authenticated on public.adventure_months;
drop policy if exists adventure_months_update_authenticated on public.adventure_months;

drop policy if exists "player_reward_claims_anon_all" on public.player_reward_claims;

-- Keep public reads of files already published in the adventure-assets bucket.
-- Do not revoke storage privileges globally; other buckets have their own policies.
drop policy if exists "anon upload adventure asset files" on storage.objects;
drop policy if exists "anon update adventure asset files" on storage.objects;
