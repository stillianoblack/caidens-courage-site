# December 19 emergency production containment

Authorized scope: emergency containment only. The reconstructed application was not deployed. No incomplete application was republished. Billing remains disabled. Stripe settings were not changed.

## Completed

Caiden's Courage Netlify project `quiet-pothos-3ae8ce` (`7a456370-ab05-44ec-8ca4-3a810f32df3a`) is Private for production and all previews (`sso_login=true`, `sso_login_context=all`).

Unauthenticated requests now return HTTP 401 on:

- `https://caidenscourage.com`
- `https://www.caidenscourage.com`
- `https://caidenvale.com`
- `https://quiet-pothos-3ae8ce.netlify.app`
- Ready historical deploy permalinks, including the current production deploy and earlier production and deploy-preview permalinks

PIN reveal, PIN reset, student PIN verify, push, and static assets on those hosts also return 401 to unauthenticated clients.

Unchanged:

- `https://tdstills.com`
- `https://tarusstills.com`
- `https://caidens-courage-staging.netlify.app`
- Other Netlify projects on the same account

Production deploy remains `6b0e1123e4f9b0d129c37cc5`. The site is private; the deploy was not replaced.

## Webhook and integration impact

Netlify documents that a private project cannot receive third-party webhooks. Unauthenticated POSTs to the production Stripe webhook functions now return 401.

Affected inbound production endpoints:

- `/.netlify/functions/bookstore-stripe-webhook`
- `/.netlify/functions/academy-stripe-webhook`

Outbound integrations that call third-party APIs from Netlify Functions, such as Resend, Kit, and OpenAI, are not blocked by visitor login. They remain unused for public traffic while the site is private.

Scheduled function `notify-child-inactive-scheduled` is invoked by Netlify, not by site visitors. It was already disabled by `ENABLE_CHILD_INACTIVE_PUSH=false`.

Checkout and membership billing remain disabled. Stripe settings were not changed. While the project is private, Stripe cannot deliver webhooks to the production site.

## Storage — blocked pending dashboard sign-in

Supabase dashboard authentication is required. Storage changes were not executed.

Current verified storage state:

- `adventure-assets` remains public
- Week 1 and Week 2 facilitator kit objects still return public HTTP 200
- A non-kit adventure image still returns public HTTP 200
- `digital-books` remains private
- `protected-curriculum` does not exist

Manual steps are in the containment report. Use `supabase/migrations/20261219_emergency_storage_containment.sql`. Do not delete objects or rewrite database paths.

## Held migrations

Application-role SQL is ready for review and was not executed:

- `supabase/migrations/20261219_production_catalog_and_privilege_hardening.sql`

Managed-role SQL is held for separate approval:

- `supabase/migrations/20261219_production_managed_role_default_privileges.sql`
