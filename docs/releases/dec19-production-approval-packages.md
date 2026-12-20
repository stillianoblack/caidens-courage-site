# December 19 production approval packages

The forward-release candidate is the approved working baseline for final remediation and verification. This is not exact December source recovery. The November 11 baseline must not be deployed.

Package A publish was stopped on December 19 after function preservation failed. See `docs/releases/dec19-controlled-production-remediation.md`. Package B SQL was prepared and not executed. Package C inventory was completed; the private bucket was not created. Package D remains unapproved.

Current production deploy remains `6b0e1123e4f9b0d129c37cc5` on `https://caidenscourage.com`.

Updated PASS findings from the latest production SQL verification:

- Anonymous and authenticated roles cannot read `pilot_programs`.
- Anonymous and authenticated roles cannot execute `rename_pilot_program_transaction`.
- Service-role access remains intact.

Read-only production inspection on December 19 confirmed:

- Production still publishes 53 functions, including live `reveal-student-pin` and `reset-student-pin`.
- Empty POST requests to those PIN functions return 400 and no PIN field. Deployed function source still could not be downloaded.
- `academy-protected-asset` and `portal-code-recovery` are absent from the current production deploy.
- Production env includes web-push keys. `ENABLE_CHILD_INACTIVE_PUSH` is `false`.
- Current production published files can be inventoried: 790 files, including `main.aabd3d9d.js`.

## Package A — Targeted PIN and push function containment

Approval needed before execution.

Purpose: fail closed the unverified production PIN reveal/reset functions and disable push on the current December 1 deploy, without deploying the reconstructed application.

Exact production changes:

1. Download the currently published files from deploy `6b0e1123e4f9b0d129c37cc5`.
2. Keep those static files unchanged, including `main.aabd3d9d.js`.
3. Replace only these production functions with the stubs in `containment/dec19/functions/`:
   - `reveal-student-pin`
   - `reset-student-pin`
   - `save-push-subscription`
   - `send-push`
   - `notify-parent-push`
4. Leave `verify-student-pin` unchanged so student PIN login continues.
5. Leave `notify-child-inactive-scheduled` unchanged; it is already disabled by `ENABLE_CHILD_INACTIVE_PUSH=false`.
6. Do not deploy `academy-protected-asset`, `portal-code-recovery`, admin endpoints, or the reconstructed client in this package.

Expected verification after an approved containment deploy:

- `POST /.netlify/functions/reveal-student-pin` returns 403 `pin_reveal_disabled` and no PIN.
- `POST /.netlify/functions/reset-student-pin` returns 403 `pin_reset_disabled` and no PIN.
- Push endpoints return 403 `push_disabled`.
- Student PIN login still reaches `verify-student-pin`.
- Facilitator reveal/reset UI fails closed until a later verified function deploy.

Rollback:

- Restore deploy `6b0e1123e4f9b0d129c37cc5`.
- Do not restore permissive database grants as part of this rollback.

Impact:

- Facilitators and families cannot reveal or reset PINs until a verified replacement is approved.
- Students can still sign in with an existing PIN.

## Package B — Production catalog and privilege hardening

Approval needed before execution.

File: `supabase/migrations/20261219_production_catalog_and_privilege_hardening.sql`

Exact production changes:

1. Replace `adventures_anon_select` with published-row policy `adventures_published_read`.
2. Revoke table-level `adventures` SELECT from `anon` and `authenticated`.
3. Grant SELECT only on published adventure columns, excluding `facilitator_kit_pdf_url` and `is_admin_preview`.
4. Replace `adventure_months_select_all` with `adventure_months_published_read`.
5. Grant SELECT on the production `adventure_months` catalog columns.
6. Replace commerce policy `commerce_products_public_read_active` so it requires `is_active = true`.
7. Revoke table-level `commerce_products` SELECT and grant only catalog columns, excluding payment-link and Stripe columns.
8. Revoke browser EXECUTE on `set_commerce_products_updated_at` and `commerce_products_protect_checkout`.
9. Keep `rename_pilot_program_transaction(text, text)` revoked from browser roles.
10. Revoke default public-schema privileges for `postgres`. Apply the same `supabase_admin` default-privilege revoke in an owner session.

This package does not:

- Create isolated-only tables
- Drop `adult_email_preferences`, `engagement_campaigns`, or `engagement_send_decisions`
- Remove the 16 containment deny policies
- Restore client CRUD
- Change Stripe or billing

Rollback:

- Do not restore `qual=true` policies, kit-column grants, payment-column grants, or browser EXECUTE.
- If a catalog read regression appears, restore only the published-row policies and approved catalog column grants.

## Package C — Protected curriculum storage

Approval needed before execution. File copy, URL rewrite, and public-object unpublish each need their own later approval.

File: `supabase/migrations/20261219_production_protected_curriculum_storage.sql`

Read-only inventory to run first: `scripts/dec19ProductionStorageInventory.sql`

Exact production changes in the first storage approval:

1. Create private bucket `protected-curriculum`.
2. Add restrictive policy `deny client read protected curriculum files`.
3. Leave `adventure-assets` public so published adventure images continue to load.
4. Do not copy, move, rewrite, or delete files in this first storage approval.

Later approvals, not included in Package C execution:

1. Copy, do not move, kit-like `adventure-assets` objects into `protected-curriculum`.
2. Rewrite stored kit references to `protected-curriculum:` paths.
3. Deploy `academy-protected-asset` with a verified facilitator/admin session gate.
4. After copy verification, unpublish or delete the original public kit objects and invalidate their public URLs.

Public kit URLs remain retrievable until that later unpublish/delete approval. Creating the private bucket alone does not close the current public URL path.

Preserve incident evidence:

- Keep a read-only inventory of object names, sizes, and hashes before any copy.
- Leave original public objects in place until a later approved deletion.

Rollback:

- Keep `protected-curriculum` private.
- Do not restore public kit URLs.

## Package D — Controlled application deploy

Approval needed before execution. This is a later step, after Packages A–C or an explicit decision to combine them.

Exact production changes:

1. Deploy the approved forward-release candidate, not `56baebbd6` and not a claimed December SHA recovery.
2. Include verified session-gated `reveal-student-pin` and `reset-student-pin` only if PIN reveal/reset must return after Package A.
3. Include `portal-code-recovery` only together with approved creation of `portal_code_recoveries`.
4. Include `academy-protected-asset` only after `protected-curriculum` exists.
5. Keep billing disabled and Stripe unchanged.
6. Keep push disabled unless `PUSH_NOTIFICATIONS_ENABLED=true` is separately approved.
7. Do not create the remaining isolated-only reporting tables.

Rollback:

- Restore the then-current production deploy, or the Package A containment deploy if the reconstructed app must be withdrawn.
- Do not roll back to the November 11 Git baseline.
- Do not restore insecure database permissions or public kit access.

## Recommended approval order

1. Package A, current-deploy function containment.
2. Read-only storage inventory.
3. Package B, catalog and privilege hardening.
4. Package C, private bucket creation only.
5. Later copy, rewrite, protected-asset deploy, and public URL invalidation.
6. Package D, reconstructed application deploy.

Stop after preparing these packages. Do not execute them until each specific change is approved.
