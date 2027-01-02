const { jsonResponse, getServiceClient, publicSiteOrigin, createStripeBookstoreClient } = require('./bookstoreDelivery');
const {
  CERTIFICATE_PRODUCT_NAME,
  sanitizeRecipientName,
} = require('./courageCertificate');
const {
  applyCheckoutShippingCountries,
  approvedShippingRateIds,
  shippingCountryAllowed,
  bundleDurationDays,
  createInvitationToken,
  hashClaimCode,
  UNCLAIMED_OFFER_DAYS,
  addDays,
} = require('./academyMembership');

const CONTRIBUTION_DISCLOSURE =
  'Voluntary, one-time contributions support The Focus Engine, LLC, a for-profit business. Contributions are not tax-deductible charitable gifts and do not provide equity, ownership or financial returns.';

const MIN_CENTS = 50;
const MAX_CENTS = 1000000;
const PRODUCT_CATALOG = Object.freeze({
  paperback: Object.freeze({ title: 'Paperback Edition', amountCents: 3000, fulfillment: 'physical' }),
  hardcover: Object.freeze({ title: 'Hardcover Edition', amountCents: 4999, fulfillment: 'physical' }),
  courage_adventure_paperback_bundle: Object.freeze({
    title: 'Paperback Adventure Bundle',
    amountCents: 5999,
    fulfillment: 'bundle',
  }),
  courage_adventure_bundle: Object.freeze({
    title: 'Signature Reserve Hardcover Bundle',
    amountCents: 7599,
    fulfillment: 'bundle',
  }),
});

function stripeKeyMode(secretKey) {
  const key = String(secretKey || '');
  if (key.startsWith('sk_test_')) return 'test';
  if (key.startsWith('sk_live_')) return 'live';
  return 'missing';
}

function courageFundCheckoutEnabled(env = process.env) {
  return env.COURAGE_FUND_CHECKOUT_ENABLED === 'true';
}

function courageFundPaymentsReady(env = process.env) {
  return courageFundCheckoutEnabled(env) && stripeKeyMode(env.STRIPE_SECRET_KEY) === 'test';
}

/** Settlement, certificates, and refunds stay available after new checkout is closed. */
function courageFundSettlementReady(env = process.env) {
  return stripeKeyMode(env.STRIPE_SECRET_KEY) === 'test';
}

function parseAmountCents(value) {
  const amount = Number(value);
  if (!Number.isInteger(amount)) return { ok: false, reason: 'invalid_amount' };
  if (amount < MIN_CENTS) return { ok: false, reason: 'below_minimum' };
  if (amount > MAX_CENTS) return { ok: false, reason: 'above_maximum' };
  return { ok: true, amountCents: amount };
}

function resolveProduct(productKey, serverProduct) {
  const catalog = PRODUCT_CATALOG[productKey];
  if (!catalog) return { ok: false, reason: 'unknown_product' };
  if (serverProduct) {
    if (serverProduct.key !== productKey) return { ok: false, reason: 'unknown_product' };
    if (serverProduct.is_active === false) return { ok: false, reason: 'unavailable' };
    if (Number(serverProduct.display_price_cents) !== catalog.amountCents) {
      return { ok: false, reason: 'price_mismatch' };
    }
    if (String(serverProduct.currency || 'usd').toLowerCase() !== 'usd') {
      return { ok: false, reason: 'currency_mismatch' };
    }
  }
  return {
    ok: true,
    productKey,
    title: serverProduct?.title || catalog.title,
    amountCents: catalog.amountCents,
    fulfillment: catalog.fulfillment,
    priceId: serverProduct?.stripe_price_id || null,
  };
}

function appendLineItem(body, index, { priceId, amountCents, name, contribution }) {
  if (priceId && String(priceId).startsWith('price_') && !contribution) {
    body.set(`line_items[${index}][price]`, priceId);
  } else {
    body.set(`line_items[${index}][price_data][currency]`, 'usd');
    body.set(`line_items[${index}][price_data][unit_amount]`, String(amountCents));
    body.set(`line_items[${index}][price_data][product_data][name]`, name);
    if (contribution) {
      body.set(
        `line_items[${index}][price_data][product_data][description]`,
        'Personalized Certificate of Appreciation, delivered digitally. No physical shipping.',
      );
      // Automatic tax stays off until an accountant approves digital-product tax treatment.
      body.set(`line_items[${index}][price_data][product_data][tax_code]`, 'txcd_00000000');
    }
  }
  body.set(`line_items[${index}][quantity]`, '1');
}

function buildCheckoutParams({ plan, successUrl, cancelUrl, shippingRateIds, automaticTax }) {
  const body = new URLSearchParams();
  body.set('mode', 'payment');
  body.set('success_url', successUrl);
  body.set('cancel_url', cancelUrl);
  body.set('billing_address_collection', 'required');
  appendLineItem(body, 0, plan.product
    ? { priceId: plan.product.priceId, amountCents: plan.product.amountCents, name: plan.product.title, contribution: false }
    : { amountCents: plan.contributionCents, name: CERTIFICATE_PRODUCT_NAME, contribution: true });
  if (plan.product && plan.contributionCents > 0) {
    appendLineItem(body, 1, {
      amountCents: plan.contributionCents,
      name: CERTIFICATE_PRODUCT_NAME,
      contribution: true,
    });
  }
  body.set('custom_fields[0][key]', 'recipient_name');
  body.set('custom_fields[0][label][type]', 'custom');
  body.set('custom_fields[0][label][custom]', 'Certificate recipient name');
  body.set('custom_fields[0][type]', 'text');
  body.set('custom_fields[0][optional]', plan.recipientName ? 'true' : 'false');
  if (plan.recipientName) body.set('metadata[recipient_name]', plan.recipientName);
  if (plan.product) {
    applyCheckoutShippingCountries(body);
    (shippingRateIds || []).forEach((rateId, index) => {
      body.set(`shipping_options[${index}][shipping_rate]`, rateId);
    });
  }
  if (automaticTax === true) body.set('automatic_tax[enabled]', 'true');
  body.set('metadata[purpose]', plan.purpose);
  body.set('metadata[contribution_cents]', String(plan.contributionCents));
  body.set('metadata[revenue_class]', plan.product ? 'combined' : 'contribution');
  body.set('metadata[supporter_product]', 'courage_supporter_certificate');
  body.set('metadata[customer_class]', 'courage_supporter');
  if (plan.product) {
    body.set('metadata[product_key]', plan.product.productKey);
    body.set('metadata[product_title]', plan.product.title);
    body.set('metadata[product_amount_cents]', String(plan.product.amountCents));
    body.set('metadata[fulfillment]', plan.product.fulfillment);
  }
  body.set('client_reference_id', plan.purpose);
  return body;
}

function planCheckout({ amountCents, contributionCents, productKey, serverProduct, recipientName }) {
  const recipient = sanitizeRecipientName(recipientName);
  if (!recipient || recipient.length < 2) return { ok: false, reason: 'recipient_required' };
  if (productKey) {
    const product = resolveProduct(productKey, serverProduct);
    if (!product.ok) return product;
    const contribution = contributionCents == null || contributionCents === 0
      ? { ok: true, amountCents: 0 }
      : parseAmountCents(contributionCents);
    if (!contribution.ok) return contribution;
    if (contribution.amountCents === 0) return { ok: false, reason: 'contribution_required' };
    return {
      ok: true,
      purpose: 'courage_fund_combined',
      contributionCents: contribution.amountCents,
      product,
      recipientName: recipient,
    };
  }
  const amount = parseAmountCents(amountCents);
  if (!amount.ok) return amount;
  return {
    ok: true,
    purpose: 'courage_fund_standalone',
    contributionCents: amount.amountCents,
    product: null,
    recipientName: recipient,
  };
}

function recipientNameFromSession(session) {
  const custom = Array.isArray(session?.custom_fields)
    ? session.custom_fields.find((field) => field?.key === 'recipient_name')
    : null;
  return sanitizeRecipientName(
    session?.metadata?.recipient_name
    || custom?.text?.value
    || session?.customer_details?.name
    || session?.customer_details?.individual_name
    || '',
  );
}

function contributionFromSession(session) {
  const purpose = session?.metadata?.purpose;
  if (purpose !== 'courage_fund_standalone' && purpose !== 'courage_fund_combined') {
    return { ok: false, reason: 'unrelated' };
  }
  const contribution = parseAmountCents(Number(session.metadata.contribution_cents));
  if (!contribution.ok) return { ok: false, reason: 'invalid_amount' };
  if (session.payment_status !== 'paid') return { ok: false, reason: 'unpaid' };
  if (session.livemode === true) return { ok: false, reason: 'live_billing_disabled' };
  return {
    ok: true,
    purpose,
    contributionCents: contribution.amountCents,
    productKey: session.metadata.product_key || null,
    productTitle: session.metadata.product_title || null,
    productAmountCents: Number(session.metadata.product_amount_cents) || 0,
    customerEmail: session.customer_details?.email || session.customer_email || null,
    recipientName: recipientNameFromSession(session),
    sessionId: session.id,
    paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id || null,
  };
}

function lineAmountCents(item) {
  if (Number.isInteger(item?.amount_subtotal)) return item.amount_subtotal;
  if (Number.isInteger(item?.amount_total)) return item.amount_total;
  if (Number.isInteger(item?.price?.unit_amount)) return item.price.unit_amount;
  return null;
}

function sessionShippingCents(session) {
  const shipping = Number(session?.shipping_cost?.amount_total ?? session?.total_details?.amount_shipping ?? 0);
  return Number.isInteger(shipping) ? shipping : null;
}

function sessionTaxCents(session) {
  const tax = Number(session?.total_details?.amount_tax ?? 0);
  return Number.isInteger(tax) ? tax : null;
}

function reconcileCourageFundPayment(session, lineItems) {
  const planned = contributionFromSession(session);
  if (!planned.ok) return planned;
  if (String(session.currency || 'usd').toLowerCase() !== 'usd') {
    return { ok: false, reason: 'currency_mismatch' };
  }
  const items = Array.isArray(lineItems) ? lineItems : [];
  const shippingCents = sessionShippingCents(session);
  const taxCents = sessionTaxCents(session);
  if (shippingCents == null || shippingCents < 0 || taxCents == null || taxCents < 0) {
    return { ok: false, reason: 'total_mismatch' };
  }

  if (planned.purpose === 'courage_fund_standalone') {
    if (shippingCents !== 0) return { ok: false, reason: 'shipping_not_allowed' };
    if (items.length !== 1 || items[0]?.quantity !== 1) return { ok: false, reason: 'line_item_mismatch' };
    if (lineAmountCents(items[0]) !== planned.contributionCents) return { ok: false, reason: 'amount_mismatch' };
    if (session.amount_subtotal !== planned.contributionCents) return { ok: false, reason: 'amount_mismatch' };
    if (session.amount_total !== planned.contributionCents + taxCents) return { ok: false, reason: 'amount_mismatch' };
    return { ...planned, shippingCents, taxCents, merchandiseCents: 0 };
  }

  const catalog = PRODUCT_CATALOG[planned.productKey];
  if (!catalog || catalog.amountCents !== planned.productAmountCents) {
    return { ok: false, reason: 'price_mismatch' };
  }
  if (items.length !== 2 || items[0]?.quantity !== 1 || items[1]?.quantity !== 1) {
    return { ok: false, reason: 'line_item_mismatch' };
  }
  if (lineAmountCents(items[0]) !== planned.productAmountCents) return { ok: false, reason: 'amount_mismatch' };
  if (lineAmountCents(items[1]) !== planned.contributionCents) return { ok: false, reason: 'amount_mismatch' };
  const subtotal = planned.productAmountCents + planned.contributionCents;
  if (session.amount_subtotal !== subtotal) return { ok: false, reason: 'amount_mismatch' };
  if (session.amount_total !== subtotal + shippingCents + taxCents) return { ok: false, reason: 'amount_mismatch' };
  return {
    ...planned,
    shippingCents,
    taxCents,
    merchandiseCents: planned.productAmountCents,
    fulfillment: catalog.fulfillment,
  };
}

function checkoutShippingDetails(session) {
  const current = session?.collected_information?.shipping_details;
  const legacy = session?.shipping_details;
  const complete = (details) => Boolean(details?.address?.line1 && details.address.city && details.address.postal_code && details.address.country);
  if (complete(current)) return current;
  if (complete(legacy)) return legacy;
  return null;
}

function planCombinedFulfillment(session, planned) {
  if (planned.purpose !== 'courage_fund_combined') return { ok: false, reason: 'not_combined' };
  const details = checkoutShippingDetails(session);
  const address = details?.address;
  if (!address) return { ok: false, reason: 'shipping_address_missing' };
  if (!shippingCountryAllowed(address.country)) return { ok: false, reason: 'shipping_country_not_approved' };
  const rawRate = session.shipping_cost?.shipping_rate;
  const rateId = typeof rawRate === 'string' ? rawRate : rawRate?.id;
  if (!rateId || !String(rateId).startsWith('shr_')) return { ok: false, reason: 'shipping_method_missing' };
  return {
    ok: true,
    shipping: {
      name: details.name || '',
      line1: address.line1,
      line2: address.line2 || '',
      city: address.city,
      state: address.state || '',
      postalCode: address.postal_code,
      country: address.country,
      rateId,
      methodLabel: (typeof rawRate === 'object' && rawRate.display_name) || 'Shipping',
    },
  };
}

function formatUsd(amountCents) {
  const cents = Number(amountCents) || 0;
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

function buildAcknowledgmentEmail({
  amountCents,
  customerEmail,
  merchandiseCents = 0,
  merchandiseTitle = null,
  shippingCents = 0,
  taxCents = 0,
  paymentReference = null,
}) {
  const lines = [
    'Thank you for believing in courage.',
    '',
    'The Focus Engine, LLC',
    `Contribution amount: ${formatUsd(amountCents)}`,
  ];
  if (merchandiseCents > 0) {
    lines.push(`Merchandise: ${merchandiseTitle || 'Caiden Vale and the Focus Flame'} ${formatUsd(merchandiseCents)}`);
  }
  if (shippingCents > 0) lines.push(`Shipping: ${formatUsd(shippingCents)}`);
  if (taxCents > 0) lines.push(`Tax: ${formatUsd(taxCents)}`);
  if (paymentReference) lines.push(`Verified payment reference: ${paymentReference}`);
  lines.push(
    '',
    'This is not a charitable tax receipt, Academy membership, or equity issuance.',
    CONTRIBUTION_DISCLOSURE,
    '',
    'Caiden\'s Courage',
  );
  return {
    to: customerEmail,
    subject: 'Thank you for supporting The Courage Fund',
    text: lines.join('\n'),
  };
}

function createMemoryCourageFundStore() {
  const contributions = [];
  const orders = [];
  const fulfillments = [];
  const claims = [];
  const certificates = [];
  const certificateFiles = new Map();
  const events = new Set();
  return {
    contributions,
    orders,
    fulfillments,
    claims,
    certificates,
    certificateFiles,
    async hasEvent(id) {
      return events.has(id);
    },
    async recordEvent(id) {
      events.add(id);
    },
    async saveContribution(row) {
      const existing = contributions.find((item) => item.stripeCheckoutSessionId === row.stripeCheckoutSessionId);
      if (existing) return existing;
      contributions.push(row);
      return row;
    },
    async saveOrder(row) {
      const existing = orders.find((item) => item.stripeCheckoutSessionId === row.stripeCheckoutSessionId);
      if (existing) return existing;
      const saved = { id: `order_${orders.length + 1}`, ...row };
      orders.push(saved);
      return saved;
    },
    async saveFulfillment(row) {
      const existing = fulfillments.find((item) => item.sessionId === row.sessionId);
      if (existing) return existing;
      fulfillments.push(row);
      return row;
    },
    async findClaimBySession(sessionId) {
      return claims.find((item) => item.checkoutSessionId === sessionId) || null;
    },
    async saveBundleOffer(row) {
      const existing = claims.find((item) => item.checkoutSessionId === row.checkoutSessionId);
      if (existing) return existing;
      const saved = { id: `claim_${claims.length + 1}`, activatedAt: null, invitationSentAt: null, ...row };
      claims.push(saved);
      return saved;
    },
    async findContributionByPaymentIntent(paymentIntentId) {
      return contributions.find((item) => item.stripePaymentIntentId === paymentIntentId) || null;
    },
    async markContributionRefunded(sessionId, refundedAmountCents) {
      const row = contributions.find((item) => item.stripeCheckoutSessionId === sessionId);
      if (!row) return null;
      row.status = 'refunded';
      row.refundedAmountCents = refundedAmountCents;
      return row;
    },
    async markContributionPartialRefund(sessionId, refundedAmountCents) {
      const row = contributions.find((item) => item.stripeCheckoutSessionId === sessionId);
      if (!row) return null;
      row.refundedAmountCents = refundedAmountCents;
      return row;
    },
    async findOrderByPaymentIntent(paymentIntentId) {
      return orders.find((item) => item.stripePaymentIntentId === paymentIntentId) || null;
    },
    async markOrderRefunded(orderId, refundedAmountCents) {
      const row = orders.find((item) => item.id === orderId);
      if (!row) return null;
      row.status = 'refunded';
      row.refundedAmountCents = refundedAmountCents;
      return row;
    },
    async findCertificateBySession(sessionId) {
      return certificates.find((item) => item.stripeCheckoutSessionId === sessionId) || null;
    },
    async saveCertificate(row) {
      const existing = certificates.find((item) => item.stripeCheckoutSessionId === row.stripeCheckoutSessionId);
      if (existing) return existing;
      certificates.push(row);
      return row;
    },
    async storeCertificateFile(storagePath, pdf) {
      certificateFiles.set(storagePath, pdf);
      return storagePath;
    },
    async readCertificateFile(storagePath) {
      return certificateFiles.get(storagePath) || null;
    },
    async updateCertificateDelivery(sessionId, deliveryStatus, emailPreview) {
      const row = certificates.find((item) => item.stripeCheckoutSessionId === sessionId);
      if (!row || row.deliveryStatus === 'revoked') return row;
      row.deliveryStatus = deliveryStatus;
      if (emailPreview) row.emailPreview = emailPreview;
      if (deliveryStatus === 'sent') row.emailSentAt = new Date().toISOString();
      return row;
    },
    async revokeCertificate(sessionId) {
      const row = certificates.find((item) => item.stripeCheckoutSessionId === sessionId);
      if (!row) return null;
      row.deliveryStatus = 'revoked';
      row.revokedAt = new Date().toISOString();
      return row;
    },
  };
}

async function processCourageFundRefund({ event, store, stripe }) {
  const object = event.data?.object;
  const paymentIntentId = typeof object?.payment_intent === 'string' ? object.payment_intent : object?.payment_intent?.id;
  if (!paymentIntentId) return { httpStatus: 200, outcome: 'ignored' };
  const contribution = await store.findContributionByPaymentIntent(paymentIntentId);
  if (!contribution) return { httpStatus: 200, outcome: 'ignored' };

  const chargeId = object.object === 'charge' ? object.id : object.charge;
  if (!stripe?.retrieveCharge || !chargeId) return { httpStatus: 500, outcome: 'stripe_unavailable' };
  const charge = await stripe.retrieveCharge(chargeId);
  if (!charge?.id || charge.livemode === true) return { httpStatus: 200, outcome: 'live_billing_disabled' };
  const refunded = Number(charge.amount_refunded || 0);
  const paid = Number(charge.amount || 0);
  if (!Number.isInteger(refunded) || refunded <= 0) return { httpStatus: 200, outcome: 'refund_pending' };
  if (charge.refunded !== true || refunded < paid) {
    const contributionCents = Number(contribution.amountCents || 0);
    if (
      contribution.purpose === 'courage_fund_standalone'
      && Number.isInteger(contributionCents)
      && refunded <= contributionCents
      && store.markContributionPartialRefund
    ) {
      await store.markContributionPartialRefund(contribution.stripeCheckoutSessionId, refunded);
      await store.recordEvent(event.id, event.type, 'partial_refund');
      return { httpStatus: 200, outcome: 'partial_refund', academyGranted: false };
    }
    await store.recordEvent(event.id, event.type, 'partial_refund_manual_review');
    return { httpStatus: 200, outcome: 'partial_refund_manual_review', academyGranted: false };
  }

  const contributionRefundCents = Number(contribution.amountCents || 0);
  await store.markContributionRefunded(
    contribution.stripeCheckoutSessionId,
    contributionRefundCents > 0 ? contributionRefundCents : refunded,
  );
  const order = contribution.purpose === 'courage_fund_combined'
    ? await store.findOrderByPaymentIntent(paymentIntentId)
    : null;
  if (order) await store.markOrderRefunded(order.id, Number(order.amountCents || 0) || refunded);
  if (store.revokeCertificate) await store.revokeCertificate(contribution.stripeCheckoutSessionId);
  await store.recordEvent(event.id, event.type, 'full_refund');
  return { httpStatus: 200, outcome: 'full_refund', academyGranted: false };
}

async function processCourageFundWebhookEvent({ event, store, stripe, mailer }) {
  if (!event?.id || !event.type) return { httpStatus: 400, outcome: 'invalid_event' };
  if (event.type === 'charge.refunded' || event.type === 'refund.created' || event.type === 'refund.updated') {
    if (await store.hasEvent(event.id)) return { httpStatus: 200, outcome: 'duplicate' };
    return processCourageFundRefund({ event, store, stripe });
  }
  if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') {
    return { httpStatus: 200, outcome: 'ignored' };
  }
  if (await store.hasEvent(event.id)) return { httpStatus: 200, outcome: 'duplicate' };

  let session = event.data?.object;
  let lineItems = session?.line_items?.data;
  if (stripe?.retrieveCheckoutSession && session?.id) {
    session = await stripe.retrieveCheckoutSession(session.id);
  }
  if (stripe?.retrieveCheckoutProof && session?.id) {
    const proof = await stripe.retrieveCheckoutProof(session.id);
    lineItems = proof.lineItems;
  }
  const planned = reconcileCourageFundPayment(session, lineItems);
  if (!planned.ok) {
    await store.recordEvent(event.id, event.type, planned.reason);
    return { httpStatus: 200, outcome: planned.reason };
  }

  await store.saveContribution({
    stripeCheckoutSessionId: planned.sessionId,
    stripePaymentIntentId: planned.paymentIntentId,
    amountCents: planned.contributionCents,
    currency: 'usd',
    customerEmail: planned.customerEmail,
    purpose: planned.purpose,
    productKey: planned.productKey,
    status: 'paid',
    revenueClass: 'contribution',
    customerClass: 'courage_supporter',
    recipientName: planned.recipientName || null,
    supporterProduct: 'courage_supporter_certificate',
  });

  let fulfillmentStarted = false;
  let claimRecorded = false;
  if (planned.purpose === 'courage_fund_combined' && planned.productKey) {
    const order = await store.saveOrder({
      productKey: planned.productKey,
      productTitleSnapshot: planned.productTitle,
      amountCents: planned.merchandiseCents,
      currency: 'usd',
      customerEmail: planned.customerEmail,
      stripeCheckoutSessionId: planned.sessionId,
      stripePaymentIntentId: planned.paymentIntentId,
      status: 'paid',
    });
    const fulfillment = planCombinedFulfillment(session, planned);
    if (fulfillment.ok && store.saveFulfillment) {
      await store.saveFulfillment({
        orderId: order.id,
        sessionId: planned.sessionId,
        ...fulfillment.shipping,
        shippingCents: planned.shippingCents,
        taxCents: planned.taxCents,
        subtotalCents: planned.merchandiseCents,
        fulfillmentStatus: 'unfulfilled',
      });
      fulfillmentStarted = true;
    }
    const days = bundleDurationDays(planned.productKey);
    if (days && fulfillment.ok && planned.customerEmail && store.saveBundleOffer) {
      const existing = await store.findClaimBySession(planned.sessionId);
      if (!existing) {
        await store.saveBundleOffer({
          checkoutSessionId: planned.sessionId,
          productKey: planned.productKey,
          customerEmail: planned.customerEmail,
          claimCodeHash: hashClaimCode(createInvitationToken()),
          durationDays: days,
          paidAt: new Date().toISOString(),
          claimDeadlineAt: addDays(new Date(), UNCLAIMED_OFFER_DAYS).toISOString(),
        });
      }
      claimRecorded = true;
    }
  }

  const certificate = await issueSupporterCertificate({ store, planned, mailer });
  const acknowledgment = certificate.email || buildAcknowledgmentEmail({
    amountCents: planned.contributionCents,
    customerEmail: planned.customerEmail,
    merchandiseCents: planned.merchandiseCents || 0,
    merchandiseTitle: planned.productTitle,
    shippingCents: planned.shippingCents || 0,
    taxCents: planned.taxCents || 0,
    paymentReference: planned.sessionId,
  });
  const emailSent = certificate.emailSent === true;

  await store.recordEvent(event.id, event.type, fulfillmentStarted || planned.purpose === 'courage_fund_standalone' ? 'recorded' : 'recorded_fulfillment_pending');
  return {
    httpStatus: 200,
    outcome: 'recorded',
    acknowledgment,
    emailSent,
    academyGranted: false,
    claimRecorded,
    fulfillmentStarted,
    certificateReference: certificate.certificateReference || null,
    certificateStatus: certificate.deliveryStatus || null,
  };
}

async function issueSupporterCertificate({ store, planned, mailer }) {
  const {
    buildCertificateEmail,
    buildCertificatePdf,
    createCertificateReference,
    CERTIFICATE_BUCKET,
  } = require('./courageCertificate');
  if (!store.findCertificateBySession || !planned?.sessionId) {
    return { emailSent: false };
  }
  const existing = await store.findCertificateBySession(planned.sessionId);
  if (existing) {
    const email = existing.emailPreview
      ? {
          to: existing.customerEmail,
          subject: 'Your Certificate of Appreciation',
          text: existing.emailPreview,
        }
      : null;
    let emailSent = existing.deliveryStatus === 'sent';
    if (
      mailer?.send
      && email?.to
      && existing.deliveryStatus !== 'sent'
      && existing.deliveryStatus !== 'revoked'
      && store.readCertificateFile
    ) {
      const pdf = await store.readCertificateFile(existing.storagePath);
      if (pdf) {
        const sent = await mailer.send({
          ...email,
          idempotencyKey: `courage-certificate-${existing.certificateReference}`,
          attachments: [{
            filename: 'Certificate-of-Appreciation.pdf',
            content: pdf.toString('base64'),
          }],
        });
        emailSent = sent?.success === true;
        await store.updateCertificateDelivery(planned.sessionId, emailSent ? 'sent' : 'failed', existing.emailPreview);
      }
    }
    return {
      certificateReference: existing.certificateReference,
      deliveryStatus: emailSent ? 'sent' : existing.deliveryStatus,
      email,
      emailSent,
    };
  }

  const issuedAt = new Date();
  const certificateReference = createCertificateReference(planned.sessionId, issuedAt);
  const recipientName = planned.recipientName || 'Courage Supporter';
  const pdf = await buildCertificatePdf({ recipientName, issuedAt, reference: certificateReference });
  const storagePath = `${planned.sessionId}/${certificateReference}.pdf`;
  await store.storeCertificateFile(storagePath, pdf);
  const email = buildCertificateEmail({
    recipientName,
    customerEmail: planned.customerEmail,
    amountCents: planned.contributionCents,
    merchandiseCents: planned.merchandiseCents || 0,
    merchandiseTitle: planned.productTitle,
    shippingCents: planned.shippingCents || 0,
    taxCents: planned.taxCents || 0,
    paymentReference: planned.sessionId,
    certificateReference,
  });
  const saved = await store.saveCertificate({
    stripeCheckoutSessionId: planned.sessionId,
    certificateReference,
    recipientName,
    customerEmail: planned.customerEmail,
    amountCents: planned.contributionCents,
    purpose: planned.purpose,
    productKey: planned.productKey,
    storageBucket: CERTIFICATE_BUCKET,
    storagePath,
    pdfSha256: require('crypto').createHash('sha256').update(pdf).digest('hex'),
    deliveryStatus: 'preview_ready',
    emailPreview: email.text,
    issuedAt: issuedAt.toISOString(),
  });

  let emailSent = false;
  if (mailer?.send && email.to && saved.deliveryStatus !== 'sent') {
    const sent = await mailer.send({
      ...email,
      idempotencyKey: `courage-certificate-${certificateReference}`,
      attachments: [{
        filename: 'Certificate-of-Appreciation.pdf',
        content: pdf.toString('base64'),
      }],
    });
    emailSent = sent?.success === true;
    await store.updateCertificateDelivery(planned.sessionId, emailSent ? 'sent' : 'failed', email.text);
  }

  return {
    certificateReference,
    deliveryStatus: emailSent ? 'sent' : 'preview_ready',
    email,
    emailSent,
  };
}

module.exports = {
  MIN_CENTS,
  MAX_CENTS,
  PRODUCT_CATALOG,
  stripeKeyMode,
  courageFundCheckoutEnabled,
  courageFundPaymentsReady,
  courageFundSettlementReady,
  parseAmountCents,
  resolveProduct,
  buildCheckoutParams,
  planCheckout,
  contributionFromSession,
  reconcileCourageFundPayment,
  planCombinedFulfillment,
  CONTRIBUTION_DISCLOSURE,
  buildAcknowledgmentEmail,
  createMemoryCourageFundStore,
  issueSupporterCertificate,
  processCourageFundWebhookEvent,
  jsonResponse,
  getServiceClient,
  publicSiteOrigin,
  createStripeBookstoreClient,
  applyCheckoutShippingCountries,
  approvedShippingRateIds,
};
