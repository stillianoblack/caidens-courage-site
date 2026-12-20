-- Family claim invitation hardening.
-- Disposable/local review only. Do not apply to production without separate approval.
-- Existing unused invitations with a null expiry remain valid.
-- Already-connected families keep their current ownership.

alter table public.participants
  add column if not exists family_claim_code_expires_at timestamptz,
  add column if not exists family_claim_code_revoked_at timestamptz;

create table if not exists public.family_claim_verifications (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.participants (id) on delete cascade,
  email_hash text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempt_count integer not null default 0 check (attempt_count >= 0 and attempt_count <= 5),
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists family_claim_verifications_participant_created_idx
  on public.family_claim_verifications (participant_id, created_at desc);

create table if not exists public.family_claim_attempts (
  id uuid primary key default gen_random_uuid(),
  attempt_key text not null,
  succeeded boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists family_claim_attempts_key_created_idx
  on public.family_claim_attempts (attempt_key, created_at desc);

alter table public.family_claim_verifications enable row level security;
alter table public.family_claim_attempts enable row level security;

revoke all on table public.family_claim_verifications from public, anon, authenticated;
revoke all on table public.family_claim_attempts from public, anon, authenticated;

grant select, insert, update on table public.family_claim_verifications to service_role;
grant select, insert on table public.family_claim_attempts to service_role;

create or replace function public.consume_family_claim_invitation(
  p_participant_id uuid,
  p_claim_code text,
  p_now timestamptz default now()
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_id uuid;
begin
  update public.participants
  set family_claim_code_used_at = p_now
  where id = p_participant_id
    and family_claim_code = p_claim_code
    and family_claim_code_used_at is null
    and family_claim_code_revoked_at is null
    and (
      family_claim_code_expires_at is null
      or family_claim_code_expires_at > p_now
    )
  returning id into updated_id;

  return updated_id is not null;
end;
$$;

revoke all on function public.consume_family_claim_invitation(uuid, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.consume_family_claim_invitation(uuid, text, timestamptz)
  to service_role;
