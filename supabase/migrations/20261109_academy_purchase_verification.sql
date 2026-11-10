-- Purchase-email verification codes for Academy bundle claims.
-- The code is hashed, single-use, and never placed in a URL.
-- Does not change Family signup, portal sign-in, checkout, or shipping.
-- Apply on staging only, and only with a separate approval. Do not apply to production.

create table if not exists public.academy_purchase_verifications (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.academy_bundle_claims (id),
  code_hash text not null,
  expires_at timestamptz not null,
  attempt_count integer not null default 0 check (attempt_count >= 0 and attempt_count <= 5),
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists academy_purchase_verifications_claim_created_idx
  on public.academy_purchase_verifications (claim_id, created_at desc);

alter table public.academy_purchase_verifications enable row level security;

revoke all on table public.academy_purchase_verifications from public, anon, authenticated;
grant select, insert, update on table public.academy_purchase_verifications to service_role;

create or replace function public.issue_academy_purchase_code(
  p_claim_id uuid,
  p_code_hash text,
  p_now timestamptz default now()
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  purchase_email text;
  recent_count integer;
  latest_created timestamptz;
begin
  if p_claim_id is null or length(coalesce(p_code_hash, '')) < 32 then
    return 'unavailable';
  end if;

  select customer_email
  into purchase_email
  from public.academy_bundle_claims
  where id = p_claim_id
  for update;
  if purchase_email is null then
    return 'unavailable';
  end if;

  -- Serialize every purchase-code send for this email, including different claims.
  -- The lock lasts until this transaction commits or rolls back.
  perform pg_advisory_xact_lock(
    hashtext('academy_purchase_verification'),
    hashtext(purchase_email)
  );

  select count(*)
  into recent_count
  from public.academy_purchase_verifications as verification
  join public.academy_bundle_claims as claim on claim.id = verification.claim_id
  where claim.customer_email = purchase_email
    and verification.created_at > p_now - interval '1 hour';
  if recent_count >= 3 then
    return 'resend_limited';
  end if;

  select max(created_at)
  into latest_created
  from public.academy_purchase_verifications
  where claim_id = p_claim_id;
  if latest_created is not null and latest_created > p_now - interval '60 seconds' then
    return 'resend_limited';
  end if;

  update public.academy_purchase_verifications
  set consumed_at = p_now
  where claim_id = p_claim_id
    and consumed_at is null;

  insert into public.academy_purchase_verifications (
    claim_id,
    code_hash,
    expires_at
  ) values (
    p_claim_id,
    p_code_hash,
    p_now + interval '10 minutes'
  );

  return 'issued';
end;
$$;

create or replace function public.consume_academy_purchase_code(
  p_claim_id uuid,
  p_code_hash text,
  p_now timestamptz default now()
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  verification public.academy_purchase_verifications%rowtype;
  updated_id uuid;
begin
  if p_claim_id is null or length(coalesce(p_code_hash, '')) < 32 then
    return jsonb_build_object('outcome', 'unavailable');
  end if;

  perform 1
  from public.academy_bundle_claims
  where id = p_claim_id
  for update;

  select *
  into verification
  from public.academy_purchase_verifications
  where claim_id = p_claim_id
    and consumed_at is null
  order by created_at desc
  limit 1
  for update;

  if not found then
    if exists (
      select 1
      from public.academy_purchase_verifications
      where claim_id = p_claim_id
        and code_hash = p_code_hash
        and consumed_at is not null
    ) then
      return jsonb_build_object('outcome', 'reused');
    end if;
    return jsonb_build_object('outcome', 'expired');
  end if;

  if verification.expires_at <= p_now or verification.attempt_count >= 5 then
    update public.academy_purchase_verifications
    set consumed_at = p_now
    where id = verification.id
      and consumed_at is null;
    return jsonb_build_object(
      'outcome',
      case when verification.attempt_count >= 5 then 'attempts_exhausted' else 'expired' end
    );
  end if;

  if verification.code_hash is distinct from p_code_hash then
    update public.academy_purchase_verifications
    set attempt_count = attempt_count + 1,
        consumed_at = case when attempt_count + 1 >= 5 then p_now else consumed_at end
    where id = verification.id
      and consumed_at is null;
    return jsonb_build_object('outcome', 'incorrect');
  end if;

  update public.academy_purchase_verifications
  set consumed_at = p_now
  where id = verification.id
    and consumed_at is null
    and code_hash = p_code_hash
  returning id into updated_id;

  if updated_id is null then
    return jsonb_build_object('outcome', 'unavailable');
  end if;

  return jsonb_build_object('outcome', 'verified');
end;
$$;

create or replace function public.revoke_academy_purchase_code(
  p_claim_id uuid,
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
  update public.academy_purchase_verifications
  set consumed_at = p_now
  where claim_id = p_claim_id
    and code_hash = p_code_hash
    and consumed_at is null
  returning id into updated_id;

  return updated_id is not null;
end;
$$;

revoke all on function public.issue_academy_purchase_code(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.consume_academy_purchase_code(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.revoke_academy_purchase_code(uuid, text, timestamptz) from public, anon, authenticated;

grant execute on function public.issue_academy_purchase_code(uuid, text, timestamptz) to service_role;
grant execute on function public.consume_academy_purchase_code(uuid, text, timestamptz) to service_role;
grant execute on function public.revoke_academy_purchase_code(uuid, text, timestamptz) to service_role;
