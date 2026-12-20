# December 20 production restore checklist

Priority: restore the existing Caiden's Courage production application and the existing physical bookstore on the original `caidenvale.com` URL.

This document does not authorize deployment, GitHub push, Stripe changes, production SQL, storage mutations, making the Netlify project public, deleting historical deployments, or overwriting production records.

Nothing in this pass created a separate bookstore, Netlify project, repository, domain, or purchasing system.

## Current production state

| Item | Verified state |
| --- | --- |
| Netlify project | `quiet-pothos-3ae8ce` remains Private for production and previews |
| Published deploy | `6b0e1123e4f9b0d129c37cc5` from December 1, 2026 |
| `https://caidenscourage.com` | Unauthenticated access blocked; Netlify team protection page |
| `https://caidenvale.com/story/books` | Unauthenticated access blocked; Netlify team protection page |
| `https://www.caidenscourage.com` | HTTP 401 |
| `https://www.caidenvale.com` | TLS hostname mismatch |
| Stripe | Unchanged. Dashboard sign-in required. Webhook POSTs return 401 while the project is private |
| Membership billing | Disabled |
| Digital checkout | Disabled |
| Isolated reconstructed app | Running at `http://127.0.0.1:8888` against disposable local Supabase only |

## 1. Storage containment

Public object URLs now return HTTP 400 for Week 1 and Week 2 facilitator kits, a non-kit adventure object, `digital-books`, and `protected-curriculum`. That is a partial improvement from the December 19 public HTTP 200 kit URLs.

Unrestricted client access is **not** removed:

- The production anon key can still list `adventure-assets` (5 top-level entries).
- The production anon key can still GET Week 1 and Week 2 kit objects through `/storage/v1/object/adventure-assets/...` and receive HTTP 200 PDF responses. Object bodies were not saved.
- `digital-books` anon list returns `[]`.
- `protected-curriculum` anon list returns HTTP 200 with `[]`. Bucket existence is likely, but dashboard policy confirmation is still required.
- Week 1 and Week 2 still store `public_adventure_assets` kit URL class. Week 2 remains `is_admin_preview=true`.

Supabase dashboard is signed out. Remaining storage SQL was not executed.

Required remaining storage work, after dashboard sign-in:

1. Run the read-only inventory in `scripts/dec19ProductionStorageInventory.sql`.
2. Confirm `adventure-assets.public = false`.
3. Drop `public read adventure asset files` if it still exists.
4. Add the restrictive deny policy from `supabase/migrations/20261219_emergency_storage_containment.sql`.
5. Confirm private `protected-curriculum` exists and has the restrictive deny policy.
6. Re-test that anon list and anon GET of kit objects fail.
7. Do not delete objects, move files, or rewrite database paths.

## 2. Remaining production SQL versus live schema

Live production catalog schema was re-read with the production anon key. Catalog tables still allow `select=*`.

`adventures` still exposes 43 columns, including `facilitator_kit_pdf_url` and `is_admin_preview`.  
`adventure_months` still exposes all 18 columns.  
`commerce_products` still exposes 20 columns, including `payment_link_url`, `stripe_price_id`, `stripe_product_id`, and `payment_link_verified_at`.

Reviewed against that live schema:

| File | Production action |
| --- | --- |
| `20261219_emergency_storage_containment.sql` | Still required. Not executed. |
| `20261219_production_catalog_and_privilege_hardening.sql` | Compatible with the live column lists. Hides kit URL, admin-preview, and payment/Stripe columns. Keeps service-role access. Not executed. Coordinate with the application release because the current production client still reads catalog tables and kit URLs. |
| `20261219_production_managed_role_default_privileges.sql` | Hold. Requires `supabase_admin` or superuser. |
| `20261219_portal_code_recovery.sql` | Creates isolated recovery table. Apply only with an approved recovery-function deploy. |
| `20261219_family_claim_hardening.sql` | Isolated/local review only. Do not apply without separate approval. |
| `20261219_family_student_access_security.sql` | Isolated/local review only. Production already denies client reads of `participants` and `student_family_links`. |
| `20261219_production_incident_containment.sql` | Already applied. Do not re-apply. |
| `20261219_expanded_production_containment.sql` | Already applied. Do not re-apply. |
| `20261219_published_content_read_policies.sql` | Superseded by the catalog hardening file. |
| `20261219_curriculum_and_commerce_client_reads.sql` | Superseded by the catalog hardening file. |
| `20261219_function_and_default_privilege_hardening.sql` | Partially superseded. Use the production catalog file for ordinary-role changes. |
| `20261219_protected_curriculum_storage.sql` | Isolated proposal. Superseded for emergency by the emergency storage file. |
| `20261219_production_protected_curriculum_storage.sql` | Earlier bucket-only file. Emergency storage file is the current manual procedure. |

Closed production tables remain closed: anon reads of `participants`, `pilot_programs`, `student_family_links`, and `pilot_waitlist` return 401.

Do not restore insecure database permissions. Rollback must never reopen unrestricted anon or authenticated access.

## 3. Release candidate completeness

The reconstructed candidate is **not** a complete production release.

Production deploy functions: 53.  
Candidate functions: 59.

Present in production and missing from the candidate:

- `admin-engagement`
- `admin-pilot-program-edit`
- `admin-stripe-purchaser-audience`
- `engagement-unsubscribe`

The current production client still calls `admin-pilot-program-edit` and `admin-engagement`.

Present in the candidate and absent from production:

- `academy-protected-asset`
- `admin-emergency-add-student`
- `admin-participant-reassignment`
- `admin-pilot-cleanup`
- `adult-camp-family-claim`
- `facilitator-rename-program`
- `facilitator-student-claim-code`
- `portal-academy-records`
- `portal-code-recovery`
- `portal-student-gallery`

The current production client still contains the vulnerable facilitator recovery UI (`Look Up Codes`) and `admin_email` lookup. Production `pilot_programs` client SELECT remains denied, so that lookup should fail closed while containment remains intact. Production does not contain `portal-code-recovery`.

## 4. PIN, recovery, and push

Keep these disabled or session-gated until verified:

| Function | Production deploy | Candidate / isolated |
| --- | --- | --- |
| `reveal-student-pin` | Live unverified function. Currently unreachable because the project is private. | Session-gated. Isolated missing session returns 401. Isolated authorized facilitator reveal succeeded. |
| `reset-student-pin` | Live unverified function. Currently unreachable because the project is private. | Session-gated. Isolated missing session returns 401. |
| Facilitator recovery | Production client lookup remains. Fail-closed by `pilot_programs` deny. | `portal-code-recovery` returns a generic accepted response. Isolated hashed recovery tests passed. Production table `portal_code_recoveries` is absent. |
| Push | Live functions remain on the published deploy. | Disabled unless `PUSH_NOTIFICATIONS_ENABLED=true`. Isolated endpoints return 403 `push_disabled`. Production env does not define that flag. |

Do not probe production PIN endpoints with real student IDs.

## 5. Isolated journey verification

Synthetic records only. Production journeys cannot be completed while the project is private.

| Journey | Isolated result |
| --- | --- |
| Student PIN login | PASS. `/kids/login` opened the existing camp login. Synthetic student reached weekly adventures. |
| Weekly adventures | PASS. Week 1 review opened with completed missions and downloads. Later weeks remained locked. |
| Family Portal | PASS. `/family-hub` loaded the linked child, persisted baseline, and completed B-4 Check-In. |
| Facilitator Portal | PASS. Existing access-code form opened `/program-dashboard/roster` with the synthetic camp roster. |
| Assessment persistence | PASS. Family Portal showed Baseline Complete and B-4 Check-In Complete. Isolated academy-record tests persisted assessments. |
| Admin | PASS for reconstructed admin. `/admin` login opened Manage Accounts and Commerce. Candidate admin is missing production program-edit and engagement tools. |
| Physical bookstore page | PASS for page render. `/story/books` showed the existing Caiden Vale product page. Purchases stayed disabled on localhost. |

Isolated automated suites: containment 29/29, release-blocker 26/26, recovery 11/11, academy records 14/14.

## 6. Physical bookstore

Customers must buy physical books through the existing `/story/books` route on `caidenvale.com` and `caidenscourage.com`.

Verified:

- Both production hosts currently block `/story/books` because the project is private.
- The published December 1 client already contains the existing bookstore page and the previously approved Stripe Payment Link IDs for paperback, hardcover, paperback bundle, and hardcover bundle.
- The reconstructed client uses the same approved links on production hosts when `paymentLinkCheckoutAllowed()` is true.
- Isolated `/story/books` preserved the existing design, format radios, and branding. Checkout stayed disabled because localhost is not a production host.
- Shop links in the reconstructed portal still point to `https://caidenvale.com/story/books`.
- Live production catalog: paperback active $30 with the approved paperback link; hardcover inactive $49.99 with no payment link; `hardcover_bundle` active $59.99 with the reserved historical link that the published client already blocks; adventure bundles inactive.
- Session-based `bookstore-physical-checkout` is not the original live purchasing path. It currently requires `BOOKSTORE_PHYSICAL_SALES_ENABLED=true`, which is absent from production env, and it rejects live Stripe keys.
- `BOOKSTORE_DIGITAL_SALES_ENABLED` is absent. Digital sales remain off.
- Membership checkout remains `live_billing_disabled`.

Do not create a new purchasing system. Do not modify Stripe without explicit approval. After the site can be opened, restore purchasing by publishing a complete verified build of the existing application that keeps the original payment-link checkout.

## 7. Stripe webhook failures and order reconciliation

Stripe dashboard sign-in is required. Delivery-failure history could not be reviewed.

While the project is private:

- `POST /.netlify/functions/bookstore-stripe-webhook` returns 401 on both production domains.
- `POST /.netlify/functions/academy-stripe-webhook` returns 401 on both production domains.
- Stripe cannot deliver webhooks to a private Netlify project.

The reconstructed webhook handlers already ignore duplicate Stripe event IDs. Physical payment-link orders may not create application Checkout Sessions, so fulfillment cannot rely on webhook replay alone.

Reconciliation plan, after Stripe dashboard access and before reopening:

1. Export Stripe webhook delivery failures and successful payments from the containment window forward.
2. Separate membership, digital, and physical payments. Leave membership and digital fulfillment disabled.
3. For each physical payment, match Stripe payment ID, customer email, amount, and product to existing order and fulfillment records. Do not overwrite unmatched production rows automatically.
4. Mark already-recorded payments as reconciled. Do not fulfill them again.
5. Queue missed physical payments for manual fulfillment review.
6. After the project can receive webhooks, replay only failed events that have no matching order. Confirm the handler returns duplicate for already-seen event IDs.
7. Keep a written exception list for amount mismatches, especially the reserved historical $59.00 link.
8. Do not change Stripe webhook URLs, products, prices, or payment links without explicit approval.

## 8. Historical Netlify deployments

Inventory on December 20, 2026:

- 91 deployments total
- 72 ready
- 62 ready deployments still contain `reveal-student-pin`, `reset-student-pin`, `verify-student-pin`, `save-push-subscription`, `send-push`, `notify-parent-push`, and `notify-child-inactive-scheduled`
- 10 ready deployments do not contain those functions
- 19 deployments are error, uploading, or new, including unpublished draft `6b2707cfd0bab1eed4c865a4`

While the project is private, sampled current, November, and July permalinks return 401, including PIN function POSTs.

If the project becomes public before those permalinks are contained, the 62 ready deployments can expose the unverified PIN and push functions again.

Evidence-preserving containment plan. Do not delete deployments without approval.

1. Keep the project Private.
2. Export and retain deploy IDs, created times, contexts, function lists, and file hashes for every ready deployment.
3. After a complete verified production deploy is published, keep the project Private until historical permalinks cannot invoke vulnerable functions.
4. Preferred containment without deletion: leave the project Private, or enable an equivalent Netlify restriction that covers production, previews, and permalinks.
5. If deletion is later approved, delete only after the evidence export is stored, and never delete the current published deploy until the replacement is verified.
6. Re-test sampled historical permalinks after any visibility change.

Ready deployments that still contain the sensitive functions:

`6b0e1123e4f9b0d129c37cc5`, `6b0e0f862984f9b5d5d85783`, `6b0e0d3922e11347755c1517`, `6aff48b77904dc10207601ea`, `6afe9ee2f78e2ff3c8cea4ca`, `6afddb3d881d8c0ee7be984f`, `6afd73241604f99a9ad1163a`, `6afd70613ff5e8c931adb0aa`, `6afd6f90286dd5505954320a`, `6afcff819d06256f242b33c7`, `6afcd0ce08c72eb27d364adf`, `6afcd0832b3cd1a2db219c7a`, `6afcc2a3c7709f689e3e849a`, `6afcc1f276ec0f1af98ae9ad`, `6afc9d3240a9aead526476cd`, `6afc9cb96d78d59b93354a12`, `6afc9c4a3fe4370f60075c55`, `6afc978c0d6c03c6f4c2cca5`, `6afc9707de3569c3e7174bcf`, `6afc967c5733fd1af824ff3c`, `6afc93e64cebf78a52f6bdf5`, `6afc93babd61552cf9b23e39`, `6afbcabdc06ca11f7bc15762`, `6afbca1ede28de16a10f3922`, `6afbbcc4e8984a81c8a53f89`, `6afbb8ec4847d5be139fa040`, `6afb7d02933155926c995c97`, `6afb22e4cad0697597e06ffa`, `6af77a27277f60809ce88270`, `6af76e562733c3595e803041`, `6af75b8cb856a1cf85baa60e`, `6af721d45f49acb0aa8bbfa7`, `6af4bdc8cea2ab58a611b78c`, `6af4b1bef2d2283baaf04449`, `6af4aa214d0d33545ff98558`, `6af39003300523ae24c2722f`, `6af36b18f87fc94ac8bde77a`, `6af3669be3803336319deb9a`, `6ae94332bdaa35357a8006ef`, `6ae575c954f922bad1f5bc01`, `6ae56b98b6cefa5f2854fdff`, `6a7a3ad257557d59dfdc5617`, `6a7a37c59aa5a6fe6626e930`, `6a7a339fa8ac8ef20e5431bc`, `6a78bebaeeb48fd4ce22cc3c`, `6a78b5612187ba0f795f4de4`, `6a78b4b4da82b44629adbe86`, `6a70acc37185c70b01016819`, `6a702c448e32026163567710`, `6a702721893a972acf1ce1c4`, `6a7027092e9e8c19e22e88c2`, `6a70256496461042c1f02bc8`, `6a6bda37864e5dfae1f18ec5`, `6a6bbe6d02725748cd91e67e`, `6a67e8ce75fef9726c6b62a3`, `6a67e8a97b19fc74fd08c1ca`, `6a67e5378608b4602cd50219`, `6a67e25525d8f829afe9c41f`, `6a67de47dabda33b4a773354`, `6a67788d37e24730b82f9d36`, `6a5fad2e6e2b010008b9d533`, `6a5a67e88351f47140f27b4b`

## 9. Domain and journey testing before reopening

Both existing domains currently stop at Netlify team protection. Complete user journeys on production cannot be tested until a later approved visibility change.

`www.caidenvale.com` still fails TLS hostname verification and must be repaired or confirmed unused before reopening.

## Consolidated remaining checklist

Production remains NO-GO.

1. Sign in to the Supabase dashboard and finish storage containment. Confirm anon list and anon GET of kit objects fail.
2. Re-run the read-only storage inventory and confirm `protected-curriculum` policies.
3. Approve or revise the catalog and privilege hardening SQL against the live schema. Do not execute it until the replacement application is ready, because the current production client still reads those catalog columns.
4. Hold the managed-role default-privilege migration.
5. Restore the four missing production functions, or prove the reconstructed admin UI no longer needs them.
6. Keep production PIN reveal, PIN reset, facilitator recovery, and push disabled or session-gated. Do not publish the current unverified production functions to a public project.
7. Create `portal_code_recoveries` only with an approved recovery-function deploy.
8. Finish a verified production release candidate that includes every necessary existing application function and the existing `/story/books` purchasing experience.
9. Keep membership billing and digital checkout disabled.
10. Sign in to Stripe, review webhook delivery failures, and execute the reconciliation plan without changing Stripe configuration.
11. Export historical deploy evidence and keep permalink containment in place.
12. Repair or retire `www.caidenvale.com` TLS.
13. After explicit approval, publish the complete verified deploy while the project is still private if Netlify allows authenticated testing, then test `caidenscourage.com` and `caidenvale.com` end to end.
14. Make the project public only after storage, SQL, functions, PIN/push, bookstore, webhooks, historical permalinks, and both-domain journeys are verified.

Do not deploy or modify Stripe without explicit approval.
