-- Production-compatible facilitator / program code recovery.
-- Prepared December 20, 2026.
-- Creates only public.portal_code_recoveries and the three matching recovery functions.
-- Do not create unrelated tables.
-- Apply only together with an approved deploy of portal-code-recovery.
-- Do not apply until storage containment verification has passed.
-- Do not apply without separate approval.
-- Access codes are never stored in this table.
-- Verification codes are hashed, single-use, expiring, and attempt-limited.
-- Rollback must keep client grants revoked and must not restore browser reads of pilot_programs.

do $$
begin
  if to_regclass('public.pilot_programs') is null then
    raise exception 'public.pilot_programs is required before portal_code_recoveries can be created';
  end if;
end $$;

create table if not exists public.portal_code_recoveries (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.pilot_programs (id),
  code_hash text not null,
  expires_at timestamptz not null,
  attempt_count integer not null default 0 check (attempt_count >= 0 and attempt_count <= 5),
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists portal_code_recoveries_program_created_idx
  on public.portal_code_recoveries (program_id, created_at desc);

alter table public.portal_code_recoveries enable row level security;

revoke all on table public.portal_code_recoveries from public, anon, authenticated;
grant select, insert, update on table public.portal_code_recoveries to service_role;

drop policy if exists incident_containment_deny_clients on public.portal_code_recoveries;
create policy incident_containment_deny_clients
  on public.portal_code_recoveries
  as restrictive
  for all
  to anon, authenticated
  using (false)
  with check (false);

create or replace function public.issue_portal_code_recovery(
  p_program_id uuid,
  p_code_hash text,
  p_now timestamptz default now()
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  account public.pilot_programs%rowtype;
  recent_count integer;
  latest_created timestamptz;
begin
  if p_program_id is null or length(coalesce(p_code_hash, '')) < 32 then
    return 'unavailable';
  end if;

  select *
  into account
  from public.pilot_programs
  where id = p_program_id
  for update;
  if account.id is null
    or account.pilot_status is distinct from 'active'
    or nullif(btrim(coalesce(account.admin_email, '')), '') is null then
    return 'unavailable';
  end if;

  perform pg_advisory_xact_lock(
    hashtext('portal_code_recovery'),
    hashtext(lower(btrim(account.admin_email)))
  );

  select count(*)
  into recent_count
  from public.portal_code_recoveries as recovery
  join public.pilot_programs as program on program.id = recovery.program_id
  where lower(btrim(program.admin_email)) = lower(btrim(account.admin_email))
    and recovery.created_at > p_now - interval '1 hour';
  if recent_count >= 3 then
    return 'resend_limited';
  end if;

  select max(created_at)
  into latest_created
  from public.portal_code_recoveries
  where program_id = p_program_id;
  if latest_created is not null and latest_created > p_now - interval '60 seconds' then
    return 'resend_limited';
  end if;

  update public.portal_code_recoveries
  set consumed_at = p_now
  where program_id = p_program_id
    and consumed_at is null;

  insert into public.portal_code_recoveries (program_id, code_hash, expires_at, created_at)
  values (p_program_id, p_code_hash, p_now + interval '10 minutes', p_now);

  return 'issued';
end;
$$;

create or replace function public.consume_portal_code_recovery(
  p_program_id uuid,
  p_code_hash text,
  p_now timestamptz default now()
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  recovery public.portal_code_recoveries%rowtype;
begin
  if p_program_id is null or length(coalesce(p_code_hash, '')) < 32 then
    return jsonb_build_object('outcome', 'incorrect');
  end if;

  select *
  into recovery
  from public.portal_code_recoveries
  where program_id = p_program_id
    and consumed_at is null
  order by created_at desc
  limit 1
  for update;

  if recovery.id is null then
    if exists (
      select 1
      from public.portal_code_recoveries
      where program_id = p_program_id
        and code_hash = p_code_hash
        and consumed_at is not null
    ) then
      return jsonb_build_object('outcome', 'reused');
    end if;
    return jsonb_build_object('outcome', 'expired');
  end if;

  if recovery.expires_at <= p_now or recovery.attempt_count >= 5 then
    update public.portal_code_recoveries
    set consumed_at = p_now
    where id = recovery.id;
    return jsonb_build_object(
      'outcome',
      case when recovery.attempt_count >= 5 then 'attempts_exhausted' else 'expired' end
    );
  end if;

  if recovery.code_hash is distinct from p_code_hash then
    update public.portal_code_recoveries
    set
      attempt_count = recovery.attempt_count + 1,
      consumed_at = case when recovery.attempt_count + 1 >= 5 then p_now else consumed_at end
    where id = recovery.id;
    return jsonb_build_object('outcome', 'incorrect');
  end if;

  update public.portal_code_recoveries
  set consumed_at = p_now
  where id = recovery.id;
  return jsonb_build_object('outcome', 'verified');
end;
$$;

create or replace function public.revoke_portal_code_recovery(
  p_program_id uuid,
  p_code_hash text,
  p_now timestamptz default now()
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.portal_code_recoveries
  set consumed_at = p_now
  where program_id = p_program_id
    and code_hash = p_code_hash
    and consumed_at is null;
  return found;
end;
$$;

revoke all on function public.issue_portal_code_recovery(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.consume_portal_code_recovery(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.revoke_portal_code_recovery(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.issue_portal_code_recovery(uuid, text, timestamptz) to service_role;
grant execute on function public.consume_portal_code_recovery(uuid, text, timestamptz) to service_role;
grant execute on function public.revoke_portal_code_recovery(uuid, text, timestamptz) to service_role;
