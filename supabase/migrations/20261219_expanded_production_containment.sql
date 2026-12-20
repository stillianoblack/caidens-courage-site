-- Documents the December 19, 2026 expanded production containment.
-- Production already applied this containment. Do not apply this file again to production.
-- Safe to apply to the disposable isolated database so local tests match production.
--
-- Confirmed production state used for this reconstruction:
--   All 46 reviewed public-schema tables have RLS enabled.
--   42 tables have no client SELECT, INSERT, UPDATE, DELETE, or TRUNCATE.
--   adventures, adventure_months, and commerce_products retain read-only client access.
--   pilot_waitlist retains insert-only client access.
--   Sixteen restrictive incident containment policies are present.
--   student_gallery and digital-books storage buckets are private.
--   adventure-assets remains public.
--   No Realtime table publications were found.
--   integration_logs, push_subscriptions, and question_attempts are restricted.
--   rename_pilot_program_transaction requires service-role-only execution.
--
-- The product owner confirmed sixteen restrictive policies exist. The exact
-- production table names for those sixteen policies were not listed in the
-- confirmed catalog summary. Isolated reconstruction therefore:
--   1. Matches the confirmed grant and RLS posture.
--   2. Applies restrictive deny-all client policies to every table that has no
--      client DML, which is at least as strict as sixteen named deny policies.
--
-- Rollback must never restore permissive true policies or revoked client grants.

do $$
declare
  rec record;
  closed_tables text[] := array[]::text[];
begin
  for rec in
    select c.relname as table_name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
    order by c.relname
  loop
    execute format('alter table public.%I enable row level security', rec.table_name);

    if rec.table_name in ('adventures', 'adventure_months', 'commerce_products') then
      execute format('revoke insert, update, delete, truncate, references, trigger on table public.%I from public, anon, authenticated', rec.table_name);
      execute format('grant select on table public.%I to anon, authenticated', rec.table_name);
      execute format('grant select, insert, update, delete on table public.%I to service_role', rec.table_name);
    elsif rec.table_name = 'pilot_waitlist' then
      execute format('revoke select, update, delete, truncate, references, trigger on table public.%I from public, anon, authenticated', rec.table_name);
      execute format('grant insert on table public.%I to anon, authenticated', rec.table_name);
      execute format('grant select, insert, update, delete on table public.%I to service_role', rec.table_name);
    else
      execute format('revoke all on table public.%I from public, anon, authenticated', rec.table_name);
      execute format('grant select, insert, update, delete on table public.%I to service_role', rec.table_name);
      closed_tables := array_append(closed_tables, rec.table_name);
    end if;
  end loop;
end $$;

-- Drop obsolete unrestricted policies left by historical setup SQL.
do $$
declare
  rec record;
begin
  for rec in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and (
        coalesce(qual, '') in ('true', '(true)')
        or coalesce(with_check, '') in ('true', '(true)')
      )
      and tablename not in ('adventures', 'adventure_months', 'commerce_products', 'pilot_waitlist')
  loop
    execute format('drop policy if exists %I on public.%I', rec.policyname, rec.tablename);
  end loop;
end $$;

-- Confirmed remaining client exceptions.
drop policy if exists adventures_client_read on public.adventures;
create policy adventures_client_read
  on public.adventures
  for select
  to anon, authenticated
  using (true);

drop policy if exists adventure_months_client_read on public.adventure_months;
create policy adventure_months_client_read
  on public.adventure_months
  for select
  to anon, authenticated
  using (true);

drop policy if exists commerce_products_public_read_active on public.commerce_products;
create policy commerce_products_public_read_active
  on public.commerce_products
  for select
  to anon, authenticated
  using (true);

drop policy if exists pilot_waitlist_anon_insert on public.pilot_waitlist;
create policy pilot_waitlist_anon_insert
  on public.pilot_waitlist
  for insert
  to anon, authenticated
  with check (true);

-- Restrictive deny policies. Isolated reconstruction uses deny-all on closed tables.
do $$
declare
  rec record;
begin
  for rec in
    select c.relname as table_name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relname not in ('adventures', 'adventure_months', 'commerce_products', 'pilot_waitlist')
  loop
    execute format('drop policy if exists incident_containment_deny_clients on public.%I', rec.table_name);
    execute format(
      'create policy incident_containment_deny_clients on public.%I as restrictive for all to anon, authenticated using (false) with check (false)',
      rec.table_name
    );
  end loop;
end $$;

revoke all on all sequences in schema public from public, anon, authenticated;
grant usage, select on all sequences in schema public to service_role;

notify pgrst, 'reload schema';
