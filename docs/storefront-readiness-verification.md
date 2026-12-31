# Courage storefront readiness verification

Read-only plan. Do not change Stripe, webhooks, return URLs, entitlements, or environment values while collecting this evidence.

## Bookstore webhook delivery and order recording

Need from Stripe and production:

- Current webhook destinations and enabled events for the live Stripe account.
- Whether `https://caidenscourage.com/.netlify/functions/bookstore-stripe-webhook` is configured.
- Recent `checkout.session.completed` deliveries and HTTP status for Payment Link purchases.
- Matching `bookstore_orders` rows: `product_key`, amount, `stripe_checkout_session_id`, status.
- Confirmation that approved Payment Link IDs still match `APPROVED_PHYSICAL_PAYMENT_LINKS` in `netlify/functions/_lib/bookstoreDelivery.js`.

The December 20 restore note recorded only `academy-stripe-webhook` as a configured destination. That note is historical and must be rechecked.

## Production bundle claim restrictions

Need:

- Whether production `academyClaimOrigin()` still accepts only `https://caidens-courage-staging.netlify.app`.
- A redacted sample of a production bundle invitation email, showing the claim host and `/story/books/claim`.
- Whether a paid bundle currently creates a claim row and sends mail.

## Academy webhook live restrictions

Need:

- Confirmation that `academy-stripe-webhook` still returns `live_billing_disabled` for live Stripe keys.
- Whether live bundle Payment Link sessions include `metadata.purpose`.
- `academy_payments` and bundle entitlement counts after a known live purchase window.

## Post-payment return destinations

Need from Stripe Dashboard, not from this repo:

- After-completion URL for each approved Payment Link: paperback, hardcover, paperback bundle, hardcover bundle.
- Whether those URLs land on `caidenvale.com/story/books`, `caidenscourage.com/story/books`, or another host.
- Session Checkout success/cancel URLs remain `/story/books...` in code; confirm they are unused for live storefront checkout.

Do not change Payment Link return URLs as part of storefront launch without a separate approval. Changing them would affect existing Vale buyers.

## Cross-domain email links

Need:

- Netlify production `URL` / `DEPLOY_PRIME_URL` values, without printing secrets.
- A redacted digital recovery email and bundle claim email, showing the origin host.
- Whether a Courage store purchase can email a Vale URL, or the reverse, because `publicSiteOrigin()` is site-level.

## Purchase attribution

Need:

- GA4 DebugView or equivalent for `/store` and `/store/caiden-vale` page views.
- Confirmation that no `purchase` or `begin_checkout` event exists today.
- Whether Payment Link checkout can be attributed to Courage vs Vale. Current code does not record storefront source.

## Storefront checks that do not require Stripe writes

- `/story/books`, `/product`, `/comicbook`, `/comic-book`, `/story/books/download`, `/story/books/library`, and `/story/books/claim` still resolve.
- Courage nav, homepage, and footer still point at the previous destinations until a later approved cutover.
- Preview hosts show catalog prices and keep checkout closed.
- Production Courage host can open only the existing approved Payment Links.
