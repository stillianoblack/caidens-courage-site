const { hashRecipient } = require('../../../netlify/functions/_lib/engagementPreferences');
const { reviewHistoricalAudience, assertSessionPath } = require('../../../netlify/functions/_lib/historicalAudience');
const { handleAudience } = require('../../../netlify/functions/admin-stripe-purchaser-audience');

const PAPERBACK = 'plink_1TBplMA2XmlyqaL0G8HouDZg';

function session(partial) {
  return {
    id: partial.id,
    status: 'complete',
    payment_status: 'paid',
    livemode: true,
    payment_link: partial.paymentLink,
    customer_details: { email: partial.email },
    metadata: partial.metadata || {},
    payment_intent: { charges: { data: [{ refunded: false, disputed: false, amount_refunded: 0 }] } },
  };
}

describe('historical purchaser audience', () => {
  test('separates Stripe counts from registration and consent until those sources load', () => {
    const review = reviewHistoricalAudience({
      sessions: [
        session({ id: 'cs_1', paymentLink: PAPERBACK, email: 'adult@example.com' }),
        session({ id: 'cs_2', paymentLink: PAPERBACK, email: 'adult@example.com' }),
      ],
      complete: true,
    });
    expect(review).toMatchObject({
      status: 'refreshed',
      separateFromBookstore: true,
      imported: false,
      send: false,
      grantPremium: false,
      qualifyingOrders: 2,
      distinctAdults: 1,
      duplicateOrders: 1,
      registered: null,
      unregistered: null,
      explorerCandidates: null,
    });
    expect(review.consent).toEqual({ granted: null, unknown: null, denied: null, status: 'not_loaded' });
    expect(JSON.stringify(review)).not.toMatch(/@/);
  });

  test('matches registration and consent without returning an address', () => {
    const email = 'adult@example.com';
    const review = reviewHistoricalAudience({
      sessions: [session({ id: 'cs_1', paymentLink: PAPERBACK, email })],
      families: [{ role: 'adult', adultEmail: email }],
      familiesLoaded: true,
      preferences: [{ recipient_identifier: hashRecipient(email), marketing_consent: 'unknown' }],
      preferencesLoaded: true,
      complete: true,
    });
    expect(review.registered).toBe(1);
    expect(review.unregistered).toBe(0);
    expect(review.explorerCandidates).toBe(0);
    expect(review.consent).toEqual({ granted: 0, unknown: 1, denied: 0, status: 'matched' });
    expect(JSON.stringify(review)).not.toContain(email);
  });

  test('rejects an unauthenticated request before Stripe is read', async () => {
    let reads = 0;
    const response = await handleAudience({ httpMethod: 'GET' }, {
      requireAdmin: async () => ({ response: { statusCode: 401, body: '{"error":"Authentication required."}' } }),
      read: async () => {
        reads += 1;
        return { data: [] };
      },
    });
    expect(response.statusCode).toBe(401);
    expect(reads).toBe(0);
  });

  test('requires Super Admin and refuses a client-selected Payment Link', async () => {
    const denied = await handleAudience({ httpMethod: 'GET' }, {
      requireAdmin: async () => ({ admin: true }),
      resolveServerRole: () => null,
    });
    expect(denied.statusCode).toBe(403);
    const rejected = await handleAudience({
      httpMethod: 'GET',
      queryStringParameters: { paymentLinkId: 'plink_other' },
    }, {
      requireAdmin: async () => ({ admin: true }),
      resolveServerRole: () => 'super_admin',
    });
    expect(rejected.statusCode).toBe(400);
    expect(() => assertSessionPath('refunds')).toThrow('path_not_allowed');
    const response = await handleAudience({ httpMethod: 'GET' }, {
      requireAdmin: async () => ({ admin: true }),
      resolveServerRole: () => 'super_admin',
      collected: {
        complete: true,
        sessions: [session({ id: 'cs_1', paymentLink: PAPERBACK, email: 'adult@example.com' })],
      },
      families: { loaded: false, rows: [] },
      preferences: { loaded: false, rows: [] },
    });
    const body = JSON.parse(response.body);
    expect(response.statusCode).toBe(200);
    expect(body.qualifyingOrders).toBe(1);
    expect(body.registered).toBeNull();
    expect(body.send).toBe(false);
    expect(response.body).not.toMatch(/@/);
  });
});
