-- Emergency production storage containment.
-- Prepared December 19, 2026 for manual dashboard execution.
-- Do not delete, move, or rewrite storage objects.
-- Preserve existing objects and metadata as incident evidence.
-- Do not restore public adventure-assets access as part of rollback.
-- Do not execute the application-role or managed-role migrations from this file.

-- 1. Make adventure-assets private. Objects stay in place.
update storage.buckets
set public = false
where id = 'adventure-assets';

-- 2. Remove unrestricted browser read access to adventure-assets.
drop policy if exists "public read adventure asset files" on storage.objects;

drop policy if exists "deny client read adventure asset files" on storage.objects;
create policy "deny client read adventure asset files"
  on storage.objects
  as restrictive
  for select
  to anon, authenticated
  using (bucket_id <> 'adventure-assets');

-- 3. Create private protected-curriculum. Do not copy files in this step.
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
