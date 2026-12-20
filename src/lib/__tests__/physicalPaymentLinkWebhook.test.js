const {
  APPROVED_PHYSICAL_PAYMENT_LINKS,
  createMemoryBookstoreStore,
  processBookstoreWebhookEvent,
} = require('../../../netlify/functions/_lib/bookstoreDelivery');

const PAPERBACK_LINK = 'plink_1TBplMA2XmlyqaL0G8HouDZg';

function physicalSession(overrides = {}) {
  return {
    id: 'cs_phys_paperback',
    object: 'checkout.session',
    payment_status: 'paid',
    amount_subtotal: 3000,
    amount_total: 4000,
    currency: 'usd',
    payment_link: PAPERBACK_LINK,
    payment_intent: 'pi_phys_1',
    customer_details: { email: 'Buyer@Example.com' },
    shipping_cost: { amount_total: 1000 },
    total_details: { amount_shipping: 1000, amount_tax: 0 },
    metadata: {},
    ...overrides,
  };
}

function stripeDouble(overrides = {}) {
  return {
    async retrieveCheckoutSession(sessionId) {
      if (overrides.sessionError) throw overrides.sessionError;
      return overrides.session || physicalSession({ id: sessionId });
    },
    async retrieveCheckoutProof() {
      if (overrides.proofError) throw overrides.proofError;
      return {
        lineItems: [
          {
            quantity: overrides.quantity ?? 1,
            amount_subtotal: overrides.lineAmount ?? 3000,
            currency: 'usd',
            price: {
              id: overrides.priceId ?? 'price_paperback',
              unit_amount: overrides.unitAmount ?? 3000,
              currency: 'usd',
              active: true,
            },
          },
        ],
        chargeId: overrides.chargeId || 'ch_phys_1',
      };
    },
    async retrieveCharge() {
      return overrides.charge || {
        id: 'ch_phys_1',
        payment_intent: 'pi_phys_1',
        amount_refunded: 4000,
        refunded: true,
        currency: 'usd',
      };
    },
  };
}

function physicalEvent(store, extras = {}) {
  return processBookstoreWebhookEvent({
    event: {
      id: extras.id || 'evt_phys_paid',
      type: extras.type || 'checkout.session.completed',
      data: { object: extras.session || physicalSession() },
    },
    store,
    stripe: extras.stripe || stripeDouble(),
    origin: 'https://caidenvale.com',
  });
}

describe('physical Payment Link bookstore webhook', () => {
  test('records a paid approved paperback Payment Link once and ignores a replayed event', async () => {
    const store = createMemoryBookstoreStore();
    const first = await physicalEvent(store);
    expect(first).toMatchObject({ outcome: 'recorded', granted: false });
    expect(store.orders.get('cs_phys_paperback')).toMatchObject({
      productKey: 'paperback',
      amountCents: 4000,
      status: 'paid',
      customerEmail: 'buyer@example.com',
      stripePaymentIntentId: 'pi_phys_1',
      stripeChargeId: 'ch_phys_1',
    });
    expect(store.entitlements).toHaveLength(0);

    const duplicate = await physicalEvent(store);
    expect(duplicate.outcome).toBe('duplicate');
    expect([...store.orders.values()]).toHaveLength(1);
  });

  test('does not create a second order for a legitimate historical paid purchase', async () => {
    const store = createMemoryBookstoreStore();
    await store.saveOrder({
      productKey: 'paperback',
      productTitleSnapshot: 'Paperback Edition',
      amountCents: 4000,
      currency: 'usd',
      customerEmail: 'buyer@example.com',
      stripeCheckoutSessionId: 'cs_phys_paperback',
      stripePaymentIntentId: 'pi_phys_1',
      stripeChargeId: 'ch_phys_1',
      status: 'paid',
    });
    const result = await physicalEvent(store, { id: 'evt_hist_replay' });
    expect(result.outcome).toBe('already_recorded');
    expect([...store.orders.values()]).toHaveLength(1);
    expect(store.orders.get('cs_phys_paperback').status).toBe('paid');
  });

  test('records a delayed payment only after Stripe reports the session paid', async () => {
    const store = createMemoryBookstoreStore();
    const unpaid = await physicalEvent(store, {
      id: 'evt_phys_unpaid',
      session: physicalSession({ payment_status: 'unpaid' }),
      stripe: stripeDouble({ session: physicalSession({ payment_status: 'unpaid' }) }),
    });
    expect(unpaid).toMatchObject({ outcome: 'unpaid', granted: false });
    expect(store.orders.get('cs_phys_paperback').status).toBe('failed');

    const paid = await physicalEvent(store, {
      id: 'evt_phys_async',
      type: 'checkout.session.async_payment_succeeded',
    });
    expect(paid.outcome).toBe('recorded');
    expect(store.orders.get('cs_phys_paperback').status).toBe('paid');
    expect([...store.orders.values()]).toHaveLength(1);
  });

  test('rejects the wrong product amount, unknown links, and reserved historical links', async () => {
    const store = createMemoryBookstoreStore();
    const wrongAmount = await physicalEvent(store, {
      id: 'evt_wrong_amount',
      stripe: stripeDouble({ unitAmount: 2999, lineAmount: 2999 }),
    });
    expect(wrongAmount.outcome).toBe('price_amount_mismatch');
    expect(store.orders.size).toBe(0);

    const unknown = await physicalEvent(store, {
      id: 'evt_unknown_link',
      session: physicalSession({ payment_link: 'plink_unknown' }),
      stripe: stripeDouble({ session: physicalSession({ payment_link: 'plink_unknown' }) }),
    });
    expect(unknown.outcome).toBe('ignored_unrelated');

    const reserved = await physicalEvent(store, {
      id: 'evt_reserved_link',
      session: physicalSession({ payment_link: '4gMaEW3DVcWkdAHebS3Ru07' }),
      stripe: stripeDouble({ session: physicalSession({ payment_link: '4gMaEW3DVcWkdAHebS3Ru07' }) }),
    });
    expect(reserved.outcome).toBe('ignored_unrelated');
  });

  test('reconciles a full refund against the recorded physical order', async () => {
    const store = createMemoryBookstoreStore();
    await physicalEvent(store);
    const refund = await processBookstoreWebhookEvent({
      event: {
        id: 'evt_phys_refund',
        type: 'charge.refunded',
        data: { object: { id: 'ch_phys_1', object: 'charge', payment_intent: 'pi_phys_1' } },
      },
      store,
      stripe: stripeDouble(),
    });
    expect(refund).toMatchObject({ outcome: 'full_refund', granted: false, revoked: true });
    expect(store.orders.get('cs_phys_paperback')).toMatchObject({
      status: 'refunded',
      refundedAmountCents: 4000,
    });
  });

  test('keeps the approved Payment Link catalog identity used by the live bookstore', () => {
    expect(APPROVED_PHYSICAL_PAYMENT_LINKS[PAPERBACK_LINK]).toMatchObject({
      productKey: 'paperback',
      amountCents: 3000,
    });
    expect(APPROVED_PHYSICAL_PAYMENT_LINKS.plink_1UXW0UA2XmlyqaL0yhJDiYTJ).toMatchObject({
      productKey: 'hardcover',
      amountCents: 4999,
    });
    expect(APPROVED_PHYSICAL_PAYMENT_LINKS.plink_1UafAHA2XmlyqaL0EozR5FtQ).toMatchObject({
      productKey: 'courage_adventure_paperback_bundle',
      amountCents: 5999,
    });
    expect(APPROVED_PHYSICAL_PAYMENT_LINKS.plink_1UXVupA2XmlyqaL0ysa1k3kC).toMatchObject({
      productKey: 'courage_adventure_bundle',
      amountCents: 7599,
    });
    expect(Object.keys(APPROVED_PHYSICAL_PAYMENT_LINKS)).toHaveLength(4);
  });

  test('does not duplicate a legitimate historical bundle purchase', async () => {
    const store = createMemoryBookstoreStore();
    await store.saveOrder({
      productKey: 'courage_adventure_bundle',
      productTitleSnapshot: 'Signature Reserve Hardcover Bundle',
      amountCents: 8599,
      currency: 'usd',
      customerEmail: 'buyer@example.com',
      stripeCheckoutSessionId: 'cs_hist_bundle',
      stripePaymentIntentId: 'pi_hist_bundle',
      stripeChargeId: 'ch_hist_bundle',
      status: 'paid',
    });
    const session = physicalSession({
      id: 'cs_hist_bundle',
      payment_link: 'plink_1UXVupA2XmlyqaL0ysa1k3kC',
      payment_intent: 'pi_hist_bundle',
      amount_subtotal: 7599,
      amount_total: 8599,
    });
    const result = await physicalEvent(store, {
      id: 'evt_hist_bundle',
      session,
      stripe: stripeDouble({
        session,
        unitAmount: 7599,
        lineAmount: 7599,
        chargeId: 'ch_hist_bundle',
      }),
    });
    expect(result.outcome).toBe('already_recorded');
    expect([...store.orders.values()]).toHaveLength(1);
    expect(store.orders.get('cs_hist_bundle')).toMatchObject({
      productKey: 'courage_adventure_bundle',
      amountCents: 8599,
      status: 'paid',
    });
  });

  test('records a paid order when Stripe proof omits a charge id', async () => {
    const store = createMemoryBookstoreStore();
    const session = physicalSession({
      payment_intent: { id: 'pi_phys_1', latest_charge: 'ch_phys_1' },
    });
    const result = await physicalEvent(store, {
      id: 'evt_phys_no_proof_charge',
      session,
      stripe: {
        ...stripeDouble({ session }),
        async retrieveCheckoutProof() {
          return {
            lineItems: [
              {
                quantity: 1,
                amount_subtotal: 3000,
                currency: 'usd',
                price: { id: 'price_paperback', unit_amount: 3000, currency: 'usd', active: true },
              },
            ],
          };
        },
      },
    });
    expect(result.outcome).toBe('recorded');
    expect(store.orders.get('cs_phys_paperback').stripeChargeId).toBe('ch_phys_1');
  });
});
