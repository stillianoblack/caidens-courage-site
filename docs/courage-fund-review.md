# The Courage Fund — review package

This package is for creative, technical, and financial approval. Live contribution processing is not activated.

## Payment architecture audit

Existing bookstore checkout uses fixed Stripe Payment Links:

- Paperback `plink_1TBplMA2XmlyqaL0G8HouDZg` — $30
- Hardcover `plink_1UXW0UA2XmlyqaL0yhJDiYTJ` — $49.99
- Paperback Adventure Bundle `plink_1UafAHA2XmlyqaL0EozR5FtQ` — $59.99
- Signature Reserve Hardcover Bundle `plink_1UXVupA2XmlyqaL0ysa1k3kC` — $75.99

A Payment Link cannot accept a dynamically selected optional contribution. Combined product-plus-contribution payments therefore cannot reuse those links.

Existing bookstore and Academy webhooks also cannot record a combined session safely:

- Physical fulfillment requires an approved `payment_link`, one line item, and a subtotal equal to the product price.
- Bundle Academy claims require `metadata.purpose = academy_bundle`, one verified product line, and a product-only subtotal.
- Sessions without an approved Payment Link are ignored as unrelated.

Architecture used in this phase:

- Contribution **None** keeps the existing Payment Link purchase path.
- Standalone contributions and combined product-plus-contribution payments use isolated Stripe Checkout Sessions.
- Checkout, verification, and webhook handlers accept `sk_test_` only. Live keys fail closed.
- Product prices are read from `commerce_products` and checked against the approved catalog.
- Contribution amounts are validated server-side in integer cents.
- Product and contribution line items are distinct. Contribution uses tax code `txcd_00000000`.
- Shipping is attached only when a physical product is present.
- A separate test webhook records contributions in `courage_fund_contributions` and combined merchandise in `bookstore_orders` at the product amount only.
- Standalone contributions do not create bookstore orders, shipping records, or Academy entitlements.
- Combined bundle Academy claim issuance is not activated. Existing Academy and bookstore production webhooks are unchanged.
- Live Payment Links, production webhook destinations, and payment settings are unchanged.
- No film-specific fundraising path exists in this repository. The Courage Fund is separate from any future film campaign.

## Proposed acknowledgment email

Subject: Thank you for supporting The Courage Fund

Thank you for believing in courage.

This message acknowledges a one-time voluntary contribution of $[amount] to The Courage Fund.

This is not a merchandise receipt, bookstore order, Academy membership, or charitable tax receipt.

Contributions support the development and growth of Caiden's Courage.

The Focus Engine, LLC is not a registered charity or nonprofit. Contributions are voluntary and not tax-deductible.

Caiden's Courage

Development does not send this email.

## Legal and accounting disclosures

- Recipient organization: The Focus Engine, LLC, subject to verification against the existing business and Stripe configuration.
- Contributions support the development and growth of Caiden's Courage.
- Contributions are voluntary and not tax-deductible.
- The business is not represented as a registered charity or nonprofit.
- Contributors do not receive equity, ownership, financial returns, or charitable tax benefits.
- No restricted-fund commitments or guaranteed charitable outcomes are stated.
- Payment-provider eligibility, legal disclosures, and accounting treatment must be verified before production activation.
- Contributions must be reported separately from merchandise sales, bookstore orders, Academy memberships, and school partnership revenue.

## Outstanding production blockers

- Creative approval of `/support`, store integration, and confirmation experiences.
- Technical approval of isolated Checkout Session architecture.
- Financial and legal approval of disclosures, tax treatment, and Stripe eligibility.
- Apply `supabase/migrations/20270101_courage_fund_contributions.sql` only after approval.
- Register a dedicated test webhook. Do not point production Stripe webhooks at the Courage Fund handler without approval.
- Combined checkout cannot reuse Payment Link fulfillment or Academy bundle claim issuance. Those production paths stay unchanged until a reviewed fulfillment design is approved.
- Payment Link success URLs cannot be changed without approval, so the post-purchase invitation currently appears on confirmation surfaces this site controls.
- Preview and local environments cannot process live payments.
- Do not merge to main or deploy to production from this phase.
