# Narrow security hotfix recommendation: welcome and Kit endpoints

This hotfix is separate from the CRM Phase 3 release candidate. Do not deploy it from this review package.

## Verification method

Production was probed on 2026-12-21 without sending email or writing to Kit:

- `POST https://caidenscourage.com/.netlify/functions/send-welcome-email` with `{}` returned `400 Missing email payload.`
- The same empty POST followed from `https://www.caidenscourage.com` redirected to the apex domain and returned the same `400`.
- `POST` with `recipientEmail` and no credential returned `400 missing_primary_credential`.
- `GET` returned `405 Method not allowed.`
- `POST https://caidenscourage.com/.netlify/functions/sync-kit-event` with `{}` returned `400 Missing eventName.`
- `GET` returned `405`.

No request included a complete welcome credential or a Kit subscriber write. The responses prove both published functions accept unauthenticated requests and perform payload validation before any authorization check.

Published source at `abcf8fded` matches that behavior: neither handler checks an admin session or `INTERNAL_EMAIL_SECRET`. The published welcome handler also accepts client-supplied `subject`, `body`, and `html` when `emailType` is not `welcome`.

## Isolated branch status

The isolated `crm/phase-2-engagement` branch already requires an admin session or `INTERNAL_EMAIL_SECRET` before welcome or Kit work, rejects custom welcome content, and rejects child Kit recipients. That protection is not in production.

## Why the hotfix cannot be only an auth check

The public site currently calls both endpoints from the browser:

- `src/lib/welcomeEmailService.ts`
- `src/lib/programCodeChangeEmailService.ts`
- `src/lib/kitIntegration.ts`

Those callers do not send `INTERNAL_EMAIL_SECRET`, and the secret must not be placed in browser code. A production hotfix that only adds authorization would stop unauthorized public calls and would also stop the current legitimate browser-triggered welcome and Kit flows.

## Recommended hotfix scope

1. Require `INTERNAL_EMAIL_SECRET` or an admin session on `send-welcome-email` and `sync-kit-event`.
2. Reject client-supplied welcome subject, body, and HTML.
3. Move the current browser welcome and Kit calls onto already authenticated server functions that hold the internal secret.
4. Keep `KIT_ENABLED=false` and do not send a live test email as part of the hotfix.
5. Deploy the hotfix only after a separate review. Do not combine it with CRM tables, marketing sends, Stripe, or bookstore changes.

## Rollback

Restore the currently published function bodies from deploy `6b280a4f361b867b3692fb5c` / source `abcf8fded` plus the unpublished bookstore overlay. Do not roll back bookstore gallery images, Payment Links, or portal protections as part of this hotfix.
