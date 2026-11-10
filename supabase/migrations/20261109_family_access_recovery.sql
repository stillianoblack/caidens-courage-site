-- Family access recovery codes.
-- The code is hashed, single-use, and never placed in a URL.
-- Does not change Family codes, signup, portal sign-in, checkout, claims, or entitlements.
-- Apply on staging only, and only with a separate approval. Do not apply to production.

create table if not exists public.family_access_recoveries (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.pilot_programs (id),
  code_hash text not null,
  expires_at timestamptz not null,
  attempt_count integer not null default 0 check (attempt_count >= 0 and attempt_count <= 5),
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists family_access_recoveries_program_created_idx
  on public.family_access_recoveries (program_id, created_at desc);

alter table public.family_access_recoveries enable row level security;

revoke all on table public.family_access_recoveries from public, anon, authenticated;
grant select, insert, update on table public.family_access_recoveries to service_role;

create or replace function public.issue_family_access_recovery(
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
    or account.program_type is distinct from 'independent_family'
    or nullif(btrim(coalesce(account.admin_email, '')), '') is null
    or nullif(btrim(coalesce(account.family_access_code, '')), '') is null then
    return 'unavailable';
  end if;

  perform pg_advisory_xact_lock(
    hashtext('family_access_recovery'),
    hashtext(lower(btrim(account.admin_email)))
  );

  select count(*)
  into recent_count
  from public.family_access_recoveries as recovery
  join public.pilot_programs as program on program.id = recovery.program_id
  where lower(btrim(program.admin_email)) = lower(btrim(account.admin_email))
    and recovery.created_at > p_now - interval '1 hour';
  if recent_count >= 3 then
    return 'resend_limited';
  end if;

  select max(created_at)
  into latest_created
  from public.family_access_recoveries
  where program_id = p_program_id;
  if latest_created is not null and latest_created > p_now - interval '60 seconds' then
    return 'resend_limited';
  end if;

  update public.family_access_recoveries
  set consumed_at = p_now
  where program_id = p_program_id
    and consumed_at is null;

  insert into public.family_access_recoveries (
    program_id,
    code_hash,
    expires_at
  ) values (
    p_program_id,
    p_code_hash,
    p_now + interval '10 minutes'
  );

  return 'issued';
end;
$$;

create or replace function public.consume_family_access_recovery(
  p_program_id uuid,
  p_code_hash text,
  p_now timestamptz default now()
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  recovery public.family_access_recoveries%rowtype;
  updated_id uuid;
begin
  if p_program_id is null or length(coalesce(p_code_hash, '')) < 32 then
    return jsonb_build_object('outcome', 'unavailable');
  end if;

  perform 1
  from public.pilot_programs
  where id = p_program_id
    and pilot_status = 'active'
    and program_type = 'independent_family'
  for update;
  if not found then
    return jsonb_build_object('outcome', 'unavailable');
  end if;

  select *
  into recovery
  from public.family_access_recoveries
  where program_id = p_program_id
    and consumed_at is null
  order by created_at desc
  limit 1
  for update;

  if not found then
    if exists (
      select 1
      from public.family_access_recoveries
      where program_id = p_program_id
        and code_hash = p_code_hash
        and consumed_at is not null
    ) then
      return jsonb_build_object('outcome', 'reused');
    end if;
    return jsonb_build_object('outcome', 'expired');
  end if;

  if recovery.expires_at <= p_now or recovery.attempt_count >= 5 then
    update public.family_access_recoveries
    set consumed_at = p_now
    where id = recovery.id
      and consumed_at is null;
    return jsonb_build_object(
      'outcome',
      case when recovery.attempt_count >= 5 then 'attempts_exhausted' else 'expired' end
    );
  end if;

  if recovery.code_hash is distinct from p_code_hash then
    update public.family_access_recoveries
    set attempt_count = attempt_count + 1,
        consumed_at = case when attempt_count + 1 >= 5 then p_now else consumed_at end
    where id = recovery.id
      and consumed_at is null;
    return jsonb_build_object('outcome', 'incorrect');
  end if;

  update public.family_access_recoveries
  set consumed_at = p_now
  where id = recovery.id
    and consumed_at is null
    and code_hash = p_code_hash
  returning id into updated_id;

  if updated_id is null then
    return jsonb_build_object('outcome', 'unavailable');
  end if;

  return jsonb_build_object('outcome', 'verified');
end;
$$;

create or replace function public.revoke_family_access_recovery(
  p_program_id uuid,
  p_code_hash text,
  p_now timestamptz default now()
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_id uuid;
begin
  update public.family_access_recoveries
  set consumed_at = p_now
  where program_id = p_program_id
    and code_hash = p_code_hash
    and consumed_at is null
  returning id into updated_id;

  return updated_id is not null;
end;
$$;

create or replace function public.release_family_access_recovery(
  p_program_id uuid,
  p_code_hash text,
  p_now timestamptz default now()
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_id uuid;
begin
  update public.family_access_recoveries
  set consumed_at = null
  where id = (
    select id
    from public.family_access_recoveries
    where program_id = p_program_id
      and code_hash = p_code_hash
      and consumed_at is not null
      and expires_at > p_now
      and attempt_count < 5
    order by created_at desc
    limit 1
  )
  returning id into updated_id;

  return updated_id is not null;
end;
$$;

revoke all on function public.issue_family_access_recovery(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.consume_family_access_recovery(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.revoke_family_access_recovery(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.release_family_access_recovery(uuid, text, timestamptz) from public, anon, authenticated;

grant execute on function public.issue_family_access_recovery(uuid, text, timestamptz) to service_role;
grant execute on function public.consume_family_access_recovery(uuid, text, timestamptz) to service_role;
grant execute on function public.revoke_family_access_recovery(uuid, text, timestamptz) to service_role;
grant execute on function public.release_family_access_recovery(uuid, text, timestamptz) to service_role;
