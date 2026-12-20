-- Proposed published-content read restriction for adventures and adventure_months.
-- Test on the disposable isolated database before any production recommendation.
-- Do not apply to production without separate approval.
-- Production currently retains table-level read access on these catalog tables.
-- Application queries already filter published rows through academy-adventures
-- and academy-adventure-months. This policy closes the remaining Data API path.
--
-- Rollback of this proposal must keep client writes revoked.

drop policy if exists adventures_client_read on public.adventures;
drop policy if exists adventures_published_read on public.adventures;
create policy adventures_published_read
  on public.adventures
  for select
  to anon, authenticated
  using (
    status in ('active', 'scheduled')
    and coalesce(is_admin_preview, false) = false
  );

drop policy if exists adventure_months_client_read on public.adventure_months;
drop policy if exists adventure_months_published_read on public.adventure_months;
create policy adventure_months_published_read
  on public.adventure_months
  for select
  to anon, authenticated
  using (is_published = true);

-- Public catalog reads should not expose checkout secrets.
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
