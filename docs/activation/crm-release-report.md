# Customer Engagement release report

This package stays on `crm/phase-2-engagement`. Production is unchanged. Do not apply migrations, change DNS or Stripe, publish a production deploy, or send customer email until a separate approval.

Isolated preview: `http://127.0.0.1:8890/admin?tab=engagement`

Public isolated lead page: `http://127.0.0.1:8890/courage-resources`

## Completed functionality

Customer Engagement keeps the approved Helvetica/Arial enterprise layout and the existing admin navigation. Verified sections:

- Overview, including honest unavailable revenue and workbook-sales values
- Contacts and Organizations
- Automations, including referral invitations and school partnership follow-ups
- Templates and Email Media Library
- Campaigns, Season of Courage, campaign reporting, and adult lead captures
- Growth Intelligence for all 50 states and Washington, D.C.
- Activity, including simulated deliveries with live sends off

The Courage Chronicle remains a community-first Wednesday 10:00 a.m. recipient-timezone newsletter with Automatic, Assisted, and Manual modes, approved image selection, advance scheduling, verified local recommendations, custom overrides, and campaign reporting.

Season of Courage is prepared as the first custom edition:

- Status: Draft
- Reviewed: no
- Planned send: `2026-12-23T18:00:00.000Z` (Wednesday, December 23, 2026, 10:00 a.m. America/Los_Angeles)
- Discount code: `seasonofcourage10`

Isolated public lead generation is available at `/courage-resources` for the Courage Starter Kit, classroom preview, school partnership kit, chapter preview, newsletter signup, educator inquiry, meeting request, and referral. Adult confirmation is required. Student emails are rejected. Newsletter enrollment requires a separate opt-in. Production lead capture returns 503 until tables and consent review are approved.

## Remaining blockers

- Production CRM, campaign, growth, media, and lead-capture tables are not applied.
- `ENGAGEMENT_EMAILS_ENABLED` and `CRM_MARKETING_SENDS_ACTIVATED` remain false.
- Academy and Courage Chronicle automations remain Disabled until separately approved.
- Welcome and Kit production endpoints still need the isolated authorization hotfix deployed.
- Kit sending-domain DNS records for `caidenscourage.com` are missing, and Kit’s expected DMARC value does not match the live quarantine policy.
- Resend `notify.caidenscourage.com` is verified but still on legacy infrastructure. Reply-to is unset on inspected sends.
- Live Growth Intelligence lookup stays off. Isolated preview uses synthetic `@example.test` records only.
- Revenue remains Unavailable because verified order amounts are not present in the isolated store.
- Season of Courage is unreviewed and unsent.
- No authorized provider test-inbox send was performed in this pass.

## Resend verification

Read-only review of the authenticated Resend account:

- Sending domain `notify.caidenscourage.com` is verified in `us-east-1`.
- Inspected transactional sends used `hello@notify.caidenscourage.com`. Reply-to was null.
- DKIM for `resend._domainkey.notify.caidenscourage.com` is present.
- SPF on `send.notify.caidenscourage.com` is `v=spf1 include:amazonses.com ~all`.
- Apex SPF remains Google.
- Apex DMARC is `v=DMARC1; p=quarantine; rua=mailto:stills@caidenscourage.com`.
- No `_dmarc.notify.caidenscourage.com` record was found.
- No Resend templates, Audience contacts, automations, or webhooks.
- Last 15 days: 5 emails, 100% delivered, 0% bounce, 0% complaint.
- One bounce suppression exists.
- Two sending-access API keys exist. Secret values were not copied.
- Free plan. Daily transactional limit 100. Monthly transactional limit 3,000. Contacts 0 / 1,000. Domains 1 / 3. Rate limit 10 req/s. Pay-as-you-go disabled.
- Unsubscribe page is configured.
- Domain still shows the legacy-infrastructure banner. No DNS or Forge change was made.

## Kit verification

Read-only review of the authenticated Kit account:

- Creator Annual plan, 68 / 1,000 confirmed subscribers.
- Default from address: `TD from Caiden's Courage <stills@caidenscourage.com>`.
- A second confirmed free-mailbox from address exists and is not the default.
- Tags include Book Interest, Camp, Completed Week 1–4, Current Subscribers-Pre Release, Facilitator, Hasn't Subscribe Yet, Month 1 Graduate, Parent, Pilot User, pilot recap/restart tags, and School.
- No custom segments were listed.
- One active sequence, Parent Welcome: 3 emails, 0 current subscribers.
- One active rule: Parent tag subscribes to Parent Welcome.
- Visual automations: 0.
- Broadcasts: 3 historical sends. Latest recorded opens and clicks remain on those reports. Subscriber page showed 0 Kit emails sent in the last 90 days.
- Webhooks: none.
- Unsubscribe survey is off.
- Default sequence send time is 18:00 America/New_York.
- A V4 API key named for the CRM exists. Secret values were not copied.
- Kit reports that `caidenscourage.com` DNS records do not match. Live lookups found no `ckespa`, `cka._domainkey`, or `cka2._domainkey` CNAMEs. Kit’s suggested DMARC is `p=none`; live DMARC is `p=quarantine`.
- `caidenvale.com` is also listed as a verified sending domain.
- No Kit setting, DNS record, subscriber, or automation was changed.

## Stripe and bookstore verification

Read-only review. Stripe was not modified.

- Coupon `seasonofcourage10` is Active, 10% off one invoice, 0 redemptions.
- Applicable products: Holiday Signature Hardcover Bundle $75.99, Holiday Adventure Paperback Bundle $59.99, and Courage Adventure Bundle — Paperback Edition.
- Promotion code `seasonofcourage10` exists and has 0 redemptions.
- Paperback bundle Payment Link `https://buy.stripe.com/bJeaEWfmDg8wgMT1p63Ru0b` opened in live mode at $59.99 plus $10 shipping, with a promotion-code field.
- Hardcover bundle Payment Link `https://buy.stripe.com/8x23cufmD3lKbsz3xe3Ru08` opened in live mode at $75.99 plus $10 shipping, with a promotion-code field.
- Isolated `/story/books` still shows the six approved gallery images.
- Digital sales remain closed. Isolated preview checkout stays closed.
- Hidden Amazon links and approved Payment Links were not changed.

## Email delivery test results

Isolated preview only. Synthetic adult addresses. No provider send.

- Unauthenticated `send-welcome-email` returned 401.
- Unauthenticated `sync-kit-event` returned 401.
- Scheduled `crm-engagement-scheduler` ran without an admin session.
- Seven eligible jobs were recorded as Delivered in simulation with `send: false`.
- Consent, unsubscribe, and Academy idempotency suppressions were recorded.
- Student school email lead capture returned 400.
- Isolated starter-kit capture recorded the request and did not subscribe the contact.
- Production-mode lead capture remains unavailable.

## Newsletter readiness

The Courage Chronicle is ready for editorial review. Season of Courage remains Draft. Automatic publishing is off. Live sends remain off. The edition points to `/story/books` and documents `seasonofcourage10` without applying it automatically.

## Automation scheduling readiness

`crm-engagement-scheduler` is configured for every 15 minutes and can run without an administrator signed in or a local computer after production deploy. Isolated preview simulates delivery. Live mode fail-closes until `contacts` and `email_queue` exist, then can persist queue rows by event key. Sends stay disabled until both marketing flags are approved.

Covered journeys and automations:

- Prospect welcome
- Book purchaser follow-up
- Academy onboarding
- Inactivity reminders
- Incomplete assignment notifications
- Verified learning support recommendations
- Weekly parent progress reports
- Facilitator digests
- Academy access reminders
- School partnership follow-ups
- Referral invitations
- One-off promotional campaigns

Academy and newsletter automations stay Disabled in isolated preview until separately approved.

## Nationwide discovery and CRM readiness

Growth Intelligence covers all 50 states and Washington, D.C., prioritizes Georgia, South Carolina, and California, and keeps international expansion disabled. Isolated records use official directory-style sources and `@example.test` contacts. Prospects stay separate from opted-in newsletter contacts. Outreach drafts remain unsent. Private harvest, student emails, consumer mailboxes, social harvest, and health inference remain rejected.

## Business analytics

Overview and the weekly administrator growth report use recorded sources only. Isolated preview currently shows verified synthetic counts for contacts, purchases, Academy activations, deliveries, clicks, subscribers, institutional leads, quote requests, and partnership conversions. Workbook sales and revenue stay Unavailable without verified order amounts.

## Security and testing

- Welcome and Kit endpoints on this branch require admin or internal authorization.
- Browser welcome and Kit calls continue through `portal-engagement-dispatch`.
- PIN containment stubs fail closed with 403 and no PIN field.
- CRM admin reads and writes require authorization.
- Unsubscribe, bounce, retry, cancellation, quiet hours, frequency cap, and duplicate prevention remain covered by the regression suite.
- Full regression: 200 suites passed, 1065 tests passed.
- Typecheck passed.
- Testing used synthetic adult accounts and simulated events only.

## Migration files and checksums

Do not apply these files in this pass.

| File | SHA-256 |
| --- | --- |
| `docs/activation/crm-phase2-proposed-migration.sql` | `cef7c9919e843f67e02b2e091ad5bf5eafa536b1cc679ef671bd130593850372` |
| `docs/activation/crm-phase3-proposed-migration.sql` | `270b10969aad837e1cc3653d9c7f6758760c88a9a1c3054e66e063d55493a503` |
| `docs/activation/crm-phase4-proposed-migration.sql` | `db07b392ee8d952d5a7bd1b782aaf9ad13ce14e856225bb8bcf9dce015ecba9c` |
| `docs/activation/crm-email-media.sql` | `dd293c7bd871f81a66d8415e049ca6cd350e6281f63413e3a178a363bce23ee3` |
| `docs/activation/crm-growth-proposed-migration.sql` | `8271f40a2e6f7abd057ea9a42e6e21aba3be3a4f82b58c308f090fa933301fb7` |

The growth migration adds prospect, outreach, weekly-report, and lead-capture tables. RLS is enabled and anon/authenticated grants are revoked. Lead-capture uniqueness is email plus journey. Prospect `newsletter_subscriber` defaults to false.

## Production deployment and rollback

Deployment, after separate approval:

1. Review this report, Season of Courage, and the proposed migrations.
2. Apply the approved additive migrations only.
3. Deploy the isolated branch without enabling marketing flags.
4. Confirm welcome and Kit authorization on the deployed functions.
5. Confirm the scheduler fail-closes or processes only after tables exist.
6. Send only to an authorized test inbox after a separate delivery approval.
7. Enable Academy, newsletter, or marketing automations only after that review.

Rollback:

1. Keep `ENGAGEMENT_EMAILS_ENABLED`, `CRM_MARKETING_SENDS_ACTIVATED`, and `CRM_TRANSACTIONAL_SENDS_ACTIVATED` false.
2. Set `CRM_ENGAGEMENT_EMERGENCY_STOP=true` if a deployed scheduler must stop immediately.
3. Restore the previous production deploy if a release deploy must be reversed.
4. Leave additive tables in place unless a separate schema rollback is approved. Do not drop bookstore, Academy, portal, or delivery tables.
5. Do not change Stripe Payment Links, prices, discounts, DNS, membership billing, or push notifications as part of rollback.

## Exact remaining activation steps

1. Review Season of Courage and mark it reviewed only after editorial approval.
2. Repair Kit sending-domain DNS in a separate DNS change window. Do not weaken the live DMARC quarantine policy without a dedicated review.
3. Decide whether Resend should move `notify.caidenscourage.com` to Forge and whether a reply-to address should be set.
4. Deploy the welcome and Kit authorization hotfix independently of CRM table activation.
5. Apply the approved CRM, media, campaign, growth, and lead-capture migrations.
6. Deploy this branch with marketing sends still off.
7. Verify scheduler, unsubscribe, bounce, and authorization on the deployed functions.
8. Send one authorized test-inbox message for each approved journey.
9. Enable production customer sends only after final release review.
10. Keep institutional prospecting separate from opted-in consumer newsletters, and do not start unapproved mass outreach.
