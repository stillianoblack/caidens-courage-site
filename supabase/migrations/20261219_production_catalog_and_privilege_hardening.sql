-- Production-compatible catalog and privilege hardening.
-- Prepared December 19, 2026 against the live production schema and published client.
-- Do not apply without separate coordinated approval.
-- Do not create isolated-only tables.
-- Do not drop production-only tables.
-- Keep existing incident containment deny policies and revoked client CRUD.
-- Preserve service-role access.
-- Ordinary application-role changes only. Managed-role default privileges are in
-- supabase/migrations/20261219_production_managed_role_default_privileges.sql.
-- Rollback must never restore unrestricted reads, writes, or function EXECUTE.

-- Published adventure reads only. Hide kit URLs and admin-preview flags from browser roles.
revoke select on table public.adventures from anon, authenticated;
grant select (
  id,
  title,
  subtitle,
  description,
  week_number,
  month_number,
  adventure_month_id,
  status,
  cta_text,
  comic_thumbnail_url,
  thumbnail_image_url,
  thumbnail_url,
  map_background_url,
  background_image_url,
  hero_image_url,
  interactive_header_url,
  reward_value,
  reward_name,
  reward_type,
  reward_svg_url,
  reward_image_url,
  unlock_date,
  sort_order,
  preview_activities,
  hotspots,
  weekly_reward_name,
  weekly_reward_type,
  weekly_reward_svg_url,
  weekly_reward_image_url,
  weekly_reward_description,
  weekly_reward_rarity,
  weekly_reward_coin_value,
  coloring_page_pdf_url,
  weekly_module_pdf_url,
  comic_pdf_url,
  certificate_pdf_or_image_url,
  certificate_url,
  is_live,
  is_featured,
  created_at,
  updated_at
) on table public.adventures to anon, authenticated;

grant select, insert, update, delete on table public.adventures to service_role;

drop policy if exists adventures_anon_select on public.adventures;
drop policy if exists adventures_published_read on public.adventures;
create policy adventures_published_read
  on public.adventures
  for select
  to anon, authenticated
  using (
    status in ('active', 'scheduled')
    and coalesce(is_admin_preview, false) = false
  );

-- Published adventure months only. Production month columns already match this grant list.
revoke select on table public.adventure_months from anon, authenticated;
grant select (
  id,
  month_number,
  month_title,
  month_subtitle,
  month_description,
  month_hero_image_url,
  certificate_title,
  certificate_reward_name,
  certificate_required_weeks,
  is_published,
  sort_order,
  created_at,
  updated_at,
  certificate_asset_url,
  certificate_asset_type,
  release_mode,
  release_interval_days,
  release_start_at
) on table public.adventure_months to anon, authenticated;

grant select, insert, update, delete on table public.adventure_months to service_role;

drop policy if exists adventure_months_select_all on public.adventure_months;
drop policy if exists adventure_months_published_read on public.adventure_months;
create policy adventure_months_published_read
  on public.adventure_months
  for select
  to anon, authenticated
  using (is_published = true);

-- Active commerce catalog only. Hide payment-link and Stripe columns.
drop policy if exists commerce_products_public_read_active on public.commerce_products;
drop policy if exists commerce_products_client_read on public.commerce_products;
create policy commerce_products_public_read_active
  on public.commerce_products
  for select
  to anon, authenticated
  using (is_active = true);

revoke select on table public.commerce_products from anon, authenticated;
grant select (
  id,
  key,
  title,
  display_price_cents,
  currency,
  is_active,
  subtitle,
  description,
  availability,
  fulfillment_type,
  sort_order,
  is_featured,
  digital_sales_enabled,
  kindle_product_url,
  created_at,
  updated_at
) on table public.commerce_products to anon, authenticated;

grant select, insert, update, delete on table public.commerce_products to service_role;

-- Browser roles must not execute privileged helpers.
do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'set_commerce_products_updated_at'
  ) then
    alter function public.set_commerce_products_updated_at() set search_path = public;
    revoke all on function public.set_commerce_products_updated_at() from public, anon, authenticated;
    grant execute on function public.set_commerce_products_updated_at() to service_role;
  end if;

  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'commerce_products_protect_checkout'
  ) then
    alter function public.commerce_products_protect_checkout() set search_path = public;
    revoke all on function public.commerce_products_protect_checkout() from public, anon, authenticated;
    grant execute on function public.commerce_products_protect_checkout() to service_role;
  end if;

  -- Latest production verification already shows browser roles cannot execute rename.
  -- Keep the revoke idempotent. Production currently has the two-argument signature.
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'rename_pilot_program_transaction'
      and pg_get_function_identity_arguments(p.oid) = 'old_program_code_input text, new_program_code_input text'
  ) then
    revoke all on function public.rename_pilot_program_transaction(text, text)
      from public, anon, authenticated;
    grant execute on function public.rename_pilot_program_transaction(text, text)
      to service_role;
  end if;
end $$;

-- Future public objects created by the ordinary application owner must not inherit browser grants.
alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to service_role;
alter default privileges for role postgres in schema public
  grant execute on functions to service_role;
