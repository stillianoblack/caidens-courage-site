-- Proposed CRM Growth and Sales Engagement migration.
-- Do not apply to production in this pass.
-- Review against production schema bnopaocdqkknjzmmkaen.
-- Additive only. Does not drop or rewrite existing engagement, bookstore,
-- Academy, portal, delivery, campaign, or email-media tables.
-- Prospects stay separate from opted-in newsletter contacts.

create table if not exists public.crm_growth_prospects (
  id uuid primary key default gen_random_uuid(),
  organization_name text not null,
  location text not null,
  state text not null,
  country text not null default 'US',
  timezone text,
  website text not null,
  contact_email text,
  contact_role text,
  professional_contact boolean not null default true,
  source_url text not null,
  source_name text,
  category text not null,
  partnership_opportunity text,
  relevance text,
  recommended_action text,
  recommended_outreach_message text,
  status text not null default 'Discovered' check (status in (
    'Discovered',
    'Qualified',
    'Outreach pending',
    'Contacted',
    'Responded',
    'Meeting scheduled',
    'Quote requested',
    'Converted',
    'Follow-up required',
    'Closed'
  )),
  discovered_at timestamptz not null default now(),
  follow_up_at timestamptz,
  responded_at timestamptz,
  unsubscribed_at timestamptz,
  newsletter_subscriber boolean not null default false,
  outreach_count_30d integer not null default 0,
  unique (organization_name, state, website)
);

create table if not exists public.crm_growth_outreach (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references public.crm_growth_prospects(id),
  subject text,
  body text,
  cta_label text,
  approved boolean not null default false,
  sent boolean not null default false,
  cancelled boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.crm_growth_reports (
  id uuid primary key default gen_random_uuid(),
  generated_at timestamptz not null default now(),
  metrics jsonb not null default '{}'::jsonb,
  new_opportunities integer not null default 0,
  recommended_priorities jsonb not null default '[]'::jsonb,
  fabricated boolean not null default false
);

create table if not exists public.crm_lead_captures (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  first_name text not null,
  journey text not null,
  organization_name text,
  campaign text,
  source text not null default 'public_lead_capture',
  marketing_consent boolean not null default false,
  adult_confirmed boolean not null default false,
  subscribed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (email, journey)
);

alter table public.crm_growth_prospects enable row level security;
alter table public.crm_growth_outreach enable row level security;
alter table public.crm_growth_reports enable row level security;
alter table public.crm_lead_captures enable row level security;

revoke all on public.crm_growth_prospects from anon, authenticated;
revoke all on public.crm_growth_outreach from anon, authenticated;
revoke all on public.crm_growth_reports from anon, authenticated;
revoke all on public.crm_lead_captures from anon, authenticated;
