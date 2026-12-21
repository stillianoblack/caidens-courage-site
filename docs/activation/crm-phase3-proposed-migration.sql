-- Proposed CRM Phase 3 migration. Do not apply to production in this pass.
-- Review against production schema bnopaocdqkknjzmmkaen.
-- Existing tables preserved: adult_email_preferences, engagement_campaigns,
-- engagement_send_decisions, email_delivery_logs, integration_logs,
-- bookstore_orders, academy_bundle_claims, academy_entitlements.
-- Absent today: contacts, organizations, contact_activity,
-- automation_enrollments, email_suppressions, resend_events, email_queue.
-- This file adds only missing CRM objects. It does not drop, rewrite, or
-- grant browser access to existing production tables.

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('school_prospect', 'institutional_partner', 'other')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  first_name text not null,
  classification text not null check (classification in (
    'potential_customer',
    'verified_book_purchaser',
    'academy_adult_member',
    'educator',
    'school_prospect',
    'institutional_partner'
  )),
  organization_id uuid references public.organizations(id),
  source text not null default 'admin_manual',
  notes text,
  marketing_consent boolean not null default false,
  consent_source text,
  consent_documented_at timestamptz,
  unsubscribed_at timestamptz,
  bounced_at timestamptz,
  complained_at timestamptz,
  verified_purchase boolean not null default false,
  academy_activated_at timestamptz,
  last_activity_at timestamptz,
  is_child boolean not null default false,
  created_at timestamptz not null default now(),
  constraint contacts_adult_only check (is_child = false),
  constraint contacts_email_unique unique (email)
);

create table if not exists public.contact_activity (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references public.contacts(id),
  activity_type text not null,
  detail text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.automation_journeys (
  journey_id text primary key,
  status text not null default 'Active' check (status in ('Draft', 'Active', 'Paused', 'Completed')),
  updated_at timestamptz not null default now()
);

create table if not exists public.automation_enrollments (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts(id),
  journey_id text not null,
  status text not null default 'Scheduled' check (status in (
    'Draft', 'Scheduled', 'Active', 'Paused', 'Completed', 'Suppressed', 'Delivered', 'Failed'
  )),
  event_key text not null unique,
  scheduled_for timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.email_queue (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid references public.automation_enrollments(id),
  contact_id uuid references public.contacts(id),
  email text not null,
  journey_id text not null,
  event_key text not null unique,
  classification text not null,
  essential boolean not null default false,
  status text not null default 'Scheduled' check (status in (
    'Draft', 'Scheduled', 'Active', 'Paused', 'Completed', 'Suppressed', 'Delivered', 'Failed'
  )),
  attempts integer not null default 0,
  scheduled_for timestamptz,
  next_attempt_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

create table if not exists public.email_template_overrides (
  template_id text primary key,
  subject text,
  preheader text,
  updated_at timestamptz not null default now()
);

create table if not exists public.email_suppressions (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  reason text not null check (reason in ('unsubscribed', 'bounced', 'complained', 'child_recipient')),
  created_at timestamptz not null default now(),
  unique (email, reason)
);

create table if not exists public.resend_events (
  id uuid primary key default gen_random_uuid(),
  provider_message_id text,
  event_type text not null,
  email text,
  payload jsonb,
  created_at timestamptz not null default now()
);

alter table public.contacts enable row level security;
alter table public.organizations enable row level security;
alter table public.contact_activity enable row level security;
alter table public.automation_journeys enable row level security;
alter table public.automation_enrollments enable row level security;
alter table public.email_queue enable row level security;
alter table public.email_template_overrides enable row level security;
alter table public.email_suppressions enable row level security;
alter table public.resend_events enable row level security;

revoke all on public.contacts from anon, authenticated;
revoke all on public.organizations from anon, authenticated;
revoke all on public.contact_activity from anon, authenticated;
revoke all on public.automation_journeys from anon, authenticated;
revoke all on public.automation_enrollments from anon, authenticated;
revoke all on public.email_queue from anon, authenticated;
revoke all on public.email_template_overrides from anon, authenticated;
revoke all on public.email_suppressions from anon, authenticated;
revoke all on public.resend_events from anon, authenticated;

-- No privileged CRM routines are created in this proposal.
-- Existing production grants and policies are left unchanged.
