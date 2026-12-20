-- Function execution, search path, and least-privilege defaults.
-- Tested on the disposable isolated database on December 19, 2026.
-- Do not apply to production without separate approval.
-- Rollback must never restore client EXECUTE on privileged functions.

-- Commerce trigger helpers must not be callable by browser roles.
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

  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'rename_pilot_program_transaction'
      and pg_get_function_identity_arguments(p.oid) = 'old_program_code_input text, new_program_code_input text, new_program_name_input text, new_group_name_input text, new_family_access_code_input text, new_facilitator_access_code_input text'
  ) then
    alter function public.rename_pilot_program_transaction(text, text, text, text, text, text)
      security definer
      set search_path = public;
    revoke all on function public.rename_pilot_program_transaction(text, text, text, text, text, text)
      from public, anon, authenticated;
    grant execute on function public.rename_pilot_program_transaction(text, text, text, text, text, text)
      to service_role;
  end if;

  -- Production currently exposes the two-argument rename function to browser roles.
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'rename_pilot_program_transaction'
      and pg_get_function_identity_arguments(p.oid) = 'old_program_code_input text, new_program_code_input text'
  ) then
    alter function public.rename_pilot_program_transaction(text, text)
      security definer
      set search_path = public;
    revoke all on function public.rename_pilot_program_transaction(text, text)
      from public, anon, authenticated;
    grant execute on function public.rename_pilot_program_transaction(text, text)
      to service_role;
  end if;
end $$;

-- Keep existing security-definer claim/recovery helpers service-role only.
do $$
declare
  rec record;
begin
  for rec in
    select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
  loop
    execute format('revoke all on function public.%I(%s) from public, anon, authenticated', rec.proname, rec.args);
    execute format('grant execute on function public.%I(%s) to service_role', rec.proname, rec.args);
  end loop;
end $$;

-- Future objects in public should not inherit browser grants.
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

-- supabase_admin default privileges require a superuser session.
-- Isolated postgres role cannot change them; production application needs the owner role.
do $$
begin
  if current_user = 'supabase_admin' or exists (
    select 1 from pg_roles where rolname = current_user and rolsuper
  ) then
    execute 'alter default privileges for role supabase_admin in schema public revoke all on tables from public, anon, authenticated';
    execute 'alter default privileges for role supabase_admin in schema public revoke all on sequences from public, anon, authenticated';
    execute 'alter default privileges for role supabase_admin in schema public revoke all on functions from public, anon, authenticated';
  end if;
end $$;
