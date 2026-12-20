-- Restrict remaining client catalog reads.
-- Test on the isolated database before any production recommendation.
-- Do not apply to production without separate approval.
-- Rollback must keep client writes revoked and must not restore unrestricted reads.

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
  reward_value,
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
  is_live,
  is_featured,
  created_at,
  updated_at
) on table public.adventures to anon, authenticated;

drop policy if exists adventures_published_read on public.adventures;
create policy adventures_published_read
  on public.adventures
  for select
  to anon, authenticated
  using (
    status in ('active', 'scheduled')
    and coalesce(is_admin_preview, false) = false
  );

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
  created_at,
  updated_at
) on table public.commerce_products to anon, authenticated;
