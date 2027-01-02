-- Courage Supporter digital certificate records.
-- Additive only. Do not apply to production without separate approval.
-- Historical contribution rows stay unchanged. New verified purchases can be classified as Courage Supporters.

alter table public.courage_fund_contributions
  add column if not exists customer_class text,
  add column if not exists recipient_name text,
  add column if not exists supporter_product text;

create table if not exists public.courage_supporter_certificates (
  id uuid primary key default gen_random_uuid(),
  stripe_checkout_session_id text not null unique,
  certificate_reference text not null unique,
  recipient_name text not null,
  customer_email text,
  amount_cents integer not null check (amount_cents >= 50),
  purpose text not null check (purpose in ('courage_fund_standalone', 'courage_fund_combined')),
  product_key text,
  storage_bucket text not null default 'courage-supporter-certificates',
  storage_path text not null,
  pdf_sha256 text not null,
  delivery_status text not null default 'stored'
    check (delivery_status in ('stored', 'preview_ready', 'sent', 'failed', 'revoked')),
  email_preview text,
  email_sent_at timestamptz,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists courage_supporter_certificates_reference_idx
  on public.courage_supporter_certificates (certificate_reference);

alter table public.courage_supporter_certificates enable row level security;

revoke all on table public.courage_supporter_certificates from public, anon, authenticated, service_role;
grant select, insert, update on table public.courage_supporter_certificates to service_role;

insert into storage.buckets (id, name, public)
values ('courage-supporter-certificates', 'courage-supporter-certificates', false)
on conflict (id) do update set public = false;
