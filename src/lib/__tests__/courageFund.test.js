const {
  buildAcknowledgmentEmail,
  buildCheckoutParams,
  contributionFromSession,
  courageFundCheckoutEnabled,
  courageFundPaymentsReady,
  courageFundSettlementReady,
  createMemoryCourageFundStore,
  issueSupporterCertificate,
  parseAmountCents,
  planCheckout,
  processCourageFundWebhookEvent,
  reconcileCourageFundPayment,
} = require('../../../netlify/functions/_lib/courageFund');
const { buildCertificatePdf } = require('../../../netlify/functions/_lib/courageCertificate');
const { handler: courageFundWebhook } = require('../../../netlify/functions/courage-fund-stripe-webhook');
const crypto = require('crypto');

function paidSession(overrides = {}) {
  const contributionCents = Number(overrides.contributionCents || 10000);
  const productAmountCents = Number(overrides.productAmountCents || 0);
  const shippingCents = Number(overrides.shippingCents || 0);
  const taxCents = Number(overrides.taxCents || 0);
  const combined = Boolean(overrides.productAmountCents);
  const lineItems = combined
    ? [
        { quantity: 1, amount_subtotal: productAmountCents },
        { quantity: 1, amount_subtotal: contributionCents },
      ]
    : [{ quantity: 1, amount_subtotal: contributionCents }];
  const { contributionCents: _c, productAmountCents: _p, shippingCents: _s, taxCents: _t, lineItems: customLines, ...rest } = overrides;
  return {
    id: 'cs_test_fund_1',
    payment_status: 'paid',
    livemode: false,
    currency: 'usd',
    customer_details: { email: 'reader@example.com' },
    payment_intent: 'pi_fund_1',
    amount_subtotal: combined ? productAmountCents + contributionCents : contributionCents,
    amount_total: (combined ? productAmountCents + contributionCents : contributionCents) + shippingCents + taxCents,
    shipping_cost: shippingCents ? { amount_total: shippingCents, shipping_rate: 'shr_test_physical' } : { amount_total: 0 },
    total_details: { amount_shipping: shippingCents, amount_tax: taxCents },
    shipping_details: combined
      ? {
          name: 'Test Reader',
          address: { line1: '1 Courage Way', city: 'Atlanta', postal_code: '30301', country: 'US' },
        }
      : undefined,
    metadata: {
      purpose: combined ? 'courage_fund_combined' : 'courage_fund_standalone',
      contribution_cents: String(contributionCents),
      revenue_class: combined ? 'combined' : 'contribution',
      recipient_name: 'Jordan Hale',
      supporter_product: 'courage_supporter_certificate',
      customer_class: 'courage_supporter',
      ...(combined
        ? {
            product_key: 'hardcover',
            product_title: 'Hardcover Edition',
            product_amount_cents: String(productAmountCents),
            fulfillment: 'physical',
          }
        : {}),
    },
    line_items: { data: customLines || lineItems },
    ...rest,
  };
}

describe('courage fund checkout planning', () => {
  test('accepts standalone presets and amounts below $100', () => {
    expect(planCheckout({ amountCents: 10000, recipientName: 'Jordan Hale' })).toMatchObject({
      ok: true,
      purpose: 'courage_fund_standalone',
      contributionCents: 10000,
      recipientName: 'Jordan Hale',
    });
    expect(planCheckout({ amountCents: 2500, recipientName: 'Jordan Hale' })).toMatchObject({ ok: true, contributionCents: 2500 });
    expect(planCheckout({ amountCents: 10000 })).toEqual({ ok: false, reason: 'recipient_required' });
  });

  test('rejects invalid standalone amounts', () => {
    expect(parseAmountCents(49)).toEqual({ ok: false, reason: 'below_minimum' });
    expect(parseAmountCents(12.5)).toEqual({ ok: false, reason: 'invalid_amount' });
    expect(planCheckout({ amountCents: 1000001, recipientName: 'Jordan Hale' })).toEqual({ ok: false, reason: 'above_maximum' });
  });

  test('requires a live catalog match and a contribution for combined checkout', () => {
    expect(planCheckout({
      productKey: 'hardcover',
      contributionCents: 2500,
      recipientName: 'Jordan Hale',
      serverProduct: {
        key: 'hardcover',
        title: 'Hardcover Edition',
        display_price_cents: 4999,
        currency: 'usd',
        stripe_price_id: 'price_hardcover',
        is_active: true,
      },
    })).toMatchObject({
      ok: true,
      purpose: 'courage_fund_combined',
      contributionCents: 2500,
      product: { amountCents: 4999, priceId: 'price_hardcover' },
    });
    expect(planCheckout({ productKey: 'hardcover', contributionCents: 0, recipientName: 'Jordan Hale' })).toEqual({
      ok: false,
      reason: 'contribution_required',
    });
    expect(planCheckout({
      productKey: 'hardcover',
      contributionCents: 2500,
      recipientName: 'Jordan Hale',
      serverProduct: {
        key: 'hardcover',
        display_price_cents: 1,
        currency: 'usd',
        is_active: true,
      },
    })).toEqual({ ok: false, reason: 'price_mismatch' });
  });

  test('builds distinct product and contribution line items with shipping only for products', () => {
    const standalone = buildCheckoutParams({
      plan: planCheckout({ amountCents: 10000, recipientName: 'Jordan Hale' }),
      successUrl: 'https://example.test/support/thank-you',
      cancelUrl: 'https://example.test/support',
      shippingRateIds: ['shr_physical'],
      automaticTax: true,
    });
    expect(standalone.get('line_items[0][price_data][product_data][name]')).toBe('Courage Supporter — Certificate of Appreciation');
    expect(standalone.get('line_items[0][price_data][product_data][description]')).toContain('No physical shipping');
    expect(standalone.get('line_items[1][quantity]')).toBeNull();
    expect(standalone.get('shipping_options[0][shipping_rate]')).toBeNull();
    expect(standalone.get('metadata[revenue_class]')).toBe('contribution');
    expect(standalone.get('metadata[customer_class]')).toBe('courage_supporter');
    expect(standalone.get('metadata[supporter_product]')).toBe('courage_supporter_certificate');
    expect(standalone.get('metadata[recipient_name]')).toBe('Jordan Hale');

    const combined = buildCheckoutParams({
      plan: planCheckout({
        productKey: 'paperback',
        contributionCents: 5000,
        recipientName: 'Jordan Hale',
        serverProduct: {
          key: 'paperback',
          title: 'Paperback Edition',
          display_price_cents: 3000,
          currency: 'usd',
          stripe_price_id: 'price_paperback',
          is_active: true,
        },
      }),
      successUrl: 'https://example.test/store/order-confirmation',
      cancelUrl: 'https://example.test/store/caiden-vale',
      shippingRateIds: ['shr_physical'],
      automaticTax: true,
    });
    expect(combined.get('line_items[0][price]')).toBe('price_paperback');
    expect(combined.get('line_items[1][price_data][unit_amount]')).toBe('5000');
    expect(combined.get('line_items[1][price_data][product_data][tax_code]')).toBe('txcd_00000000');
    expect(combined.get('shipping_options[0][shipping_rate]')).toBe('shr_physical');
    expect(combined.get('metadata[revenue_class]')).toBe('combined');
  });
});

describe('courage fund webhook recording', () => {
  test('records a standalone contribution without an order or academy grant', async () => {
    const store = createMemoryCourageFundStore();
    const result = await processCourageFundWebhookEvent({
      event: { id: 'evt_1', type: 'checkout.session.completed', data: { object: paidSession() } },
      store,
    });
    expect(result).toMatchObject({ outcome: 'recorded', academyGranted: false, fulfillmentStarted: false });
    expect(store.contributions).toHaveLength(1);
    expect(store.contributions[0]).toMatchObject({
      amountCents: 10000,
      revenueClass: 'contribution',
      customerClass: 'courage_supporter',
      supporterProduct: 'courage_supporter_certificate',
      recipientName: 'Jordan Hale',
    });
    expect(store.orders).toHaveLength(0);
    expect(store.fulfillments).toHaveLength(0);
    expect(store.claims).toHaveLength(0);
    expect(store.certificates).toHaveLength(1);
    expect(store.certificates[0].recipientName).toBe('Jordan Hale');
    expect(store.certificateFiles.size).toBe(1);
    expect(result.acknowledgment.text).toContain('The Focus Engine, LLC');
    expect(result.acknowledgment.text).toContain('not a tax-deductible charitable contribution');
    expect(result.acknowledgment.text).toContain('Certificate of Appreciation');
    expect(result.emailSent).toBe(false);
    expect(result.certificateStatus).toBe('preview_ready');
  });

  test('records a combined payment as a product order plus a separate contribution', async () => {
    const store = createMemoryCourageFundStore();
    const session = paidSession({
      id: 'cs_test_combined_1',
      contributionCents: 2500,
      productAmountCents: 4999,
      shippingCents: 500,
      taxCents: 200,
    });
    const result = await processCourageFundWebhookEvent({
      event: { id: 'evt_2', type: 'checkout.session.completed', data: { object: session } },
      store,
    });
    expect(result.fulfillmentStarted).toBe(true);
    expect(store.contributions[0].amountCents).toBe(2500);
    expect(store.orders[0]).toMatchObject({ productKey: 'hardcover', amountCents: 4999 });
    expect(store.orders[0].amountCents).not.toBe(7499);
    expect(store.fulfillments[0]).toMatchObject({ subtotalCents: 4999, shippingCents: 500, taxCents: 200 });
    expect(reconcileCourageFundPayment(session, session.line_items.data).contributionCents).toBe(2500);
  });

  test('rejects a paid session when Stripe line items do not match the selected contribution', () => {
    const session = paidSession({ contributionCents: 10000 });
    session.line_items.data[0].amount_subtotal = 2500;
    expect(reconcileCourageFundPayment(session, session.line_items.data)).toEqual({
      ok: false,
      reason: 'amount_mismatch',
    });
  });

  test('records a full refund against the contribution and combined merchandise order', async () => {
    const store = createMemoryCourageFundStore();
    const session = paidSession({
      id: 'cs_test_combined_refund',
      contributionCents: 2500,
      productAmountCents: 4999,
      shippingCents: 500,
    });
    await processCourageFundWebhookEvent({
      event: { id: 'evt_pay', type: 'checkout.session.completed', data: { object: session } },
      store,
    });
    const refund = await processCourageFundWebhookEvent({
      event: {
        id: 'evt_refund',
        type: 'charge.refunded',
        data: { object: { object: 'charge', id: 'ch_1', payment_intent: 'pi_fund_1' } },
      },
      store,
      stripe: {
        retrieveCharge: async () => ({ id: 'ch_1', livemode: false, amount: 7999, amount_refunded: 7999, refunded: true }),
      },
    });
    expect(refund.outcome).toBe('full_refund');
    expect(store.contributions[0].status).toBe('refunded');
    expect(store.orders[0].status).toBe('refunded');
    expect(store.certificates[0].deliveryStatus).toBe('revoked');
  });

  test('ignores duplicate webhook delivery and unpaid or live sessions', async () => {
    const store = createMemoryCourageFundStore();
    const event = { id: 'evt_3', type: 'checkout.session.completed', data: { object: paidSession() } };
    await processCourageFundWebhookEvent({ event, store });
    const duplicate = await processCourageFundWebhookEvent({ event, store });
    expect(duplicate.outcome).toBe('duplicate');
    expect(store.contributions).toHaveLength(1);
    expect(store.certificates).toHaveLength(1);

    expect(contributionFromSession(paidSession({ payment_status: 'unpaid' }))).toEqual({
      ok: false,
      reason: 'unpaid',
    });
    expect(contributionFromSession(paidSession({ livemode: true }))).toEqual({
      ok: false,
      reason: 'live_billing_disabled',
    });
  });

  test('prepares an acknowledgment that is not a tax receipt', () => {
    const email = buildAcknowledgmentEmail({
      amountCents: 10000,
      customerEmail: 'reader@example.com',
      merchandiseCents: 4999,
      merchandiseTitle: 'Hardcover Edition',
      shippingCents: 500,
      taxCents: 200,
      paymentReference: 'cs_test_receipt',
    });
    expect(email.subject).toContain('The Courage Fund');
    expect(email.text).toContain('Contribution amount: $100');
    expect(email.text).toContain('for-profit business');
    expect(email.text).toContain('not tax-deductible charitable gifts');
    expect(email.text).toContain('Verified payment reference: cs_test_receipt');
    expect(email.text).toContain('Merchandise: Hardcover Edition $49.99');
    expect(email.text).toContain('Shipping: $5');
    expect(email.text).toContain('Tax: $2');
  });

  test('records a standalone partial refund without marking the contribution fully refunded', async () => {
    const store = createMemoryCourageFundStore();
    await processCourageFundWebhookEvent({
      event: { id: 'evt_partial_pay', type: 'checkout.session.completed', data: { object: paidSession() } },
      store,
    });
    const refund = await processCourageFundWebhookEvent({
      event: {
        id: 'evt_partial',
        type: 'charge.refunded',
        data: { object: { object: 'charge', id: 'ch_partial', payment_intent: 'pi_fund_1' } },
      },
      store,
      stripe: {
        retrieveCharge: async () => ({ id: 'ch_partial', livemode: false, amount: 10000, amount_refunded: 2500, refunded: false }),
      },
    });
    expect(refund.outcome).toBe('partial_refund');
    expect(store.contributions[0].status).toBe('paid');
    expect(store.contributions[0].refundedAmountCents).toBe(2500);
  });

  test('leaves combined partial refunds for manual review', async () => {
    const store = createMemoryCourageFundStore();
    const session = paidSession({
      id: 'cs_test_combined_partial',
      contributionCents: 2500,
      productAmountCents: 4999,
      shippingCents: 500,
    });
    await processCourageFundWebhookEvent({
      event: { id: 'evt_combined_partial_pay', type: 'checkout.session.completed', data: { object: session } },
      store,
    });
    const refund = await processCourageFundWebhookEvent({
      event: {
        id: 'evt_combined_partial',
        type: 'charge.refunded',
        data: { object: { object: 'charge', id: 'ch_combined_partial', payment_intent: 'pi_fund_1' } },
      },
      store,
      stripe: {
        retrieveCharge: async () => ({
          id: 'ch_combined_partial',
          livemode: false,
          amount: 7999,
          amount_refunded: 1000,
          refunded: false,
        }),
      },
    });
    expect(refund.outcome).toBe('partial_refund_manual_review');
    expect(store.contributions[0].status).toBe('paid');
    expect(store.orders[0].status).toBe('paid');
    expect(store.certificates[0].deliveryStatus).toBe('preview_ready');
  });

  test('generates one personalized PDF and does not resend a delivered certificate', async () => {
    const pdf = await buildCertificatePdf({
      recipientName: 'Jordan Hale',
      issuedAt: new Date('2027-01-01T00:00:00Z'),
      reference: 'CC-20270101-TESTREF1',
    });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.toString('latin1')).toContain('Jordan Hale');
    expect(pdf.toString('latin1')).toContain('recipient');
    expect(pdf.toString('latin1')).not.toContain('Certificate of Courage');
    expect(pdf.length).toBeGreaterThan(1500000);

    const store = createMemoryCourageFundStore();
    const sends = [];
    const mailer = {
      send: async (payload) => {
        sends.push(payload);
        return { success: true };
      },
    };
    const planned = {
      sessionId: 'cs_test_fund_1',
      contributionCents: 10000,
      customerEmail: 'reader@example.com',
      recipientName: 'Jordan Hale',
      purpose: 'courage_fund_standalone',
    };
    const first = await issueSupporterCertificate({ store, planned, mailer });
    const second = await issueSupporterCertificate({ store, planned, mailer });
    expect(first.certificateReference).toBe(second.certificateReference);
    expect(store.certificates).toHaveLength(1);
    expect(sends).toHaveLength(1);
    expect(sends[0].attachments[0].filename).toBe('Certificate-of-Appreciation.pdf');
    expect(store.certificates[0].deliveryStatus).toBe('sent');
  });
});

describe('courage fund fail-closed activation', () => {
  test('keeps contribution payments closed unless the flag and a test key are both present', () => {
    expect(courageFundCheckoutEnabled({})).toBe(false);
    expect(courageFundPaymentsReady({ STRIPE_SECRET_KEY: 'sk_test_123' })).toBe(false);
    expect(courageFundPaymentsReady({
      COURAGE_FUND_CHECKOUT_ENABLED: 'true',
      STRIPE_SECRET_KEY: 'sk_live_123',
    })).toBe(false);
    expect(courageFundPaymentsReady({
      COURAGE_FUND_CHECKOUT_ENABLED: 'true',
      STRIPE_SECRET_KEY: 'sk_test_123',
    })).toBe(true);
    expect(courageFundSettlementReady({ STRIPE_SECRET_KEY: 'sk_test_123' })).toBe(true);
    expect(courageFundSettlementReady({ STRIPE_SECRET_KEY: 'sk_live_123' })).toBe(false);
    expect(courageFundPaymentsReady({ STRIPE_SECRET_KEY: 'sk_test_123' })).toBe(false);
  });

  test('keeps signed webhook reconciliation available after new checkout is closed', async () => {
    const previousSecret = process.env.COURAGE_FUND_STRIPE_WEBHOOK_SECRET;
    const previousFlag = process.env.COURAGE_FUND_CHECKOUT_ENABLED;
    const previousKey = process.env.STRIPE_SECRET_KEY;
    process.env.COURAGE_FUND_STRIPE_WEBHOOK_SECRET = 'whsec_test_courage_fund';
    process.env.COURAGE_FUND_CHECKOUT_ENABLED = 'false';
    process.env.STRIPE_SECRET_KEY = 'sk_test_123';
    const rawBody = JSON.stringify({ id: 'evt_closed_checkout', type: 'customer.created', data: { object: {} } });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto.createHmac('sha256', 'whsec_test_courage_fund').update(`${timestamp}.${rawBody}`).digest('hex');
    const closed = await courageFundWebhook({
      httpMethod: 'POST',
      headers: { 'stripe-signature': `t=${timestamp},v1=${signature}` },
      body: rawBody,
    });
    expect(closed.statusCode).toBe(200);
    expect(JSON.parse(closed.body).outcome).toBe('ignored');
    if (previousSecret === undefined) delete process.env.COURAGE_FUND_STRIPE_WEBHOOK_SECRET;
    else process.env.COURAGE_FUND_STRIPE_WEBHOOK_SECRET = previousSecret;
    if (previousFlag === undefined) delete process.env.COURAGE_FUND_CHECKOUT_ENABLED;
    else process.env.COURAGE_FUND_CHECKOUT_ENABLED = previousFlag;
    if (previousKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = previousKey;
  });

  test('rejects invalid webhook signatures and unauthorized events', async () => {
    const previousSecret = process.env.COURAGE_FUND_STRIPE_WEBHOOK_SECRET;
    const previousFlag = process.env.COURAGE_FUND_CHECKOUT_ENABLED;
    const previousKey = process.env.STRIPE_SECRET_KEY;
    process.env.COURAGE_FUND_STRIPE_WEBHOOK_SECRET = 'whsec_test_courage_fund';
    process.env.COURAGE_FUND_CHECKOUT_ENABLED = 'true';
    process.env.STRIPE_SECRET_KEY = 'sk_test_123';
    const invalid = await courageFundWebhook({
      httpMethod: 'POST',
      headers: { 'stripe-signature': 't=1,v1=deadbeef' },
      body: JSON.stringify({ id: 'evt_bad', type: 'checkout.session.completed' }),
    });
    expect(invalid.statusCode).toBe(400);

    const rawBody = JSON.stringify({ id: 'evt_ignored', type: 'customer.created', data: { object: {} } });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto.createHmac('sha256', 'whsec_test_courage_fund').update(`${timestamp}.${rawBody}`).digest('hex');
    const ignored = await courageFundWebhook({
      httpMethod: 'POST',
      headers: { 'stripe-signature': `t=${timestamp},v1=${signature}` },
      body: rawBody,
    });
    expect(ignored.statusCode).toBe(200);
    expect(JSON.parse(ignored.body).outcome).toBe('ignored');

    if (previousSecret === undefined) delete process.env.COURAGE_FUND_STRIPE_WEBHOOK_SECRET;
    else process.env.COURAGE_FUND_STRIPE_WEBHOOK_SECRET = previousSecret;
    if (previousFlag === undefined) delete process.env.COURAGE_FUND_CHECKOUT_ENABLED;
    else process.env.COURAGE_FUND_CHECKOUT_ENABLED = previousFlag;
    if (previousKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = previousKey;
  });
});
