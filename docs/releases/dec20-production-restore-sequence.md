# December 20 production restore sequence

This file prepares the remaining production actions. It does not authorize deployment, Stripe changes, historical-deploy deletion, storage SQL, catalog SQL, cache invalidation, or making the Netlify project public.

Preserve:

- Netlify project `quiet-pothos-3ae8ce`
- domains `caidenscourage.com` and `caidenvale.com`
- existing UI and `/story/books`
- existing database records
- existing approved Stripe Payment Links

Do not restore unrestricted anonymous or authenticated database permissions. Rollback must never reopen those permissions.

## Current gate

Storage containment verification passed on December 20, 2026 after the authorized `adventure-assets` CDN cache purge.

Confirmed:

- Dashboard verification: `adventure-assets`, `digital-books`, and `student_gallery` are private. The restrictive `adventure-assets` read policy is applied. `protected-curriculum` does not exist yet.
- Cached and uncached Week 1 and Week 2 facilitator PDF paths now return HTTP 400. No PDF body was retrievable.
- Anonymous listing of `adventure-assets` returns no objects.
- Stored Week 1 and Week 2 adventure images return HTTP 400 to the production anon key.
- Student tables `participants`, `student_family_links`, and `pilot_programs` remain closed to the production anon key.
- `portal_code_recoveries` and its three recovery RPCs deny anon and inherited PUBLIC access.

`protected-curriculum` is not required to deploy the current candidate. Existing kits remain in `adventure-assets` and can be signed by `academy-protected-asset`. The private bucket is required later only for new facilitator kit uploads.

The next approval items are the recovery migration and a Private deploy of the uncommitted candidate. Do not apply the migration or deploy without separate approval.

## Candidate identity

- Working branch: `hotfix/adult-camp-family-claim`
- Git HEAD: `56baebbd6a5c96489b5f6b45410a765c8c02dc00`
- The release candidate is the uncommitted working tree on that HEAD. It is not a committed SHA.
- Do not deploy `56baebbd6` itself.

## Historical deployment containment

Evidence export: `docs/releases/dec20-historical-deploy-evidence.json`

Current inventory:

- 92 deployments
- 74 ready
- 64 ready deployments still contain PIN, verify-PIN, and push functions
- published deploy is `6b27cd3e4e59a216a41ee603`
- accidentally published staging artifact `6b27cc63c81c629aaadaa771` is included in the evidence export

Containment plan:

1. Keep the project Private.
2. Keep the evidence export.
3. Do not delete any deployment until separately approved.
4. After a verified replacement deploy is published, keep the project Private until historical permalinks cannot invoke the unverified functions.
5. If deletion is later approved, delete only after the evidence export is stored, and never delete the current published deploy until the replacement is verified.

## `www.caidenvale.com` TLS repair

Diagnosis:

- `www.caidenvale.com` resolves to Netlify addresses `18.208.88.157` and `98.84.224.111`.
- The hostname is not a Netlify domain alias on `quiet-pothos-3ae8ce`.
- HTTPS currently presents the default `*.netlify.app` certificate, which does not match `www.caidenvale.com`.
- The current production certificate covers `caidenscourage.com`, `caidenvale.com`, and `www.caidenscourage.com`.

Prepared repair, after approval:

1. Add `www.caidenvale.com` as a domain alias on the existing Netlify project.
2. Wait for Netlify to issue a certificate that includes `www.caidenvale.com`.
3. Verify HTTPS hostname match and that `/story/books` loads on that host.
4. Do not create a new Netlify project, domain, or bookstore.

## Production migration and deployment sequence

Execute only after the matching approval step below.

1. Storage containment verification is complete. Keep `adventure-assets` private. Do not create `protected-curriculum` unless new kit uploads must work immediately after deploy.
2. Confirm anonymous list and object GET continue to fail for `adventure-assets`, including cached kit PDFs.
3. Apply `supabase/migrations/20261220_production_portal_code_recoveries.sql` only with the recovery-function deploy.
4. Deploy the verified candidate while the project remains Private.
5. Confirm the published function inventory by name.
6. Confirm PIN, push, digital checkout, and membership billing stay closed.
7. Confirm authorized curriculum delivery and `/story/books`.
8. Apply catalog and privilege hardening only after the replacement application is live, because the current production client still reads catalog columns.
9. Hold the managed-role default-privilege migration.
10. Repair `www.caidenvale.com` TLS.
11. Review Stripe webhook failures and reconcile physical payments without changing Stripe configuration.
12. Make the project public only after both-domain journeys, storage, functions, PIN/push, bookstore, webhooks, and historical permalinks are verified.
13. Contain or, if later approved, delete historical deployments only after evidence is preserved.
