# Growth and Sales Engagement implementation and activation report

This package stays on `crm/phase-2-engagement`. Production is unchanged. Do not apply migrations, deploy, enable live discovery, enable live outreach, or send The Courage Chronicle until a separate approval.

## What this pass added

Customer Engagement now includes a Growth Intelligence section. Discovery covers all 50 U.S. states and Washington, D.C. Georgia, South Carolina, and California stay first in review order. International expansion is configured and remains disabled.

Isolated preview uses synthetic public-directory records at `@example.test`. Live lookup against NCES, IMLS, state education directories, organization websites, and social-listening integrations stays off. The preview does not scrape private contacts, infer health conditions, harvest personal social emails, or subscribe discovered organizations to the newsletter.

Each prospect record includes organization name, location, website, public professional contact, role, source URL, partnership opportunity, relevance, recommended outreach message, discovery date, and pipeline status.

## Preserved work

Phase 4 Customer Engagement, approved Helvetica/Arial typography, Email Media Library, branded templates, campaigns, Season of Courage draft, community editorial newsletter, bookstore imagery, Stripe Payment Links, discount codes, Academy functionality, and security remediation are unchanged in purpose. No new primary admin navigation item was added. Function inventory remains 69.

## 1. Weekly newsletter cadence

The Courage Chronicle is configured for Wednesday at 10:00 a.m. in the recipient’s applicable time zone.

Season of Courage remains the first custom edition for Wednesday, December 23, 2026:

- Status: Draft
- Reviewed: no
- Planned send: `2026-12-23T18:00:00.000Z` (10:00 a.m. America/Los_Angeles)
- Discount code unchanged: `seasonofcourage10`

Custom scheduled editions override the automatic weekly letter. Marketing audiences include opted-in adult families, customers, educators, and organizations. Student school email addresses and student roles are excluded. Educational Academy messages stay on verified adult recipients.

Live newsletter sending remains off.

## 2. Lifecycle automation

Welcome, book-to-Academy conversion, Academy onboarding, inactivity, assignment reminders, verified learning support, weekly progress reports, milestones, and eligible access-expiration reminders remain in the existing journey and Academy automation set.

The scheduler still runs server-side without an administrator signed in. Isolated preview simulates delivery. Frequency limits are coordinated across lifecycle journeys and campaigns at two nonessential messages per adult per week. Academy and Courage Chronicle automations remain Disabled until separately approved.

## 3. Growth Intelligence

The Growth Intelligence tab lists nationwide synthetic prospects, permitted source URLs, geographic and category filters, pipeline stage, recommended action, and outreach drafts.

Rejected inputs include incomplete public records, consumer mailboxes, student emails, social-media harvest, inferred health conditions, and non-U.S. records while international expansion is disabled.

## 4. Institutional sales pipeline

Supported stages:

- Discovered
- Qualified
- Outreach pending
- Contacted
- Responded
- Meeting scheduled
- Quote requested
- Converted
- Follow-up required
- Closed

Administrators can prepare drafts, approve drafts, schedule follow-ups, record responses, and cancel outreach. Approval does not send. Suppression and unsubscribe close the prospect and keep the contact off newsletter enrollment. Outreach is limited to three attempts per prospect in 30 days.

Calls to action remain:

- Explore Caiden’s Courage
- Discover Focus Flame Academy
- Request educational pricing
- Request a sample
- Schedule an introductory meeting
- Explore a school partnership

## 5. Revenue automation

These journeys are present as drafts only:

- Book-to-workbook recommendation
- Academy introduction
- Referral invitation
- School reorder reminder
- Quote follow-up
- Author visit opportunity
- New product announcement

The Courage Starter Kit is proposed. It uses approved educational resources and requires explicit adult opt-in. It does not auto-subscribe discovered contacts.

## 6. Analytics

The weekly administrator report uses recorded preview sources only. Revenue attribution is Unavailable because verified order amounts are not present. The report does not invent revenue, conversion dollars, or live discovery counts.

Isolated preview metrics observed after this pass:

| Metric | Value | Source |
| --- | --- | --- |
| Campaign delivery | 1 | synthetic preview delivery logs |
| Clicks | 1 | synthetic preview provider events |
| Subscriber growth | 5 | synthetic opted-in contacts |
| Verified purchases | 3 | synthetic bookstore orders |
| Revenue attribution | Unavailable | bookstore order amounts |
| Academy activation | 2 | synthetic Academy claims |
| Repeat purchases | 0 | synthetic bookstore orders |
| Institutional conversion | 0 | growth pipeline |
| New synthetic opportunities | 68 | nationwide preview seed |

## 7. Production safeguards

`ENGAGEMENT_EMAILS_ENABLED` and `CRM_MARKETING_SENDS_ACTIVATED` remain false. Live discovery and live outreach remain false. Unauthenticated scheduler calls still return 401. Isolated preview continues to use synthetic adults and authorized test-inbox gates.

Season of Courage is prepared for controlled review this week. It is not scheduled and not sent.

## Preview verification

Isolated preview: `http://127.0.0.1:8890/admin?tab=engagement`

Verified in the isolated admin session:

- Growth Intelligence appears inside Customer Engagement
- All 50 states and Washington, D.C. appear in the synthetic pipeline
- Georgia filter shows only Georgia prospects
- Prepare draft moved a Georgia prospect to Outreach pending
- Approve draft left live sending off
- Contacts still list opted-in and synthetic adult subscribers only
- Season of Courage remains the Campaigns draft with `seasonofcourage10`
- Templates still open the Email Media Library
- `/story/books` still renders the approved bookstore gallery

## Regression

Full suite after this phase: 199 suites passed, 1061 tests passed. Typecheck passed.

## Migration checksums

Do not apply these files in this pass.

| File | SHA-256 |
| --- | --- |
| `docs/activation/crm-phase2-proposed-migration.sql` | `cef7c9919e843f67e02b2e091ad5bf5eafa536b1cc679ef671bd130593850372` |
| `docs/activation/crm-phase3-proposed-migration.sql` | `270b10969aad837e1cc3653d9c7f6758760c88a9a1c3054e66e063d55493a503` |
| `docs/activation/crm-phase4-proposed-migration.sql` | `db07b392ee8d952d5a7bd1b782aaf9ad13ce14e856225bb8bcf9dce015ecba9c` |
| `docs/activation/crm-email-media.sql` | `dd293c7bd871f81a66d8415e049ca6cd350e6281f63413e3a178a363bce23ee3` |
| `docs/activation/crm-growth-proposed-migration.sql` | `49dbcfea5aff543f950733ee8cb243fe7b31b7cee19eea21242819c82d15a5e8` |

The growth migration adds prospect, outreach, and weekly-report tables. RLS is enabled and anon/authenticated grants are revoked. Prospect uniqueness is organization name, state, and website. `newsletter_subscriber` defaults to false.

## Activation still required

1. Review the isolated Growth Intelligence pipeline and Season of Courage draft.
2. Approve production migrations, including growth tables, only after schema review.
3. Confirm provider delivery with an authorized test inbox.
4. Keep live discovery, live outreach, and marketing sends off until production migration, deployment, provider delivery, authorization checks, and release approval have passed.
5. Review CAN-SPAM requirements before any U.S. institutional send, and keep international outreach disabled until CASL, GDPR, and local consent rules are reviewed.
