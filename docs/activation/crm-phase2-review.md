# CRM Phase 2 review package

This package is an isolated development review. It does not deploy, migrate production, send email, change Stripe, or enable marketing.

## Verified production baseline

| Item | Verified value |
| --- | --- |
| Published deploy | `6b280a4f361b867b3692fb5c` |
| Published at | 2026-12-20T17:03:51Z |
| Deploy title | Publish approved bookstore gallery images and hide Amazon links |
| Git `commit_ref` | none. Netlify recorded a manual production deploy. |
| Source commit | `abcf8fdedc2feb145b723085fce98a5046dd3f0d` |
| Prior production deploy | `6b27f37a4be5c803e1930d51`, titled Private production repair of `abcf8fded` physical bookstore recorder |
| Published overlay | Uncommitted bookstore gallery and Amazon-link visibility repair from the hotfix worktree. Production `/story/books` uses the BookPreview gallery and does not render Amazon links. |
| Isolated branch | `crm/phase-2-engagement` in `/Users/tdstills/Documents/GitHub/caidens-courage-site-crm-phase2` |

The current staging checkout and the hotfix checkout were left in place.

## Production schema inspection

Read-only PostgREST probes against `bnopaocdqkknjzmmkaen` with the public anon key:

Present and closed to the browser role:

- `adult_email_preferences`
- `engagement_campaigns`
- `engagement_send_decisions`
- `email_delivery_logs`
- `integration_logs`
- `bookstore_orders`
- `academy_bundle_claims`
- `academy_entitlements`
- `pilot_programs`
- `participants`
- `student_family_links`
- `commerce_products`

Absent from the schema cache:

- `contacts`
- `organizations`
- the rest of the canonical audience CRM tables
- `email_suppressions`
- `resend_events`

Production flags observed by name and value, without secrets:

- `AUDIENCE_CRM_READ_ENABLED=true`
- `AUDIENCE_CRM_WRITE_ENABLED=false`
- `KIT_ENABLED=false`
- `LEGACY_KIT_EVENT_ENDPOINT_ENABLED=false`
- `ENABLE_CHILD_INACTIVE_PUSH=false`
- `CRM_BOOTSTRAP_ENABLED=false`

`ENGAGEMENT_EMAILS_ENABLED` is not set. Engagement sends stay locked.

## What this isolated branch adds

- One Customer Engagement section in `/admin` with Overview, Contacts, Organizations, Automations, Templates, and Activity.
- Add Contact, duplicate detection, preview, and explicit enrollment that records a held enrollment.
- Five journeys with cancellation, quiet hours, a two-email weekly cap, unsubscribe and suppression checks, and idempotency.
- Authenticated welcome and Kit endpoints, rate limits, and rejection of client-supplied email content.
- Authenticated Resend delivery-event handling for bounce and complaint suppression.
- Honest analytics. Missing provider click data stays Unavailable.
- Proposed SQL in `docs/activation/crm-phase2-proposed-migration.sql`. It is not applied.

## Security review

Production currently publishes `send-welcome-email` and `sync-kit-event`. Empty public POSTs return validation errors, so both functions are reachable without an admin session. `LEGACY_KIT_EVENT_ENDPOINT_ENABLED=false` does not gate `sync-kit-event` in the published source.

The isolated implementation:

- requires an admin session or `INTERNAL_EMAIL_SECRET` before welcome or Kit work
- rejects custom subject, body, and HTML on the welcome endpoint
- requires documented marketing consent before Kit synchronization
- rejects child recipients
- rate-limits welcome, Kit, and provider webhook calls
- verifies a shared webhook signature before recording delivery events
- keeps `CRM` writes disabled unless `CRM_ISOLATED_PREVIEW=true`
- keeps marketing sends, Kit writes, push, digital checkout, and membership billing disabled

Production functions were not changed.

## Synthetic test results

Isolated adult accounts only. No real email was sent.

- Engine and handler tests covered the five journeys, child rejection, consent, unsubscribe, quiet hours, frequency cap, cancellation, and idempotency.
- Welcome endpoint tests confirmed unauthenticated requests are rejected and authorized welcome sends still log delivery.
- Admin UI tests confirmed the six Customer Engagement tabs and honest Unavailable metrics.
- Browser preview at `http://127.0.0.1:8890/admin?tab=engagement` signed in with the isolated admin account, loaded DEMO metrics, added `adult.new@example.test`, previewed the welcome email, and blocked enrollment during Pacific quiet hours.

## Controlled production rollout

Stop here. Do not deploy or send until this review is approved.

1. Review the isolated preview and synthetic tests.
2. Approve the proposed migration against a disposable database first.
3. Move welcome and program-code email calls from the browser to a server function that holds `INTERNAL_EMAIL_SECRET`.
4. Set `RESEND_WEBHOOK_SECRET` and subscribe the existing Resend account to the new authenticated webhook. Do not add another email provider.
5. Leave `ENGAGEMENT_EMAILS_ENABLED`, `KIT_WRITE_OPERATIONS_ENABLED`, `AUDIENCE_CRM_WRITE_ENABLED`, push, digital checkout, and membership billing off.
6. Deploy only this isolated branch after a separate approval. Do not merge staging or canonical history into production.
7. Re-run synthetic adult tests against the deployed preview before any live enrollment.
