-- Proposed CRM Phase 4 migration. Do not apply to production in this pass.
-- Review against production schema bnopaocdqkknjzmmkaen.
-- Additive only. Does not drop or rewrite existing engagement, bookstore,
-- Academy, portal, or delivery tables.

alter table if exists public.automation_journeys
  drop constraint if exists automation_journeys_status_check;
alter table if exists public.automation_journeys
  add constraint automation_journeys_status_check
  check (status in ('Draft', 'Active', 'Paused', 'Completed', 'Disabled'));

create table if not exists public.crm_engagement_controls (
  id text primary key default 'global',
  emergency_stop boolean not null default true,
  last_successful_run timestamptz,
  next_scheduled_run timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('promotional', 'newsletter')),
  status text not null default 'Draft' check (status in ('Draft', 'Scheduled', 'Active', 'Paused', 'Completed')),
  segment text not null default 'consented_adults',
  template_id text not null default 'courage_chronicle',
  subject text not null,
  preheader text,
  image_id text,
  product_link_id text,
  discount_code text,
  body text,
  reviewed boolean not null default false,
  scheduled_for timestamptz,
  recurrence text not null default 'once' check (recurrence in ('once', 'weekly')),
  created_at timestamptz not null default now()
);

create table if not exists public.crm_automation_settings (
  automation_id text primary key,
  enabled boolean not null default false,
  status text not null default 'Disabled' check (status in ('Draft', 'Active', 'Paused', 'Disabled', 'Completed')),
  delay_hours integer not null default 0,
  frequency text not null default 'event',
  audience text not null default 'verified_adult',
  template_id text,
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_scheduler_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  queued_count integer not null default 0,
  processed_count integer not null default 0,
  suppressed_count integer not null default 0,
  failed_count integer not null default 0,
  emergency_stop boolean not null default false,
  detail text
);

create table if not exists public.crm_job_claims (
  event_key text primary key,
  claim_token text not null,
  claimed_at timestamptz not null default now(),
  status text not null default 'Claimed'
);

alter table public.crm_engagement_controls enable row level security;
alter table public.crm_campaigns enable row level security;
alter table public.crm_automation_settings enable row level security;
alter table public.crm_scheduler_runs enable row level security;
alter table public.crm_job_claims enable row level security;

revoke all on public.crm_engagement_controls from anon, authenticated;
revoke all on public.crm_campaigns from anon, authenticated;
revoke all on public.crm_automation_settings from anon, authenticated;
revoke all on public.crm_scheduler_runs from anon, authenticated;
revoke all on public.crm_job_claims from anon, authenticated;

insert into public.crm_engagement_controls (id, emergency_stop)
values ('global', true)
on conflict (id) do nothing;
