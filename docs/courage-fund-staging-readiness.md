# Courage Fund staging readiness

Live contribution payments remain disabled. This note records verified staging work only. It is not legal, accounting, or Stripe approval.

## Completed staging configuration

- Staging database `gpcsombdaxlvlizoupqw` received `supabase/migrations/20270101_courage_fund_contributions.sql`. Production database `bnopaocdqkknjzmmkaen` was not migrated.
- `courage_fund_contributions` and `courage_fund_webhook_events` exist with RLS enabled, no client policies, and service-role select/insert/update only.
- Local test runtime used a Stripe test key, staging Supabase, `COURAGE_FUND_CHECKOUT_ENABLED=true`, `STRIPE_AUTOMATIC_TAX_ENABLED=false`, and `COURAGE_FUND_RECEIPTS_ENABLED=false`.
- Staging Netlify site `caidens-courage-staging` uses the staging Supabase URL. Shipping rate IDs on that site match the Stripe test USPS Ground rate. Automatic tax is false. Courage Fund checkout and receipts are now set to false. The dedicated webhook secret is not yet stored on the hosted staging site.
- Staging paperback and hardcover were activated only for checkout tests, then restored to inactive. The paperback staging row now has a test price mapping. Production catalog records were not changed.
- Stripe CLI forwarding delivered test events to the local Courage Fund webhook. The existing hosted test webhook still points at the staging Academy handler and was not reused.

## Verified test payments

All completed sessions were `livemode=false`, currency `usd`, and tax `0`.

Standalone contributions, no shipping and no merchandise line:

- $100, $250, $500, $1,000, custom $75, custom $75.50

Combined checkouts, merchandise and contribution as separate line items, shipping $10:

- Paperback $30 + contribution $25
- Hardcover $49.99 + contribution $50
- Paperback bundle $59.99 + contribution $100
- Hardcover bundle $75.99 + custom contribution $75.50

Invalid amounts were rejected. A cancelled checkout stayed unpaid and created no contribution row. A declined test card left the session unpaid, returned `card_declined`, and created no contribution row.

## Webhook and database verification

- 10 `checkout.session.completed` events were recorded.
- Standalone payments created contribution rows only. No bookstore order, fulfillment, or Academy claim was created for those sessions.
- Combined payments created a contribution row and a separate bookstore order at the merchandise amount. Each combined order has one fulfillment row. Bundle purchases created unclaimed Academy offers with no invitation timestamp.
- Duplicate and replayed completed events returned `duplicate` and did not change the original paid contribution.
- Invalid signatures returned 400. An unauthorized event type returned `ignored`.
- Unverified confirmation requests did not display a paid contribution.

## Refunds

- Standalone partial refund of $10 on the $75.50 contribution left status `paid` and recorded `refunded_amount_cents=1000`.
- Standalone full refund of $75 marked the contribution refunded.
- Combined full refund marked the hardcover contribution refunded for the contribution amount and the order refunded for the merchandise amount.
- Combined partial refund of $10 was recorded as `partial_refund_manual_review`. The contribution and order stayed `paid`. Charge-level Stripe data does not allocate that partial refund between merchandise and contribution.

Manual reconciliation for a combined partial refund:

1. Confirm the Stripe charge, refund amount, and Checkout Session.
2. Compare merchandise, contribution, shipping, and tax on the session.
3. Decide the allocation with the owner or accountant.
4. Update contribution and order refund fields only after that decision.
5. Do not mark the payment fully refunded unless the charge is fully refunded.

## Receipts and Academy

The receipt template includes The Focus Engine, LLC, contribution amount, merchandise, shipping, tax, verified payment reference, and the approved disclosure. Receipt sending stayed disabled. No customer, Academy invitation, or marketing email was sent. Bundle claims remained unclaimed.

## Reporting

Read-only queries are in `docs/courage-fund-reporting.sql`. After the staging tests:

- 10 contributions totaling $2,251.00
- Recorded refunds $135.00
- Net recorded contributions $2,116.00
- 6 standalone and 4 combined
- The $10 combined partial refund is excluded from recorded refund totals until manual allocation

These queries do not enroll contributors in marketing audiences or create customer records.

## Unresolved decisions

Stripe’s published rules say a donation must be tied to a specific charitable purpose, and fundraising is a restricted category. The approved disclosure says these contributions are not tax-deductible charitable gifts. Stripe, tax, and accounting eligibility for voluntary support of The Focus Engine, LLC remain unresolved. Automatic tax stays off until the owner or accountant approves tax treatment.

The hosted staging Stripe secret is redacted by the Netlify API, so its test-mode status must be confirmed by the project owner before a hosted staging deploy. The current staging site is still on `staging/bookstore-academy-integration` and does not yet serve these Courage Fund functions.

## Production activation sequence

Do not start this sequence until the owner checklist is complete.

1. Keep `COURAGE_FUND_CHECKOUT_ENABLED` unset or false, and keep `COURAGE_FUND_RECEIPTS_ENABLED` false.
2. Apply `supabase/migrations/20270101_courage_fund_contributions.sql` to production only after separate approval.
3. Set production environment variables without copying staging secrets: live `STRIPE_SECRET_KEY` only after eligibility approval, existing production shipping rate IDs, `STRIPE_AUTOMATIC_TAX_ENABLED` according to the approved tax decision, and a dedicated `COURAGE_FUND_STRIPE_WEBHOOK_SECRET`.
4. Create a dedicated live webhook for `/.netlify/functions/courage-fund-stripe-webhook` with `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `charge.refunded`. Do not reuse the bookstore or Academy webhook secret.
5. Deploy the reviewed code. Confirm ordinary book Payment Links still work while the Courage Fund flag is false.
6. Enable contribution checkout only by setting `COURAGE_FUND_CHECKOUT_ENABLED=true` after approval. The current handlers still reject live keys, so live activation also requires a reviewed code change that keeps the flag fail-closed.
7. Leave receipt sending and Academy invitation sending off until separately approved.
8. Monitor webhook outcomes, contribution records, refund review items, and checkout errors.

## Emergency disable and rollback

1. Set `COURAGE_FUND_CHECKOUT_ENABLED=false`. Ordinary merchandise Payment Links continue independently.
2. Leave `COURAGE_FUND_RECEIPTS_ENABLED=false`.
3. Disable the dedicated Courage Fund webhook if contribution recording must stop.
4. Do not disable bookstore or Academy webhooks.
5. Reconcile any in-flight Checkout Sessions from Stripe before changing contribution records.

## Owner checklist

- Confirm Stripe eligibility for voluntary contributions to The Focus Engine, LLC.
- Approve tax treatment and whether automatic tax should remain off.
- Confirm the hosted staging Stripe secret is a test key, then deploy this branch to staging and create the dedicated staging webhook secret.
- Review the combined partial-refund manual procedure.
- Approve production migration, live webhook, and the later live-key code change.
- Keep receipts, Academy invitations, and marketing sends disabled until separately approved.
