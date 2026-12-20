const {
  collectStripePages,
  preparedCoverage,
  summarizeStripeSessions,
} = require('../purchaserCoverage');

const LINKS = {
  paperback: 'plink_1TBplMA2XmlyqaL0G8HouDZg',
  hardcover: 'plink_1UXW0UA2XmlyqaL0yhJDiYTJ',
  adventure: 'plink_1UafAHA2XmlyqaL0EozR5FtQ',
  signature: 'plink_1UXVupA2XmlyqaL0ysa1k3kC',
};

function session(partial) {
  return {
    id: partial.id,
    status: 'complete',
    payment_status: 'paid',
    livemode: true,
    payment_link: partial.paymentLink,
    customer_details: { email: partial.email },
    metadata: partial.metadata || {},
    payment_intent: { charges: { data: [{ refunded: partial.refunded === true, disputed: partial.disputed === true, amount_refunded: partial.refunded ? 100 : 0 }] } },
  };
}

describe('historical purchaser coverage', () => {
  test('deduplicates one adult, excludes refunds and disputes, and keeps school orders separate', () => {
    const summary = summarizeStripeSessions([
      session({ id: 'cs_1', paymentLink: LINKS.paperback, email: 'Parent@Example.com' }),
      session({ id: 'cs_1', paymentLink: LINKS.paperback, email: 'parent@example.com' }),
      session({ id: 'cs_2', paymentLink: LINKS.hardcover, email: 'parent@example.com' }),
      session({ id: 'cs_3', paymentLink: LINKS.paperback, email: 'refund@example.com', refunded: true }),
      session({ id: 'cs_4', paymentLink: LINKS.adventure, email: 'dispute@example.com', disputed: true }),
      session({ id: 'cs_5', paymentLink: LINKS.signature, email: 'school@example.com', metadata: { purchaser_type: 'school' } }),
      session({ id: 'cs_6', paymentLink: LINKS.adventure, email: 'family@example.com' }),
      session({ id: 'cs_7', paymentLink: 'plink_other', email: 'other@example.com' }),
      session({ id: 'cs_8', paymentLink: LINKS.paperback, email: '' }),
    ], [
      { role: 'adult', adultEmail: 'parent@example.com' },
      { role: 'child', adultEmail: 'child@example.com', childAccount: true },
    ], [
      { checkout_session_id: 'cs_6', activated_at: null },
    ]);
    expect(summary).toMatchObject({
      qualifyingOrders: 4,
      distinctAdults: 3,
      registered: 1,
      unregistered: 1,
      explorerCandidates: 0,
      bundleUnredeemed: 1,
      refunded: 1,
      disputed: 1,
      missingEmail: 1,
      institutionalAdults: 1,
      grantPremium: false,
      send: false,
    });
    expect(summary.products.paperback).toBe(1);
    expect(summary.products.hardcover).toBe(1);
    expect(JSON.stringify(summary)).not.toMatch(/@/);
  });

  test('keeps a partial refund distinct from a full refund', () => {
    const summary = summarizeStripeSessions([
      session({ id: 'cs_partial', paymentLink: LINKS.paperback, email: 'partial@example.com' }),
    ].map((item) => ({
      ...item,
      amount_total: 3000,
      payment_intent: { charges: { data: [{ refunded: false, disputed: false, amount: 3000, amount_refunded: 500 }] } },
    })));
    expect(summary.refunded).toBe(0);
    expect(summary.qualifyingOrders).toBe(1);
    expect(summary.explorerCandidates).toBe(1);
  });

  test('does not treat an unregistered paperback buyer as a premium grant', () => {
    const summary = summarizeStripeSessions([
      session({ id: 'cs_book', paymentLink: LINKS.paperback, email: 'new@example.com' }),
    ]);
    expect(summary.explorerCandidates).toBe(1);
    expect(summary.grantPremium).toBe(false);
    expect(summary.send).toBe(false);
  });

  test('stops Stripe paging on a repeated cursor and reports incomplete coverage', async () => {
    const calls = [];
    const collected = await collectStripePages(async ({ startingAfter, limit }) => {
      calls.push({ startingAfter, limit });
      if (!startingAfter) {
        return { data: [{ id: 'cs_page' }], has_more: true };
      }
      return { data: [{ id: 'cs_page' }], has_more: true };
    });
    expect(calls[0]).toEqual({ startingAfter: null, limit: 100 });
    expect(collected.complete).toBe(false);
    expect(collected.sessions).toEqual([{ id: 'cs_page' }]);
  });

  test('pages through Stripe results without writing or calling a mailer', async () => {
    const pages = [
      { data: Array.from({ length: 100 }, (_, index) => ({ id: `cs_${index}` })), has_more: true },
      { data: [{ id: 'cs_last' }], has_more: false },
    ];
    const collected = await collectStripePages(async () => pages.shift());
    expect(collected.complete).toBe(true);
    expect(collected.sessions).toHaveLength(101);
    expect(collected.pages).toBe(2);
  });

  test('labels database completeness separately from missing historical sources', () => {
    const coverage = preparedCoverage({
      completeness: 'complete',
      refreshedAt: '2026-11-17T21:10:41.473Z',
      counts: { purchasers: 0 },
    });
    expect(coverage.databaseQuery).toBe('complete');
    expect(coverage.historicalSalesCoverage).toBe('incomplete');
    expect(coverage.sources.map((source) => source.status)).toEqual(['queried', 'unavailable', 'unavailable']);
    expect(coverage.institutional).toBeNull();
    expect(coverage.grantPremium).toBe(false);
    expect(JSON.stringify(coverage)).not.toMatch(/@/);
  });
});
