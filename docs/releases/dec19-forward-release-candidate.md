# December 19 forward-release candidate

This document records an alternative release baseline. It is not a claim that the December 1 production Git SHA was recovered. The November 11 commit `56baebbd6a5c96489b5f6b45410a765c8c02dc00` remains the last recoverable Git HEAD and must not be deployed as production source.

The product owner approved this forward-release candidate as the working baseline for final remediation and verification on December 19, 2026.

Nothing in this document authorizes deployment, GitHub push, production migrations, billing changes, or access to real student records.

## Provenance

| Item | Value |
| --- | --- |
| Branch | `hotfix/adult-camp-family-claim` |
| Recoverable Git HEAD | `56baebbd6a5c96489b5f6b45410a765c8c02dc00` |
| December production deploy | `6b0e1123e4f9b0d129c37cc5` |
| Production `commit_ref` | none |
| Production source zip | none |
| Production client bundle | `main.aabd3d9d.js` |
| Production audit CSV SHA-256 | `88d7af683c195bf0eb7e9f3d35f605b9a64d1c79b12258b55cc6c22b19539ad1` |
| `package-lock.json` SHA-256 | `ff8beb5969258f010b375248b2590f7e4e48046e67cf97c3083a58ac9d4e8b80` |
| Official staging build tree SHA-256 | `9e5a734c7542511d65f7d0a98a5a485c20c97dea12518edec3cc8c55742d51fb` |
| Official staging main bundle | `main.8a6da651.js` |
| Official staging main bundle SHA-256 | `9d1f47314d012d8aa525da0770c3715f118e9170a7e69b65483e93e6d0fcb469` |
| Staging project ref | `gpcsombdaxlvlizoupqw` |
| Production project ref deny-list | `bnopaocdqkknjzmmkaen` |

Pinned runtime packages from the lockfile include React `18.2.0` and `@supabase/supabase-js` `2.108.1`.

The official staging build used `CONTEXT=deploy-preview`, staging identity, and the production project deny-list. The reconstructed bundle contains `portal-code-recovery`, `academy-protected-asset`, `admin-pilot-cleanup`, `admin-emergency-add-student`, and `admin-participant-reassignment`. It does not contain the production `Look Up Codes` recovery UI. The production project ref appears only as a deny-list value. The staging Supabase URL is present. The production Supabase URL is absent.

## Production versus isolated schema

Production inventory from the December 19 audit CSV contains 46 public tables. The isolated reconstruction contains 56 public tables.

Shared tables: 43.

Production-only tables, which must be preserved:

- `adult_email_preferences`
- `engagement_campaigns`
- `engagement_send_decisions`

Isolated-only tables:

| Table | Purpose | Create in production for this release? |
| --- | --- | --- |
| `portal_code_recoveries` | Hashed facilitator recovery codes | Yes, only with an approved `portal-code-recovery` deploy |
| `family_claim_attempts` | Claim rate limiting | Only if claim-hardening functions are approved |
| `family_claim_verifications` | Claim verification records | Only if claim-hardening functions are approved |
| `family_claim_email_sink` | Isolated mail simulator | Never |
| `admin_audit_events` | Dedicated admin audit log | Optional; isolated helpers fall back to `integration_logs` |
| `program_code_aliases` | Optional renamed-code lookup | No; missing table is tolerated |
| `student_compatibility_sessions` | Alternate student session store | No; production currently uses `kid_play_sessions` |
| `participant_quests` | Quest progress | No automatic create; reconstructed client still references it |
| `participant_week_progress` | Week-grade progress | No automatic create |
| `academy_reporting_overrides` | Admin academy reporting | No |
| `pilot_outcome_reports` | Admin outcome reports | No |
| `pilot_rollout_notes` | Admin rollout notes | No |
| `pilot_rollout_state` | Admin rollout state | No |

Do not create every isolated-only table in production.

## Confirmed production discrepancies

From the audit CSV:

- Client grants remain only `pilot_waitlist` INSERT and SELECT on `adventures`, `adventure_months`, and `commerce_products`.
- All 46 production tables have RLS enabled.
- Sixteen `incident_containment_deny_clients` restrictive policies are present.
- Permissive `qual=true` policies still exist underneath containment, including `adventures_anon_select`, `adventure_months_select_all`, and `commerce_products_public_read_active`.
- Production public content columns still include `adventures.facilitator_kit_pdf_url`, `adventures.is_admin_preview`, and commerce payment columns.
- `adventure-assets` is public and has policy `public read adventure asset files`.
- `digital-books` and `student_gallery` are private.
- Latest production SQL verification: anonymous and authenticated roles cannot read `pilot_programs` or execute `rename_pilot_program_transaction`. Service-role access remains intact.
- Commerce trigger helpers remain executable by browser roles.
- Default privileges still grant `anon` and `authenticated` on future public objects for `postgres` and `supabase_admin`.
- Realtime publications are empty.
- Production does not contain `protected-curriculum`.

The December 1 production client still contains the vulnerable facilitator recovery lookup. Current production `pilot_programs` client SELECT is denied, so that lookup should fail closed while containment remains intact.

## Narrow production migration plan

Apply nothing without separate approval. Rollback must never restore unrestricted anonymous or authenticated access.

1. Keep current production containment, deny policies, and revoked client CRUD.
2. Restrict published curriculum and commerce reads with column grants and published-row policies. Deny `facilitator_kit_pdf_url`, `is_admin_preview`, and payment-link or Stripe columns to browser roles.
3. Keep browser EXECUTE revoked on `rename_pilot_program_transaction(text, text)` and revoke the commerce trigger helpers. Latest production SQL verification already shows rename EXECUTE denied to browser roles.
4. Harden default privileges for both `postgres` and `supabase_admin`. The `supabase_admin` change requires the owner role.
5. Create `portal_code_recoveries` only together with an approved recovery-function deploy.
6. Create claim-hardening tables only if those functions are approved.
7. Do not create `family_claim_email_sink` or the remaining isolated-only reporting tables as part of this release.

## Storage migration and CDN invalidation plan

Preserve incident evidence. Do not move or delete production files without approval.

1. Inventory production `adventure-assets` objects whose paths contain facilitator kits or membership resources. Keep a read-only copy of object names, sizes, and hashes.
2. Create private bucket `protected-curriculum`.
3. Copy, do not move, protected objects into the private bucket.
4. After copy verification, update stored kit references to `protected-curriculum:` paths through an authorized admin path.
5. Serve protected files only through `academy-protected-asset`, which requires an admin or facilitator session and returns a 60-second signed URL bound to the stored week path.
6. Keep genuinely public adventure images and published PDFs on `adventure-assets` only after confirming they are not kits or membership files.
7. After the private copies are verified, invalidate CDN or public URLs for the previously public kit objects.
8. Leave original public objects in place until a later approved deletion.
9. Rollback keeps `protected-curriculum` private and does not restore public kit URLs.

Isolated verification already showed that public URLs, anonymous download, anonymous listing, anonymous signed-URL generation, unauthenticated endpoint access, listing actions, and alternate-path signing cannot retrieve a synthetic protected kit. An authorized facilitator received a 60-second signed URL.

## Student PIN containment

Isolated `reveal-student-pin` and `reset-student-pin` require runtime validation, same-host origin, and a server-verified family or facilitator session with program ownership. Isolated tests denied missing sessions, invalid credentials, expired facilitator sessions, and cross-program students. Authorized facilitator reveal and reset succeeded.

The deployed production function source was not downloaded. Production PIN safety remains unverified. Do not probe production PIN endpoints with real or guessed student IDs.

Targeted containment recommendation: disable production `reveal-student-pin` and `reset-student-pin` at Netlify until a verified session-gated version is approved. Do not deploy the reconstructed application as the emergency PIN fix. Do not patch minified production JavaScript.

## Push notifications

Disposable isolated web-push credentials were generated for local testing only. Production secrets were not used. The isolated `save-push-subscription` endpoint denied a missing family session and persisted an authorized synthetic subscription.

The existing Family Settings Notifications tab stores local preference toggles and does not start a browser push subscription. End-to-end delivery remains unverified.

Push notifications are disabled for this release. Client subscription requires `REACT_APP_PUSH_NOTIFICATIONS_ENABLED=true`. Server send and save require `PUSH_NOTIFICATIONS_ENABLED=true`.

## Administrative operations

Authorized server endpoints now exist for admin cleanup preview, emergency student addition, and participant reassignment preview. Each requires a verified admin session. Isolated tests denied a missing admin session, rejected an unknown program, and kept reassignment preview inside the source program. Browser verification used synthetic Browser Camp records only.

Isolated `pilot_programs` still lacks archive and protection columns, so archive remains blocked in the isolated UI until those columns exist. Production archive-column presence was not re-queried in this phase.

## Verification completed on December 19

- Isolated release-blocker suite: 26/26
- Isolated recovery suite: 11/11
- Isolated containment suite: 29/29
- Isolated academy-records suite: passed
- Isolated Phase 6 authorization suite: passed
- Unit suite: 178/178 suites, 948/948 tests
- Official staging build: passed
- Billing remains disabled
- Production containment was not modified

## Rollback plan

1. Keep the current December 1 production deploy and containment in place until a later approved cutover.
2. If a later approved function-only containment is applied, rollback is to re-enable the previous function versions only after source review. Do not restore permissive database grants.
3. If a later approved reconstructed deploy is applied, rollback is to the current production deploy `6b0e1123e4f9b0d129c37cc5`, not to the November 11 Git baseline.
4. Storage rollback keeps protected objects private.
5. Do not restore `qual=true` client policies, public kit URLs, or browser EXECUTE on privileged functions.

## Approval required

The working baseline is approved. Production mutations are not approved. Exact production packages are listed in `docs/releases/dec19-production-approval-packages.md`.
