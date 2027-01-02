-- The Courage Fund contribution records.
-- Additive only. Do not apply to production without separate approval.
-- Contributions stay separate from merchandise, bookstore, Academy, and school revenue.

create table if not exists public.courage_fund_webhook_events (
  stripe_event_id text primary key,
  event_type text not null,
  outcome text,
  created_at timestamptz not null default now()
);

create table if not exists public.courage_fund_contributions (
  id uuid primary key default gen_random_uuid(),
  stripe_checkout_session_id text not null unique,
  stripe_payment_intent_id text,
  amount_cents integer not null check (amount_cents >= 50),
  currency text not null default 'usd',
  customer_email text,
  purpose text not null check (purpose in ('courage_fund_standalone', 'courage_fund_combined')),
  product_key text,
  status text not null default 'paid' check (status in ('paid', 'refunded')),
  refunded_amount_cents integer not null default 0 check (refunded_amount_cents >= 0),
  revenue_class text not null default 'contribution' check (revenue_class = 'contribution'),
  created_at timestamptz not null default now()
);

create index if not exists courage_fund_contributions_payment_intent_idx
  on public.courage_fund_contributions (stripe_payment_intent_id);

alter table public.courage_fund_webhook_events enable row level security;
alter table public.courage_fund_contributions enable row level security;

revoke all on table public.courage_fund_webhook_events from public, anon, authenticated, service_role;
revoke all on table public.courage_fund_contributions from public, anon, authenticated, service_role;

-- Service role bypasses RLS but still needs explicit table grants. No delete grant.
grant select, insert, update on table public.courage_fund_webhook_events to service_role;
grant select, insert, update on table public.courage_fund_contributions to service_role;
