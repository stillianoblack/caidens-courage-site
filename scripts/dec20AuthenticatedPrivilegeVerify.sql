-- Read-only production privilege verification.
-- December 20, 2026.
-- Do not run writes from this file.
-- Do not select student rows, PINs, access codes, emails, or recovery hashes.
-- Run only after explicit approval, in the production SQL editor.

-- 1. Effective table privileges for browser roles, including PUBLIC inheritance.
select
  c.relname as table_name,
  r.rolname as role_name,
  has_table_privilege(r.rolname, c.oid, 'SELECT') as can_select,
  has_table_privilege(r.rolname, c.oid, 'INSERT') as can_insert,
  has_table_privilege(r.rolname, c.oid, 'UPDATE') as can_update,
  has_table_privilege(r.rolname, c.oid, 'DELETE') as can_delete,
  c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
cross join pg_roles r
where n.nspname = 'public'
  and c.relkind = 'r'
  and r.rolname in ('anon', 'authenticated', 'service_role')
order by c.relname, r.rolname;

-- 2. PUBLIC table grants that anon and authenticated inherit.
select
  table_name,
  privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee = 'PUBLIC'
order by table_name, privilege_type;

-- 3. Recovery table and RPC privileges.
select
  has_table_privilege('anon', 'public.portal_code_recoveries', 'SELECT') as anon_select,
  has_table_privilege('authenticated', 'public.portal_code_recoveries', 'SELECT') as authenticated_select,
  has_table_privilege('anon', 'public.portal_code_recoveries', 'INSERT') as anon_insert,
  has_table_privilege('authenticated', 'public.portal_code_recoveries', 'INSERT') as authenticated_insert,
  has_table_privilege('service_role', 'public.portal_code_recoveries', 'SELECT') as service_select,
  has_table_privilege('service_role', 'public.portal_code_recoveries', 'INSERT') as service_insert,
  has_table_privilege('service_role', 'public.portal_code_recoveries', 'UPDATE') as service_update;

select
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
  has_function_privilege('public', p.oid, 'EXECUTE') as public_execute,
  has_function_privilege('service_role', p.oid, 'EXECUTE') as service_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'issue_portal_code_recovery',
    'consume_portal_code_recovery',
    'revoke_portal_code_recovery',
    'rename_pilot_program_transaction',
    'commerce_products_protect_checkout',
    'set_commerce_products_updated_at'
  )
order by p.proname, arguments;

-- 4. Catalog columns still readable by browser roles.
select
  table_name,
  column_name,
  grantee,
  privilege_type
from information_schema.column_privileges
where table_schema = 'public'
  and table_name in ('adventures', 'adventure_months', 'commerce_products')
  and grantee in ('anon', 'authenticated', 'PUBLIC')
order by table_name, column_name, grantee;

-- 5. Restrictive containment policies, including portal_code_recoveries.
select
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and policyname = 'incident_containment_deny_clients'
order by tablename;

-- 6. Unique family-claim index must remain.
select
  indexname,
  indexdef
from pg_indexes
where schemaname = 'public'
  and indexname = 'student_family_links_student_camp_unique';
