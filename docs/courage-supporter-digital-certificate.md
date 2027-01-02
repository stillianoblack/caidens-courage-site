# Courage Supporter — Digital Certificate

This note records the staging evaluation of a digital supporter product. It is not Stripe, tax, legal, or production approval. Live payments were not activated. The branch was not merged to main and was not deployed to production.

## Product

- Experience name: The Courage Fund
- Product: Courage Supporter — Digital Certificate
- Deliverable: personalized Certificate of Courage PDF
- Suggested amounts remain $100, $250, $500, and $1,000, with a custom amount where the existing amount rules allow it
- Primary call to action: Become a Courage Supporter
- Delivery is digital. No physical certificate is shipped.
- The payment is disclosed as support for The Focus Engine, LLC, a for-profit business, and is not a tax-deductible charitable contribution.

## Certificate template

Page size: landscape US Letter, 792 × 612 pt.

Approved creative used:

- Flame C logo from `public/images/caidenscourage/Heros/cc_icon_navy_gold.svg` (source viewBox 278 × 278), rendered to `netlify/functions/_lib/certificate-assets/flame-c-logo.png` at 600 × 600
- Path-based Courage wordmark from `public/images/caidenscourage/Heros/couragelogo_singleline_white.svg` (source 1045 × 155), rendered to `courage-wordmark-white.png` at 1800 × 267
- Approved Caiden illustration from `public/images/characters/HappyCaiden_1@caiden.webp` (source 1538 × 1564), rendered to `caiden-illustration.png` at 1377 × 1400 with transparency preserved until PDF flatten

No substitute logo or character artwork was generated. The navy wordmark that depends on Canela Text Trial was not used.

Personalized fields: recipient name, Certificate of Courage heading, thank-you message, issuance date, and unique reference `CC-YYYYMMDD-XXXXXXXX`.

## Remaining creative assets

The current files are sufficient for the staging digital certificate. Final artwork supply, if wanted:

- Flame C logo: transparent SVG or PNG at least 1200 × 1200, matching the approved navy-and-gold mark
- Courage wordmark: original vector or transparent PNG at least 2400 px wide. If a navy wordmark is required, supply the licensed production font or an outlined file. Do not use the trial font file.
- Caiden illustration: original transparent PNG or WebP, at least 1600 px on the long side, matching the approved Happy Caiden artwork
- Optional dedicated certificate background or seal, only if separately approved

## Delivery and records

After a verified test payment the handler:

1. Records the contribution with `customer_class = courage_supporter` and `supporter_product = courage_supporter_certificate`
2. Generates one certificate per Checkout Session
3. Stores the PDF in the private `courage-supporter-certificates` bucket
4. Stores a transactional email preview
5. Sends the email only when `COURAGE_FUND_RECEIPTS_ENABLED=true` and Resend is configured
6. Records delivery status `preview_ready`, `sent`, `failed`, or `revoked`
7. Reuses the existing certificate on duplicate events and does not send a second email after `sent`

Standalone certificate purchases do not create bookstore orders, shipping rows, or Academy claims. Combined purchases keep merchandise fulfillment on the merchandise amount. Bundle claims, when recorded, remain unclaimed and uninvited.

Secure download requires a verified `cs_test_` session. Query parameters alone are not proof of payment. A full refund revokes the certificate.

Supporters are not written to marketing audiences and are not subscribed to marketing email.

## Schema

Staging database `gpcsombdaxlvlizoupqw` received `supabase/migrations/20270102_courage_supporter_certificates.sql`. Production database `bnopaocdqkknjzmmkaen` was not migrated.

Additive columns on `courage_fund_contributions`: `customer_class`, `recipient_name`, `supporter_product`. Historical rows remain unclassified.

New table: `courage_supporter_certificates`, unique by Checkout Session and certificate reference, RLS enabled, service-role select/insert/update only.

Stripe line item name changed from `The Courage Fund` to `Courage Supporter — Digital Certificate`. Description states digital delivery and no physical shipping. Tax code remains `txcd_00000000`. Automatic tax remains off.

## Staging test results

Local runtime used Stripe test account `acct_1SceDjA2XmlyqaL0`, staging Supabase, checkout enabled, receipts disabled, and automatic tax off. All completed sessions were `livemode=false` and tax `0`.

- Standalone $100 certificate purchase: paid, no shipping, certificate `CC-20270102-A0139969`, PDF download verified
- Custom standalone $75.50: paid, certificate generated, then fully refunded. Contribution marked refunded and certificate revoked. Download after refund returned unavailable.
- Combined paperback bundle $59.99 + supporter $25 + shipping $10: merchandise order recorded at $59.99, fulfillment created, Academy claim left unclaimed with no invitation
- Invalid amount $0.25 rejected
- Missing recipient name rejected
- Duplicate completed-event replay returned `duplicate`
- Unverified confirmation did not display a paid certificate
- Customer email delivery stayed disabled. Three certificate previews were stored and none were emailed.

Historical staging contributions remain 10 rows totaling $2,251.00. After these tests the table has 13 contributions. Recorded refunds are $210.50, including the earlier staging refunds and the $75.50 certificate refund.

## Payment eligibility

Stripe’s restricted-business rules treat crowdfunding and fundraising as categories that need additional review. Stripe also says a donation must be tied to a specific charitable purpose, and it does not support processing where no bona fide good or service is sold.

Renaming a contribution, or adding a nominal certificate to a donation, does not by itself resolve that restriction. The current implementation sells a described digital product and delivers a personalized PDF, but eligibility still depends on Stripe’s review of the existing merchant account, business description, pricing, and whether the payment is a genuine sale rather than fundraising.

Open or custom amounts can still look like a donation to a processor. Fixed product prices are easier to defend as a digital-goods sale. The preserved suggested amounts and custom option therefore remain an eligibility question for the owner and Stripe.

The existing Stripe merchant account was used only in test mode. No live key was used.

## Tax, pricing, and refunds

- Candidate digital tax codes for accountant review include `txcd_10505001` (digital finished artwork, downloaded, permanent rights) and `txcd_10000000` (general electronically supplied services). Neither was activated.
- Production tax settings were not changed. Automatic tax stayed off. Test charges recorded tax `0`.
- Prices remain the existing supporter amounts. They are product prices for the certificate, not charitable gifts.
- Full refund of a standalone certificate purchase revokes download access.
- Standalone partial refunds still record the refunded amount and do not automatically revoke the certificate.
- Combined partial refunds remain manual review because charge-level Stripe data does not allocate the refund between merchandise and the certificate.
- A published refund policy for the digital certificate is still required before production.

## Production activation steps

Do not start these until the owner checklist is complete.

1. Keep `COURAGE_FUND_CHECKOUT_ENABLED` unset or false, and keep `COURAGE_FUND_RECEIPTS_ENABLED` false.
2. Obtain written Stripe confirmation that this merchant account may sell the digital certificate, including any restriction on custom amounts.
3. Obtain accountant approval of the digital-product tax code, registrations, and whether automatic tax should remain off.
4. Approve the refund policy and confirmation copy.
5. Supply any final certificate artwork listed above.
6. Apply `20270101_courage_fund_contributions.sql` and `20270102_courage_supporter_certificates.sql` to production only after separate approval.
7. Deploy the reviewed code to staging first. Confirm the hosted staging Stripe secret is a test key. Create the dedicated staging webhook secret. Hosted staging was not redeployed in this pass.
8. Set production environment variables without copying staging secrets. Use a live Stripe key only after eligibility approval.
9. Create a dedicated live webhook. Do not reuse bookstore or Academy webhook secrets.
10. Enable checkout only after approval. Current handlers still reject live keys, so live activation also requires a reviewed fail-closed code change.
11. Enable transactional certificate email only after a separate delivery approval. Do not enroll supporters in marketing email.

## Owner checklist

- Confirm Stripe eligibility for a digital certificate sold by The Focus Engine, LLC
- Decide whether custom amounts remain available
- Approve tax classification and refund handling
- Approve final certificate artwork if the staging renders are not final
- Approve staging deploy, production migration, and any later live-key change
- Keep customer email, Academy invitations, and marketing sends disabled until separately approved
