# CRM Phase 3 review package

This package stays on the isolated `crm/phase-2-engagement` branch. It does not apply production migrations, deploy, enable flags, or send live email.

## Baseline

| Item | Value |
| --- | --- |
| Published deploy | `6b280a4f361b867b3692fb5c` |
| Source commit | `abcf8fdedc2feb145b723085fce98a5046dd3f0d` |
| Overlay reconciled on this branch | Bookstore gallery `BookPreview_CaidenVale` images, hidden Amazon links, existing Stripe Payment Links |
| Isolated preview | `http://127.0.0.1:8890/admin?tab=engagement` |

The approved Customer Engagement layout and Helvetica / Arial typography are preserved.

## What Phase 3 adds

- Simpler Add Contact flow, classification guidance, consent recording, and enrollment that continues during quiet hours.
- Visible statuses: Draft, Scheduled, Active, Paused, Completed, Suppressed, Delivered, Failed.
- Branded responsive templates for the five journeys, with editable subject and preheader, desktop and mobile admin previews, CTAs, and unsubscribe or transactional footers.
- Isolated scheduling queue, retry handling, cancellation, idempotency, frequency caps, suppression, quiet-hour delay, and pause/resume.
- Live marketing sends remain disabled. Isolated queue processing is simulated and does not call Resend.

## Security findings

Production `send-welcome-email` and `sync-kit-event` accept unauthenticated requests. See `docs/activation/security-hotfix-welcome-kit.md`.

Isolated CRM APIs require administrator authorization. Proposed CRM tables enable RLS and revoke `anon` and `authenticated` access. Existing production engagement and delivery tables already deny anon reads.

## Migration review

`docs/activation/crm-phase3-proposed-migration.sql` was compared with the live schema:

- Present and closed to anon: `email_delivery_logs`, `engagement_send_decisions`, `integration_logs`, `bookstore_orders`, `academy_bundle_claims`, `academy_entitlements`.
- Present: `adult_email_preferences`, `engagement_campaigns`.
- Absent: `contacts`, `organizations`, `contact_activity`, `automation_enrollments`, `email_suppressions`, `resend_events`, `email_queue`.

The proposal creates only missing objects and does not alter existing production data or permissions. It is not applied.

## Test results

Isolated adult accounts and simulated provider events only. No live email was sent.

- CRM Phase 2/3 engine, scheduler, admin UI, and welcome-endpoint tests passed.
- Full suite: 193 suites passed, 1 failed, 1030 tests passed, 1 failed.
- The remaining failure is `src/lib/__tests__/pinContainmentStubs.test.ts`, which reads `containment/dec19/functions/reveal-student-pin.js`. That containment folder is absent from this production-baseline worktree and from commit `abcf8fded`.
- Isolated preview confirmed contact creation and scheduled enrollment during Pacific quiet hours, branded desktop and mobile template previews, pause/resume, and the five journey templates.
- Isolated `send-welcome-email` and `sync-kit-event` now return `401` without authorization.

## Production rollout

Stop here until a separate approval.

1. Review this isolated preview, branded templates, and test results.
2. Review the separate welcome/Kit hotfix. Do not deploy it until browser callers are moved server-side.
3. Apply the CRM migration first to a disposable database, then to production only after approval.
4. Keep `ENGAGEMENT_EMAILS_ENABLED`, `CRM_MARKETING_SENDS_ACTIVATED`, Kit writes, push, digital checkout, and membership billing off.
5. Deploy only this release candidate after confirming the bookstore overlay, Payment Links, prices, discount codes, hidden Amazon links, physical-order recording, portals, and both public domains.
6. Do not modify Stripe, Netlify visibility, Academy billing, or push notifications.

## Rollback

1. Leave production on deploy `6b280a4f361b867b3692fb5c` plus the current bookstore overlay if this candidate is not approved.
2. If a later approved deploy must be reversed, restore that published deploy and reapply the gallery and Amazon-link overlay.
3. If the CRM migration has been applied, disable CRM writes and leave the new tables in place unless a reviewed down-migration is approved. Do not drop existing engagement, delivery, bookstore, or Academy tables.
4. Keep marketing sends off throughout rollback.
