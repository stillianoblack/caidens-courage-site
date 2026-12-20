-- Production protected-curriculum bucket.
-- Prepared December 19, 2026.
-- Do not apply without separate approval.
-- Do not move, overwrite, or delete production files as part of this migration.
-- Do not make adventure-assets private; published adventure images remain public.
-- Rollback must keep protected-curriculum private.

insert into storage.buckets (id, name, public)
values ('protected-curriculum', 'protected-curriculum', false)
on conflict (id) do update
set public = false;

drop policy if exists "public read protected curriculum files" on storage.objects;
drop policy if exists "deny client read protected curriculum files" on storage.objects;
create policy "deny client read protected curriculum files"
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'protected-curriculum')
  with check (bucket_id <> 'protected-curriculum');
