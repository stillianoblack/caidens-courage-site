-- Read-only production storage containment verification.
-- December 20, 2026.
-- Do not run writes from this file.
-- Do not export object bodies, signed URLs, or student tables.
-- Review locally. Do not paste object paths into chat or tickets.

select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
order by id;

select
  policyname,
  cmd,
  roles,
  permissive,
  qual,
  with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
order by policyname;

select
  case
    when name like '%facilitator_kit%' or name like 'kits/%' or name like '%/kits/%' then 'kit_like'
    else 'other'
  end as object_class,
  count(*) as object_count
from storage.objects
where bucket_id = 'adventure-assets'
group by 1
order by 1;

select
  bucket_id,
  count(*) as object_count
from storage.objects
where bucket_id in ('adventure-assets', 'protected-curriculum', 'digital-books')
group by 1
order by 1;

select
  week_number,
  status,
  is_admin_preview,
  case
    when facilitator_kit_pdf_url is null or btrim(facilitator_kit_pdf_url) = '' then 'empty'
    when facilitator_kit_pdf_url like '%/storage/v1/object/public/adventure-assets/%' then 'public_adventure_assets'
    when facilitator_kit_pdf_url like 'protected-curriculum:%' then 'protected_curriculum'
    else 'other'
  end as kit_url_class
from public.adventures
order by week_number;
