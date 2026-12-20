-- Managed-role default privilege hardening for production.
-- Prepared December 19, 2026.
-- Do not apply without separate coordinated approval.
-- Run only in a supabase_admin or superuser session.
-- This file does not change ordinary application-role table grants.
-- Preserve service-role default access.
-- Keep existing incident containment.

do $$
begin
  if current_user = 'supabase_admin' or exists (
    select 1 from pg_roles where rolname = current_user and rolsuper
  ) then
    execute 'alter default privileges for role supabase_admin in schema public revoke all on tables from public, anon, authenticated';
    execute 'alter default privileges for role supabase_admin in schema public revoke all on sequences from public, anon, authenticated';
    execute 'alter default privileges for role supabase_admin in schema public revoke all on functions from public, anon, authenticated';
    execute 'alter default privileges for role supabase_admin in schema public grant select, insert, update, delete on tables to service_role';
    execute 'alter default privileges for role supabase_admin in schema public grant usage, select on sequences to service_role';
    execute 'alter default privileges for role supabase_admin in schema public grant execute on functions to service_role';
  else
    raise exception 'managed-role default privileges require a supabase_admin or superuser session';
  end if;
end $$;
