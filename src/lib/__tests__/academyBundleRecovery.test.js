const crypto = require('crypto');
const { handlePurchaseAccess, PUBLIC_MESSAGE } = require('../../../netlify/functions/academy-bundle-recovery');
const { createMemoryPurchaseStore } = require('../../../netlify/functions/_lib/academyPurchaseVerification');
const { RECOVERED_FOUNDERS_RESERVE_SESSION_ID } = require('../../../netlify/functions/_lib/activationPreviewGuard');

const ORIGIN = 'https://caidens-courage-staging.netlify.app';
const CODE = '12345678';
const START = new Date('2026-11-09T15:00:00.000Z');

function claim(overrides) {
  return {
    id: 'claim-hardcover',
    customer_email: 'parent@example.com',
    product_key: 'courage_adventure_bundle',
    duration_days: 90,
    claim_deadline_at: '2026-12-01T00:00:00.000Z',
    activated_at: null,
    checkout_session_id: 'cs_test_hardcover',
    purchase_verified_at: '2026-11-07T15:18:12.754Z',
    ...overrides,
  };
}

function order(sessionId, productKey, status = 'paid') {
  return { stripe_checkout_session_id: sessionId, product_key: productKey, status };
}

function harness() {
  const state = {
    origin: ORIGIN,
    claims: [claim()],
    orders: [order('cs_test_hardcover', 'courage_adventure_bundle')],
    sends: [],
    sendResult: { success: true },
  };
  const purchaseStore = createMemoryPurchaseStore();
  const bundleTokens = [];
  return {
    state,
    purchaseStore,
    bundleTokens,
    deps(extra = {}) {
      return {
        publicOrigin: state.origin,
        lookup: async () => ({
          claims: state.claims,
          ordersBySession: new Map(state.orders.map((item) => [item.stripe_checkout_session_id, item])),
        }),
        purchaseStore,
        bundleStore: {
          async insertActivationToken(token) {
            bundleTokens.push(token);
          },
        },
        mailer: {
          async send(input) {
            state.sends.push(input);
            if (state.sendResult instanceof Error) throw state.sendResult;
            return state.sendResult;
          },
        },
        now: START,
        code: CODE,
        handoffSecret: 'handoff-fixture-secret',
        env: { ACADEMY_CLAIM_CODE_KEY: 'unit-test-purchase-code-key' },
        ...extra,
      };
    },
  };
}

function post(tools, body = {}, extra) {
  return handlePurchaseAccess({
    httpMethod: 'POST',
    body: JSON.stringify({
      action: 'send',
      email: 'parent@example.com',
      bundle: 'hardcover',
      ...body,
    }),
  }, tools.deps(extra));
}

describe('academy purchase access', () => {
  let tools;

  beforeEach(() => {
    tools = harness();
  });

  test('emails one code for the only eligible claim and keeps it out of the response', async () => {
    const response = await post(tools);
    const body = JSON.parse(response.body);
    expect(response.statusCode).toBe(200);
    expect(body).toEqual({ message: PUBLIC_MESSAGE });
    expect(response.body).not.toContain(CODE);
    expect(response.body).not.toContain('claim-hardcover');
    expect(response.body).not.toContain('parent@example.com');
    expect(response.headers['Set-Cookie']).toBeUndefined();
    expect(tools.state.sends).toHaveLength(1);
    expect(tools.state.sends[0].code).toBe(CODE);
    expect(tools.state.sends[0].days).toBe(90);
    expect(tools.state.sends[0].claimUrl).toBeUndefined();
    expect(JSON.stringify(tools.purchaseStore.rows)).not.toContain(CODE);
    expect(tools.purchaseStore.rows[0].codeHash).toHaveLength(64);
    expect(tools.purchaseStore.rows[0].codeHash).not.toBe(crypto.createHash('sha256').update(CODE).digest('hex'));
    expect(JSON.stringify(tools.purchaseStore.rows[0])).not.toContain('unit-test-purchase-code-key');
    expect(tools.bundleTokens).toHaveLength(0);
  });

  test('uses the purchase date when several eligible claims share a bundle', async () => {
    tools.state.claims = [
      claim({ id: 'claim-early', checkout_session_id: 'cs_early', purchase_verified_at: '2026-11-01T18:00:00.000Z' }),
      claim({ id: 'claim-later', checkout_session_id: 'cs_later', purchase_verified_at: '2026-11-07T15:18:12.754Z' }),
    ];
    tools.state.orders = [
      order('cs_early', 'courage_adventure_bundle'),
      order('cs_later', 'courage_adventure_bundle'),
    ];

    const ambiguous = await post(tools);
    expect(ambiguous.statusCode).toBe(200);
    expect(tools.state.sends).toHaveLength(0);

    const selected = await post(tools, { purchaseDate: '2026-11-07' });
    expect(selected.statusCode).toBe(200);
    expect(tools.purchaseStore.rows.map((row) => row.claimId)).toEqual(['claim-later']);
    expect(selected.body).not.toContain('claim-later');
    expect(selected.body).not.toContain(CODE);
  });

  test('skips the locked older claim and codes the selected newer purchase', async () => {
    tools.state.claims = [
      claim({
        id: 'claim-locked',
        checkout_session_id: RECOVERED_FOUNDERS_RESERVE_SESSION_ID,
        purchase_verified_at: '2026-11-03T15:01:14.729Z',
      }),
      claim({ id: 'claim-new-hardcover', checkout_session_id: 'cs_new_hardcover' }),
      claim({
        id: 'claim-paperback',
        product_key: 'courage_adventure_paperback_bundle',
        duration_days: 30,
        checkout_session_id: 'cs_paperback',
        purchase_verified_at: '2026-11-07T15:19:59.906Z',
      }),
    ];
    tools.state.orders = [
      order(RECOVERED_FOUNDERS_RESERVE_SESSION_ID, 'courage_adventure_bundle'),
      order('cs_new_hardcover', 'courage_adventure_bundle'),
      order('cs_paperback', 'courage_adventure_paperback_bundle'),
    ];

    const hardcover = await post(tools, { bundle: 'hardcover' });
    const paperback = await post(tools, { bundle: 'paperback' }, { code: '87654321', now: new Date(START.getTime() + 61 * 1000) });
    expect(hardcover.statusCode).toBe(200);
    expect(paperback.statusCode).toBe(200);
    expect(tools.purchaseStore.rows.map((row) => row.claimId)).toEqual(['claim-new-hardcover', 'claim-paperback']);
    expect(tools.state.sends.map((message) => message.days)).toEqual([90, 30]);
    expect(tools.purchaseStore.rows.some((row) => row.claimId === 'claim-locked')).toBe(false);
    expect(hardcover.body).not.toContain(RECOVERED_FOUNDERS_RESERVE_SESSION_ID);
  });

  test('does not email a refunded, activated, unpaid, or expired claim', async () => {
    tools.state.orders = [order('cs_test_hardcover', 'courage_adventure_bundle', 'refunded')];
    const refunded = await post(tools);

    tools.state.orders = [order('cs_test_hardcover', 'courage_adventure_bundle', 'pending')];
    const unpaid = await post(tools);

    tools.state.orders = [order('cs_test_hardcover', 'courage_adventure_bundle')];
    tools.state.claims = [claim({ activated_at: '2026-11-07T16:00:00.000Z' })];
    const activated = await post(tools);

    tools.state.claims = [claim({ claim_deadline_at: '2026-10-01T00:00:00.000Z' })];
    const expired = await post(tools);

    expect([refunded, unpaid, activated, expired].map((response) => response.statusCode)).toEqual([200, 200, 200, 200]);
    expect(tools.state.sends).toHaveLength(0);
    expect(tools.purchaseStore.rows).toHaveLength(0);
    expect(JSON.parse(refunded.body)).toEqual({ message: PUBLIC_MESSAGE });
  });

  test('a valid code opens only the selected claim and sets a host-only cookie', async () => {
    tools.state.claims.push(claim({
      id: 'claim-paperback',
      product_key: 'courage_adventure_paperback_bundle',
      duration_days: 30,
      checkout_session_id: 'cs_paperback',
    }));
    tools.state.orders.push(order('cs_paperback', 'courage_adventure_paperback_bundle'));
    await post(tools, { bundle: 'paperback' }, { code: '11111111' });
    await post(tools, { bundle: 'hardcover' }, { code: CODE, now: new Date(START.getTime() + 61 * 1000) });

    const wrongBundle = await post(tools, { action: 'confirm', bundle: 'paperback', code: CODE });
    expect(JSON.parse(wrongBundle.body)).toEqual({ ok: false, message: 'That code is not valid.' });
    expect(wrongBundle.headers['Set-Cookie']).toBeUndefined();

    const confirmed = await post(tools, { action: 'confirm', bundle: 'hardcover', code: CODE });
    const body = JSON.parse(confirmed.body);
    expect(body).toEqual({
      ok: true,
      ready: true,
      days: 90,
      productKey: 'courage_adventure_bundle',
    });
    expect(confirmed.body).not.toContain(CODE);
    expect(confirmed.body).not.toContain('parent@example.com');
    expect(confirmed.body).not.toContain('claim-hardcover');
    expect(confirmed.headers['Set-Cookie']).toContain('HttpOnly');
    expect(confirmed.headers['Set-Cookie']).not.toMatch(/Domain=/i);
    expect(confirmed.headers['Set-Cookie']).not.toContain(CODE);
    expect(tools.bundleTokens.map((token) => token.claimId)).toEqual(['claim-hardcover']);
    expect(JSON.stringify(tools.bundleTokens)).not.toContain('handoff-fixture-secret');
  });

  test('rejects an incorrect, expired, or reused code without a cookie', async () => {
    await post(tools);
    const incorrect = await post(tools, { action: 'confirm', code: '00000000' });
    expect(JSON.parse(incorrect.body).ok).toBe(false);
    expect(incorrect.headers['Set-Cookie']).toBeUndefined();
    expect(tools.purchaseStore.rows[0].attemptCount).toBe(1);
    expect(incorrect.body).not.toContain(CODE);

    const expired = await post(tools, { action: 'confirm', code: CODE }, { now: new Date(START.getTime() + 11 * 60 * 1000) });
    expect(JSON.parse(expired.body)).toEqual({ ok: false, message: 'That code is not valid.' });
    expect(expired.headers['Set-Cookie']).toBeUndefined();
    expect(tools.bundleTokens).toHaveLength(0);

    await post(tools, {}, { code: '22222222', now: new Date(START.getTime() + 61 * 1000) });
    const first = await post(tools, { action: 'confirm', code: '22222222' }, { now: new Date(START.getTime() + 62 * 1000) });
    const reused = await post(tools, { action: 'confirm', code: '22222222' }, { now: new Date(START.getTime() + 63 * 1000) });
    expect(JSON.parse(first.body).ready).toBe(true);
    expect(JSON.parse(reused.body).ok).toBe(false);
    expect(reused.headers['Set-Cookie']).toBeUndefined();
    expect(tools.bundleTokens).toHaveLength(1);
  });

  test('stops after five incorrect attempts', async () => {
    await post(tools);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await post(tools, { action: 'confirm', code: '00000000' }, {
        now: new Date(START.getTime() + attempt * 1000),
      });
      expect(JSON.parse(response.body).ok).toBe(false);
      expect(response.headers['Set-Cookie']).toBeUndefined();
    }
    const exhausted = await post(tools, { action: 'confirm', code: CODE }, { now: new Date(START.getTime() + 10 * 1000) });
    expect(JSON.parse(exhausted.body).ok).toBe(false);
    expect(tools.bundleTokens).toHaveLength(0);
    expect(tools.purchaseStore.rows[0].consumedAt).toBeTruthy();
  });

  test('rate limits resends and keeps the open code', async () => {
    await post(tools);
    const cooled = await post(tools, {}, { now: new Date(START.getTime() + 10 * 1000), code: '99999999' });
    expect(tools.state.sends).toHaveLength(1);
    expect(JSON.parse(cooled.body)).toEqual({ message: PUBLIC_MESSAGE });
    expect(tools.purchaseStore.rows.filter((row) => !row.consumedAt)).toHaveLength(1);

    await post(tools, {}, { now: new Date(START.getTime() + 61 * 1000), code: '22222222' });
    await post(tools, {}, { now: new Date(START.getTime() + 122 * 1000), code: '33333333' });
    const limited = await post(tools, {}, { now: new Date(START.getTime() + 183 * 1000), code: '44444444' });
    expect(tools.state.sends.map((message) => message.code)).toEqual([CODE, '22222222', '33333333']);
    expect(JSON.parse(limited.body)).toEqual({ message: PUBLIC_MESSAGE });
    expect(tools.purchaseStore.rows).toHaveLength(3);
  });

  test('revokes the code when email delivery fails and sets no cookie', async () => {
    tools.state.sendResult = { success: false };
    const response = await post(tools);
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ message: PUBLIC_MESSAGE });
    expect(response.headers['Set-Cookie']).toBeUndefined();
    expect(tools.purchaseStore.rows[0].consumedAt).toBeTruthy();
    const confirm = await post(tools, { action: 'confirm', code: CODE });
    expect(JSON.parse(confirm.body).ok).toBe(false);
    expect(confirm.headers['Set-Cookie']).toBeUndefined();
  });

  test('fails closed when verification storage is unavailable', async () => {
    tools.purchaseStore.issue = async () => {
      throw new Error('verification_unavailable');
    };
    const response = await post(tools);
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ message: PUBLIC_MESSAGE });
    expect(tools.state.sends).toHaveLength(0);
    expect(response.headers['Set-Cookie']).toBeUndefined();
  });

  test('ignores a caller-supplied origin and refuses an unapproved host', async () => {
    const ignored = await post(tools, { origin: 'https://caidenscourage.com' });
    expect(ignored.statusCode).toBe(200);
    expect(tools.state.sends).toHaveLength(1);
    expect(JSON.stringify(tools.state.sends[0])).not.toContain('caidenscourage.com');

    tools.state.origin = 'https://caidenscourage.com';
    tools.state.sends = [];
    const production = await post(tools);
    expect(production.statusCode).toBe(503);
    expect(tools.state.sends).toHaveLength(0);
    expect(production.body).not.toContain('claim-hardcover');
  });

  test('does not issue a code when the server hash key is missing', async () => {
    const response = await post(tools, {}, { env: { ACADEMY_CLAIM_CODE_KEY: '' } });
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ message: PUBLIC_MESSAGE });
    expect(tools.state.sends).toHaveLength(0);
    expect(tools.purchaseStore.rows).toHaveLength(0);
    expect(response.body).not.toContain(CODE);
  });

  test('a missing service client acknowledges the request and sends nothing', async () => {
    const response = await handlePurchaseAccess({
      httpMethod: 'POST',
      body: JSON.stringify({ email: 'parent@example.com', bundle: 'hardcover' }),
    }, { publicOrigin: ORIGIN, env: {} });
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ message: PUBLIC_MESSAGE });
  });
});
