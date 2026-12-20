const {
  approveCampaign,
  buildEngagementPreview,
  engagementReport,
  executeEngagementSend,
  inQuietHours,
  planEngagement,
  planKitWrite,
  prepareCampaign,
  renderTemplate,
} = require('../engagementEngine');
const { handleEngagement } = require('../../../netlify/functions/admin-engagement');
const { readEngagementSnapshot, readOnlyClient } = require('../engagementSnapshot');
const readOnlyEngine = require('../../../netlify/functions/_lib/engagementReadonly');

const NOW = new Date('2026-11-17T18:00:00Z');

function order(partial) {
  return { status: 'paid', createdAt: '2026-10-01T00:00:00Z', ...partial };
}

function plan(snapshot, env = {}, now = NOW) {
  return planEngagement(snapshot, env, now);
}

describe('engagement reconciliation', () => {
  test('offers paperback and hardcover purchasers a free Explorer invitation only', () => {
    const result = plan({
      orders: [
        order({ purchaserEmail: 'paper@example.com', productKey: 'paperback' }),
        order({ purchaserEmail: 'hard@example.com', productKey: 'hardcover' }),
      ],
    });
    expect(result.segments.bookUnregistered).toEqual([
      expect.objectContaining({ email: 'paper@example.com', premiumDays: 0 }),
      expect.objectContaining({ email: 'hard@example.com', premiumDays: 0 }),
    ]);
    result.reviews.forEach((item) => {
      expect(item.grantPremium).toBe(false);
      expect(item.premiumDays).toBe(0);
      expect(item.send).toBe(false);
      expect(item.reason).toBe('historical_preview');
    });
  });

  test('keeps Adventure and Signature on the existing claim flow', () => {
    const result = plan({
      orders: [
        order({
          purchaserEmail: 'adventure@example.com',
          productKey: 'courage_adventure_paperback_bundle',
          invitationSentAt: '2026-10-01T00:10:00Z',
        }),
        order({
          purchaserEmail: 'signature@example.com',
          productKey: 'courage_adventure_bundle',
          invitationSentAt: '2026-10-01T00:10:00Z',
        }),
      ],
    });
    expect(result.segments.bundleUnredeemed.map((item) => item.premiumDays)).toEqual([30, 90]);
    result.reviews.forEach((item) => {
      expect(item.reason).toBe('reuse_existing_claim');
      expect(item.send).toBe(false);
      expect(item.grantPremium).toBe(false);
    });
  });

  test('does not create a second Explorer invitation for a duplicate order', () => {
    const result = plan({
      orders: [
        order({ purchaserEmail: 'paper@example.com', productKey: 'paperback' }),
        order({ purchaserEmail: 'paper@example.com', productKey: 'hardcover', createdAt: '2026-10-02T00:00:00Z' }),
      ],
    });
    expect(result.segments.bookUnregistered).toHaveLength(1);
    expect(result.reviews.map((item) => item.reason)).toEqual(['historical_preview', 'duplicate_order']);
  });

  test('does not invite an adult who already has an Academy family', () => {
    const result = plan({
      orders: [order({ purchaserEmail: 'parent@example.com', productKey: 'paperback' })],
      families: [{ id: 'family-1', role: 'adult', adultEmail: 'parent@example.com', registeredAt: '2026-11-01T00:00:00Z' }],
    });
    expect(result.segments.bookUnregistered).toHaveLength(0);
    expect(result.reviews[0].reason).toBe('already_registered');
  });

  test('suppresses a family after learning activity resumes', () => {
    const result = plan({
      families: [{ id: 'family-1', role: 'adult', adultEmail: 'parent@example.com', registeredAt: '2026-10-01T00:00:00Z', marketingConsent: true }],
      activities: [
        { familyId: 'family-1', completedAt: '2026-11-01T00:00:00Z', kind: 'adventure' },
        { familyId: 'family-1', completedAt: '2026-11-17T17:00:00Z', kind: 'adventure' },
      ],
    });
    expect(result.segments.inactiveSevenDays).toHaveLength(0);
    expect(result.counts.activeSevenDays).toBe(1);
  });

  test('requires consent and blocks unsubscribed adults and children', () => {
    const result = plan({
      families: [
        { id: 'quiet', role: 'adult', adultEmail: 'quiet@example.com', registeredAt: '2026-11-01T00:00:00Z', marketingConsent: false },
        { id: 'stopped', role: 'adult', adultEmail: 'stopped@example.com', registeredAt: '2026-10-01T00:00:00Z', marketingConsent: true, unsubscribedAt: '2026-11-01T00:00:00Z' },
        { id: 'child-1', role: 'child', adultEmail: 'child@example.com', childAccount: true },
      ],
      activities: [{ familyId: 'stopped', completedAt: '2026-11-01T00:00:00Z', kind: 'adventure' }],
    });
    expect(result.reviews.map((item) => item.reason)).toEqual([
      'consent_required',
      'unsubscribed',
      'unsubscribed',
      'child_recipient',
    ]);
    expect(result.reviews.every((item) => item.send === false)).toBe(true);
  });

  test('suppresses refunded and disputed orders without premium access', () => {
    const result = plan({
      orders: [
        order({ purchaserEmail: 'refund@example.com', productKey: 'paperback', status: 'refunded', refunded: true }),
        order({ purchaserEmail: 'dispute@example.com', productKey: 'courage_adventure_bundle', status: 'disputed', disputed: true }),
      ],
    });
    expect(result.segments.bookUnregistered).toHaveLength(0);
    expect(result.segments.bundleUnredeemed).toHaveLength(0);
    expect(result.reviews.map((item) => item.reason)).toEqual(['refunded', 'disputed']);
    expect(result.reviews.every((item) => item.grantPremium === false)).toBe(true);
  });

  test('sends the first-adventure celebration once', () => {
    const family = { id: 'family-1', role: 'adult', adultEmail: 'parent@example.com', registeredAt: '2026-10-01T00:00:00Z', marketingConsent: true };
    const activity = [{ familyId: 'family-1', completedAt: '2026-11-10T00:00:00Z', kind: 'adventure' }];
    const first = plan({ families: [family], activities: activity });
    const celebration = first.reviews.find((item) => item.journey === 'first_adventure');
    expect(celebration.reason).toBe('emails_disabled');
    const second = plan({
      families: [family],
      activities: activity,
      deliveries: [{ email: 'parent@example.com', eventKey: celebration.audit.eventKey, status: 'sent', essential: false, classification: 'marketing', sentAt: '2026-11-16T00:00:00Z' }],
    });
    expect(second.reviews.find((item) => item.journey === 'first_adventure').reason).toBe('duplicate');
  });

  test('holds nonessential mail during quiet hours and after two sends', () => {
    const family = { id: 'family-1', role: 'adult', adultEmail: 'parent@example.com', registeredAt: '2026-10-01T00:00:00Z', marketingConsent: true };
    const night = plan(
      { families: [family], activities: [{ familyId: 'family-1', completedAt: '2026-11-01T00:00:00Z', kind: 'adventure' }] },
      { ENGAGEMENT_EMAILS_ENABLED: 'true' },
      new Date('2026-11-18T06:30:00Z'),
    );
    expect(inQuietHours(new Date('2026-11-18T06:30:00Z'))).toBe(true);
    expect(night.reviews.find((item) => item.journey === 'inactive_seven_days').reason).toBe('quiet_hours');
    const capped = plan({
      families: [{ ...family, registeredAt: '2026-11-01T00:00:00Z' }],
      deliveries: [0, 1].map((index) => ({
        email: 'parent@example.com',
        eventKey: `earlier:${index}`,
        status: 'sent',
        essential: false,
        classification: 'marketing',
        sentAt: '2026-11-16T18:00:00Z',
      })),
    });
    expect(capped.reviews.find((item) => item.journey === 'registered_not_started').reason).toBe('frequency_cap');
  });
});

describe('campaign draft', () => {
  test('keeps unknown-consent paperback buyers out of the draft and records why', () => {
    const result = plan({
      orders: [
        order({ purchaserEmail: 'paper@example.com', productKey: 'paperback' }),
        order({ purchaserEmail: 'paper@example.com', productKey: 'hardcover', createdAt: '2026-10-02T00:00:00Z' }),
        order({ purchaserEmail: 'refund@example.com', productKey: 'paperback', status: 'refunded', refunded: true }),
        order({ purchaserEmail: 'ready@example.com', productKey: 'paperback', marketingConsent: true, consentStatus: 'granted' }),
        order({ purchaserEmail: 'parent@example.com', productKey: 'paperback' }),
      ],
      families: [{ id: 'family-1', role: 'adult', adultEmail: 'parent@example.com', marketingConsent: true, consentStatus: 'granted' }],
    });
    const draft = prepareCampaign(result, 'book_purchase');
    expect(draft.status).toBe('draft');
    expect(draft.send).toBe(false);
    expect(draft.grantPremium).toBe(false);
    expect(draft.recipientCount).toBe(1);
    expect(draft.templateId).toBe('explorer_invitation');
    expect(draft.ctaUrl).toBe('https://caidenscourage.com/pilot-program-signup?entry=free-explorer');
    expect(draft.title).toBe('Your Caiden\'s Courage Adventure Continues');
    expect(draft.suppressed).toMatchObject({ duplicate_order: 1, refunded: 1, already_registered: 1, consent_unknown: 1 });
    const second = prepareCampaign(result, 'book_purchase');
    expect(second.snapshotId).toBe(draft.snapshotId);
    expect(prepareCampaign(result, 'bundle_purchase').recipientCount).toBe(0);
  });

  test('suppresses a historical paperback buyer whose consent is unknown', () => {
    const result = plan({
      orders: [order({ purchaserEmail: 'paper@example.com', productKey: 'paperback' })],
    });
    const draft = prepareCampaign(result, 'book_purchase');
    expect(draft.recipientCount).toBe(0);
    expect(draft.templateId).toBeNull();
    expect(draft.suppressed.consent_unknown).toBe(1);
    expect(result.reviews[0].reason).toBe('historical_preview');
    expect(result.reviews[0].send).toBe(false);
    expect(result.reviews[0].grantPremium).toBe(false);
  });
});

describe('engagement delivery safety', () => {
  test('does not call the mailer or Kit while the flags are off', () => {
    const mailer = { send: jest.fn() };
    const preview = buildEngagementPreview(NOW);
    preview.reviews.forEach((review) => {
      const result = executeEngagementSend(review, {}, mailer);
      expect(result.mailerCalled).toBe(false);
      expect(result.grantPremium).toBe(false);
    });
    expect(mailer.send).not.toHaveBeenCalled();
    expect(planKitWrite({}).write).toBe(false);
    expect(preview.sendsEnabled).toBe(false);
    expect(preview.historicalCampaignsEnabled).toBe(false);
  });

  test('renders adult templates without promising premium access to book buyers', () => {
    const explorer = renderTemplate('explorer_invitation');
    const reminder = renderTemplate('bundle_claim_reminder');
    expect(explorer.subject).toBe('Your Caiden\'s Courage Adventure Continues');
    expect(explorer.text).toMatch(/does not include premium/i);
    expect(explorer.ctaLabel).toBe('Create Your Free Explorer Account');
    expect(explorer.ctaUrl).toBe('https://caidenscourage.com/pilot-program-signup?entry=free-explorer');
    expect(explorer.text).toContain('This preview has no working link');
    expect(explorer.text).not.toContain('token=');
    expect(explorer.html).toContain('lang="en"');
    expect(reminder.text).toMatch(/does not create a second invitation/i);
    expect(renderTemplate('first_adventure_waiting').text).toContain('signed unsubscribe link');
    expect(renderTemplate('flame_still_burning').ctaUrl).toBe('https://caidenscourage.com/family-hub');
    expect(renderTemplate('celebrate_first_adventure').text).not.toMatch(/score|diagnosis|grade/i);
  });
});

describe('historical cutoff and reconciliation', () => {
  test('keeps orders before the cutoff as preview-only', () => {
    const env = { ENGAGEMENT_NEW_EVENT_CUTOFF: '2026-11-17T18:00:00Z' };
    const result = plan({
      orders: [
        order({ purchaserEmail: 'old@example.com', productKey: 'paperback', createdAt: '2026-11-01T00:00:00Z' }),
        order({ purchaserEmail: 'new@example.com', productKey: 'hardcover', createdAt: '2026-11-17T19:00:00Z' }),
      ],
    }, env);
    expect(result.reviews.find((item) => item.email === 'old@example.com').reason).toBe('historical_preview');
    expect(result.reviews.find((item) => item.email === 'new@example.com').historical).toBe(false);
    expect(result.reviews.find((item) => item.email === 'new@example.com').reason).toBe('consent_unknown');
    expect(result.reviews.every((item) => item.grantPremium === false)).toBe(true);
  });

  test('does not treat unknown activity as zero activity', () => {
    const result = plan({
      families: [{
        id: 'family-1',
        role: 'adult',
        adultEmail: 'parent@example.com',
        registeredAt: '2026-10-01T00:00:00Z',
        activityKnown: false,
        consentStatus: 'unknown',
      }],
    });
    expect(result.segments.notStarted).toHaveLength(0);
    expect(result.segments.inactiveSevenDays).toHaveLength(0);
    expect(result.reviews[0].reason).toBe('activity_unknown');
  });

  test('reports historical purchasers separately from purchases after the cutoff', () => {
    const snapshot = {
      ordersComplete: true,
      familiesComplete: true,
      claimsComplete: true,
      activityKnown: true,
      orders: [
        order({ purchaserEmail: 'old@example.com', productKey: 'paperback', createdAt: '2026-11-01T00:00:00Z' }),
        order({ purchaserEmail: 'old@example.com', productKey: 'hardcover', createdAt: '2026-11-02T00:00:00Z' }),
        order({ purchaserEmail: 'new@example.com', productKey: 'paperback', createdAt: '2026-11-17T19:00:00Z' }),
      ],
      families: [],
      activities: [],
    };
    const open = engagementReport(snapshot, {}, NOW);
    expect(open.counts.purchasers).toBe(2);
    expect(open.counts.historicalPurchasers).toBe(2);
    expect(open.counts.newPurchasers).toBeNull();
    expect(open.limitations).toContain('historical_cutoff_unset');
    const split = engagementReport(snapshot, { ENGAGEMENT_NEW_EVENT_CUTOFF: '2026-11-17T18:00:00Z' }, NOW);
    expect(split.counts.historicalPurchasers).toBe(1);
    expect(split.counts.newPurchasers).toBe(1);
    expect(split.counts.explorerCandidates).toBe(2);
    expect(split.grantPremium).toBe(false);
    expect(readOnlyEngine.engagementReport(snapshot, {}, NOW).counts).toEqual(open.counts);
  });
});

function pageClient(tables) {
  const calls = [];
  const writes = [];
  const client = {
    from(table) {
      calls.push(table);
      const source = tables[table] || { rows: [] };
      const state = { from: 0, to: Number.MAX_SAFE_INTEGER };
      const query = {
        select(columns) {
          calls.push(`${table}:${columns}`);
          return query;
        },
        eq() { return query; },
        in() { return query; },
        order() { return query; },
        range(start, end) {
          state.from = start;
          state.to = end;
          return query;
        },
        limit() { return query; },
        then(resolve) {
          if (source.error) return Promise.resolve({ data: null, error: source.error }).then(resolve);
          const rows = source.rows || [];
          return Promise.resolve({ data: rows.slice(state.from, state.to + 1), error: null }).then(resolve);
        },
      };
      return query;
    },
    insert() { writes.push('insert'); throw new Error('write'); },
    update() { writes.push('update'); throw new Error('write'); },
    delete() { writes.push('delete'); throw new Error('write'); },
  };
  return { client, calls, writes };
}

describe('read-only production reconciliation', () => {
  test('deduplicates purchasers and withholds child fields', async () => {
    const { client, calls, writes } = pageClient({
      bookstore_orders: { rows: [
        { id: 'o1', product_key: 'paperback', customer_email: 'parent@example.com', status: 'paid', created_at: '2026-10-01T00:00:00Z', amount_cents: 3000, refunded_amount_cents: 0, stripe_checkout_session_id: 'cs_1' },
        { id: 'o2', product_key: 'hardcover', customer_email: 'parent@example.com', status: 'paid', created_at: '2026-10-02T00:00:00Z', amount_cents: 4999, refunded_amount_cents: 0, stripe_checkout_session_id: 'cs_2' },
        { id: 'o3', product_key: 'paperback', customer_email: 'refund@example.com', status: 'refunded', created_at: '2026-10-03T00:00:00Z', amount_cents: 3000, refunded_amount_cents: 3000, stripe_checkout_session_id: 'cs_3' },
      ] },
      academy_bundle_claims: { rows: [] },
      pilot_programs: { rows: [] },
      module_results: { rows: [] },
      assessment_results_v2: { rows: [] },
      participants: { rows: [{ id: 'child-1', program_code: 'FAM', role: 'student', nickname: 'Secret Child', pin: '1234' }] },
    });
    expect(readOnlyClient(client).insert).toBeUndefined();
    const snapshot = await readEngagementSnapshot(client);
    const report = engagementReport(snapshot, {}, NOW);
    expect(report.counts.purchasers).toBe(1);
    expect(report.counts.suppressed).toBe(1);
    expect(report.counts.explorerCandidates).toBe(1);
    expect(writes).toEqual([]);
    expect(calls.some((call) => /nickname|score|answers|pin|claim_code|recipient_email/.test(call))).toBe(false);
    expect(report.counts.deliverySent).toBe(0);
    expect(report.counts.deliveryFailed).toBe(0);
    expect(calls).toContain('adult_email_preferences');
    expect(report.draft.send).toBe(false);
    expect(report.draft.status).toBe('draft');
    expect(report.stripeAudience.status).toBe('not_loaded');
    expect(report.stripeAudience.qualifyingOrders).toBeNull();
    const live = await handleEngagement(
      { httpMethod: 'GET', queryStringParameters: { source: 'live' } },
      { requireAdmin: async () => ({ admin: true }), client, now: NOW },
    );
    const body = JSON.parse(live.body);
    expect(body.label).toBe('LIVE DATA');
    expect(body.counts.purchasers).toBe(1);
    expect(body.sendsEnabled).toBe(false);
    expect(body.approvalsEnabled).toBe(false);
    expect(body.draft.send).toBe(false);
    expect(body.stripeAudience.qualifyingOrders).toBeNull();
    expect(live.body).not.toMatch(/@|Secret Child|1234/);
  });

  test('uses unknown instead of zero when activity cannot be read', async () => {
    const { client } = pageClient({
      bookstore_orders: { rows: [{ id: 'o1', product_key: 'paperback', customer_email: 'parent@example.com', status: 'paid', created_at: '2026-10-01T00:00:00Z', amount_cents: 3000, refunded_amount_cents: 0, stripe_checkout_session_id: 'cs_1' }] },
      academy_bundle_claims: { rows: [] },
      pilot_programs: { rows: [{ id: 'family-1', admin_email: 'parent@example.com', program_type: 'independent_family', created_at: '2026-11-01T00:00:00Z', program_code: 'FAM' }] },
      module_results: { error: { message: 'relation does not exist' } },
      assessment_results_v2: { rows: [] },
    });
    const snapshot = await readEngagementSnapshot(client);
    const report = engagementReport(snapshot, {}, NOW);
    expect(snapshot.activityKnown).toBe(false);
    expect(report.counts.purchasers).toBe(1);
    expect(report.counts.notStarted).toBeNull();
    expect(report.counts.inactiveSevenDays).toBeNull();
    expect(report.counts.firstAdventure).toBeNull();
    expect(report.completeness).toBe('partial');
  });

  test('rejects a live snapshot before any database read', async () => {
    const client = { from() { throw new Error('should not read'); } };
    const response = await handleEngagement(
      { httpMethod: 'GET', queryStringParameters: { source: 'live' } },
      {
        requireAdmin: async () => ({ response: { statusCode: 401, body: '{"error":"Authentication required."}' } }),
        client,
      },
    );
    expect(response.statusCode).toBe(401);
    const refused = await handleEngagement(
      { httpMethod: 'POST', body: JSON.stringify({ action: 'approve', segment: 'book_purchase' }) },
      { requireAdmin: async () => ({ admin: true }) },
    );
    expect(JSON.parse(refused.body)).toMatchObject({ error: 'sends_disabled', approved: false, grantPremium: false });
    const locked = approveCampaign(prepareCampaign(buildEngagementPreview(NOW), 'book_purchase'), {
      ENGAGEMENT_EMAILS_ENABLED: 'true',
      ENGAGEMENT_SEND_AUTHORIZED: 'true',
    });
    expect(locked.send).toBe(false);
    expect(locked.approved).toBe(false);
    const mailer = { send: jest.fn() };
    expect(executeEngagementSend({
      send: true,
      templateId: 'explorer_invitation',
      email: 'adult@example.com',
    }, {
      ENGAGEMENT_EMAILS_ENABLED: 'true',
      ENGAGEMENT_SEND_AUTHORIZED: 'true',
    }, mailer)).toMatchObject({ sent: false, mailerCalled: false, reason: 'unsubscribe_missing' });
    expect(executeEngagementSend({
      send: true,
      templateId: 'explorer_invitation',
      email: 'adult@example.com',
      unsubscribeUrl: 'https://caidenscourage.com/.netlify/functions/engagement-unsubscribe?token=abc.def',
    }, {
      ENGAGEMENT_EMAILS_ENABLED: 'true',
      ENGAGEMENT_SEND_AUTHORIZED: 'true',
    }, mailer)).toMatchObject({ sent: false, mailerCalled: false, reason: 'phase_send_locked' });
    expect(mailer.send).not.toHaveBeenCalled();
  });
});

describe('admin engagement endpoint', () => {
  test('returns a synthetic preview and refuses sends', async () => {
    const preview = await handleEngagement({ httpMethod: 'GET' }, { requireAdmin: async () => ({ admin: true }) });
    const body = JSON.parse(preview.body);
    expect(preview.statusCode).toBe(200);
    expect(body.label).toBe('DEMO');
    expect(body.sendsEnabled).toBe(false);
    expect(body.approvalsEnabled).toBe(false);
    expect(body.reviews.every((item) => item.send === false && item.grantPremium === false)).toBe(true);
    expect(preview.body).not.toMatch(/sk_live_|whsec_|child@example.com/);
  });

  test('requires an admin session before previewing', async () => {
    const response = await handleEngagement(
      { httpMethod: 'GET' },
      { requireAdmin: async () => ({ response: { statusCode: 401, body: '{"error":"Authentication required."}' } }) },
    );
    expect(response.statusCode).toBe(401);
  });
});

