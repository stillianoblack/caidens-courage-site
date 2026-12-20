-- Separate public adventure assets from protected facilitator kits.
-- Apply on the isolated database for testing.
-- Do not apply to production without separate approval.
-- Do not move or delete production files as part of this proposal.
-- Rollback must keep protected objects private.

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
