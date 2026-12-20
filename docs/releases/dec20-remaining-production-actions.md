# December 20 remaining production actions

This file prepares the remaining production actions after catalog hardening and the isolated repair candidate. It does not authorize a deploy, TLS changes, Stripe changes, catalog activation, waitlist SQL, historical-deploy deletion, or making the Netlify project public.

Preserve:

- Netlify project `quiet-pothos-3ae8ce`
- published deploy `6b27cd3e4e59a216a41ee603`
- domains `caidenscourage.com` and `caidenvale.com`
- existing UI and `/story/books`
- existing database records
- existing approved Stripe Payment Links
- unique index `student_family_links_student_camp_unique`

Do not restore unrestricted anonymous or authenticated database permissions. Rollback must never reopen those permissions.

## Current published state

- Commit: `d0880a354ec4d044c97910e8f735362daa21ddfc`
- Project remains Private for production, previews, and permalinks
- Catalog hardening is applied
- `/story/books` loads on `caidenscourage.com` and `caidenvale.com`
- Weekly adventures load through `academy-adventures`
- Push, digital checkout, membership billing, and engagement sends remain disabled

## Catalog and privilege hardening

Verified after the approved apply:

- `anon` and `authenticated` have no table-level SELECT on `adventures`, `adventure_months`, or `commerce_products`
- catalog columns such as adventure title, month title, and commerce key remain readable
- kit URL, admin-preview, payment-link, and Stripe columns are denied
- `PUBLIC` has no SELECT on family links, recoveries, waitlist, kit URLs, or payment-link columns
- `PUBLIC` has no INSERT on `pilot_waitlist`
- `anon` and `authenticated` can INSERT into `pilot_waitlist` and cannot SELECT it
- `service_role` retains catalog, kit, payment, recovery, and waitlist access
- commerce helper EXECUTE is denied to browser roles and allowed to `service_role`
- student tables and `portal_code_recoveries` remain closed

## Camp Family Portal and checkout repairs

The isolated candidate restores camp family child profiles and game launching without treating the shared camp family code as guardian authority. Checkout now requires an active catalog row.

Paperback is the currently active approved physical product. Hardcover and the current adventure bundles are inactive in production. The published client still opens those inactive offers through the old fallback. The repair candidate will close that fallback.

Do not reactivate inactive catalog rows without separate approval.

## Facilitator Training + Results

Isolated facilitator login to Browser Camp opened Training + Results and displayed the synthetic completed baseline assessments. Production Stills_Testing_Environment currently has one `assessment_results_v2` baseline row. Re-verify the production facilitator view after an approved Private deploy.

## Recovery confirmation

Isolated facilitator and family recovery confirmation succeeded through the controlled mail sink. Production recovery mail for the synthetic camp goes to a Gmail inbox. Production confirmation still needs that controlled inbox. Do not print recovery codes.

## `www.caidenvale.com` TLS repair

Approval needed before execution.

Current diagnosis:

- `www.caidenvale.com` resolves to Netlify addresses `18.208.88.157` and `98.84.224.111`
- the hostname is not a Netlify domain alias on `quiet-pothos-3ae8ce`
- HTTPS presents a certificate that does not match `www.caidenvale.com`
- the current production certificate covers `caidenscourage.com`, `caidenvale.com`, and `www.caidenscourage.com`
- `caidenvale.com`, `caidenscourage.com`, and `www.caidenscourage.com` currently match that certificate

Prepared repair:

1. Add `www.caidenvale.com` as a domain alias on the existing Netlify project.
2. Wait for Netlify to issue a certificate that includes `www.caidenvale.com`.
3. Verify HTTPS hostname match and that `/story/books` loads on that host.
4. Do not create a new Netlify project, domain, or bookstore.

## Stripe webhook reconciliation

Reviewed without changing Stripe settings.

- The only configured destination is `https://caidenscourage.com/.netlify/functions/academy-stripe-webhook`
- No `bookstore-stripe-webhook` destination is configured
- Academy webhook deliveries in the current window showed 7 total and 0 failed
- While the project is Private, both webhook functions return 401 to unauthenticated callers
- `bookstore_orders` contains 5 paid rows, all with payment intents, last recorded on December 16
- No bookstore orders were recorded after containment
- The newest succeeded Stripe payment is December 16 and matches the recorded hardcover-bundle order amount
- Payments from November 18 through December 16 match the five recorded bookstore orders
- Older succeeded payments exist before the first recorded bookstore order and need a later manual review if those purchases must be reconstructed
- `academy_payments` currently has 0 rows

Do not change Stripe webhook URLs, products, prices, or payment links. Adding the missing bookstore webhook destination needs separate approval, and only after the project can receive webhooks.

## Waitlist

Insert-only behavior is intentional:

- client requires a present, well-formed email
- RLS allows INSERT for `anon` and `authenticated`
- SELECT is denied
- production currently has 9 waitlist rows

Abuse protection is incomplete:

- production `pilot_waitlist` has only a primary key
- there is no email-format or interest-type check constraint
- there is no server rate limit
- isolated testing accepted an invalid interest type

Prepared, unapplied SQL: `scripts/dec20WaitlistAbuseProtection.sql`

Do not remove waitlist submission. Apply the constraint SQL only after approval.

## Historical deployment containment

Plan: `docs/releases/dec20-historical-pin-push-containment.md`

Evidence export: `docs/releases/dec20-historical-deploy-evidence.json`

Keep the project Private. Delete none unless separately approved.

## Final production approval steps

Execute only after each matching approval.

1. Approve the Private repair deploy in `docs/releases/dec20-narrow-repair-deploy.md`.
2. Decide whether inactive hardcover and current bundle catalog rows should be reactivated.
3. Complete production recovery confirmation with the controlled Gmail inbox.
4. Repair `www.caidenvale.com` TLS.
5. After the project can receive webhooks, add or repair the bookstore webhook destination if approved, then reconcile any remaining unmatched physical payments.
6. Approve waitlist constraint SQL if stronger abuse protection is required before reopening.
7. Keep historical deployments contained. Delete none unless separately approved.
8. Make the project public only after both-domain journeys, storage, functions, PIN/push, bookstore, webhooks, TLS, and historical permalinks are verified.
9. Keep membership billing and digital checkout disabled.
