# December 20 narrowly scoped repair deploy

This package prepares a Private production deploy for approval. It does not authorize deployment, making the Netlify project public, Stripe changes, domain changes, historical-deploy deletion, or catalog activation.

## Candidate

- Branch: `hotfix/adult-camp-family-claim`
- Base published commit: `d0880a354ec4d044c97910e8f735362daa21ddfc`
- Current published deploy: `6b27cd3e4e59a216a41ee603`
- Project remains Private

## Included repairs

1. Camp Family Portal authorization
   - Independent family sessions still use program code and family access code.
   - Camp family sessions now require the shared camp family code plus a previously claimed parent email.
   - Camp family APIs return only that parent's claimed children.
   - Camp family child creation is denied.
   - Game launch is limited to claimed children.
   - Camp family code alone cannot list the roster.
   - Typed email alone is not treated as identity proof.

2. Physical checkout fallback removal
   - Checkout now requires an active server catalog row.
   - Inactive or missing catalog rows can no longer open a Payment Link.
   - Approved paperback checkout remains available because `paperback` is active.
   - Membership billing and digital checkout stay disabled.

## Isolated verification already completed

- Targeted family, checkout, and recovery tests passed.
- Full unit suite: 190 suites, 1008 tests passed.
- Isolated camp family login loaded only the claimed child profile and launched that child's game.
- Isolated facilitator Training + Results showed 9 completed synthetic baseline assessments.
- Isolated recovery confirmation succeeded through the controlled mail sink.

## Production facts that affect this deploy

Catalog hardening is already applied. `/story/books` still loads on `caidenscourage.com` and `caidenvale.com`. Weekly adventures still load through `academy-adventures`.

Current production catalog activity:

- `paperback` is active
- `hardcover` is inactive
- `courage_adventure_bundle` is inactive
- `courage_adventure_paperback_bundle` is inactive
- `hardcover_bundle` is active at the historical $59.99 price and remains off the current storefront offer
- `digital_edition` is active, but digital checkout remains disabled

The published client still opens hardcover and bundle checkout through the inactive-product fallback. After this repair, those inactive offers will stop initiating purchases unless the catalog rows are separately approved for activation.

## Approval needed before deploy

1. Approve a Private deploy of this candidate.
2. Decide whether inactive hardcover and current bundle rows should be reactivated before or after that deploy.
3. Keep membership billing and digital checkout disabled.
4. Do not make the project public as part of this deploy.

## After an approved Private deploy

1. Re-test camp family login, claimed child profile, and game launch with the authorized synthetic camp account.
2. Confirm paperback checkout still opens the approved Payment Link.
3. Confirm inactive hardcover and bundle offers no longer open checkout.
4. Confirm Training + Results still shows the synthetic completed assessments.
5. Keep historical permalinks Private.
