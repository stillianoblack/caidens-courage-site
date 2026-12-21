-- Proposed Email Media Library storage.
-- Do not apply to production until a separate approval.
-- This does not modify student gallery, adventure-assets, or protected-curriculum.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'email-marketing-assets',
  'email-marketing-assets',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create table if not exists public.crm_email_media_assets (
  id text primary key,
  name text not null,
  alt text not null,
  source text not null,
  archived boolean not null default false,
  current_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_email_media_versions (
  asset_id text not null references public.crm_email_media_assets(id),
  version integer not null,
  original_path text not null,
  email_path text not null,
  email_mime text not null,
  original_bytes integer,
  email_bytes integer,
  width integer,
  height integer,
  created_at timestamptz not null default now(),
  primary key (asset_id, version)
);

alter table public.crm_email_media_assets enable row level security;
alter table public.crm_email_media_versions enable row level security;
