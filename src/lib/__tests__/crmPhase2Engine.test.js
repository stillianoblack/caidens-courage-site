const {
  buildAnalytics,
  findDuplicate,
  planJourney,
  seedSyntheticStore,
  validateContactInput,
} = require('../crmPhase2Engine');
const { handleAdminCrm } = require('../../../netlify/functions/admin-crm');
const { handleResendWebhook } = require('../../../netlify/functions/resend-webhook');
const { resetIsolatedStore } = require('../../../netlify/functions/_lib/crmPhase2Store');
const { resetRateLimit } = require('../../../netlify/functions/_lib/crmPhase2Security');
const { handler: sendWelcomeEmail } = require('../../../netlify/functions/send-welcome-email');
const { handler: syncKitEvent } = require('../../../netlify/functions/sync-kit-event');

const NOW = new Date('2026-12-21T18:00:00Z'); // 10:00 America/Los_Angeles
const QUIET = new Date('2026-12-22T05:30:00Z'); // 21:30 previous evening PT

function contact(store, email) {
  return store.contacts.find((row) => row.email === email);
}

describe('CRM Phase 2 engine', () => {
  const store = seedSyntheticStore(NOW);

  test('rejects child contacts and duplicate emails', () => {
    expect(validateContactInput({
      email: 'child@example.test',
      classification: 'potential_customer',
      isChild: true,
    }).error).toBe('child_contact_rejected');
    expect(findDuplicate(store.contacts, 'adult.buyer@example.test').id).toBe('contact-buyer');
  });

  test('plans the five priority journeys for eligible synthetic adults', () => {
    expect(planJourney({ journeyId: 'welcome_caidens_courage', contact: contact(store, 'adult.prospect@example.test'), now: NOW }).reason)
      .toBe('eligible_preview');
    expect(planJourney({ journeyId: 'beyond_the_pages', contact: contact(store, 'adult.buyer@example.test'), now: NOW }).reason)
      .toBe('eligible_preview');
    expect(planJourney({ journeyId: 'welcome_focus_flame_academy', contact: contact(store, 'adult.academy@example.test'), now: NOW }).reason)
      .toBe('eligible_preview');
    expect(planJourney({ journeyId: 'reignite_your_flame', contact: contact(store, 'adult.idle@example.test'), now: NOW }).reason)
      .toBe('eligible_preview');
    expect(planJourney({ journeyId: 'classroom_courage', contact: contact(store, 'educator.one@example.test'), now: NOW }).reason)
      .toBe('eligible_preview');
  });

  test('enforces consent, unsubscribe, child, quiet hours, frequency, cancellation, and idempotency', () => {
    expect(planJourney({ journeyId: 'welcome_caidens_courage', contact: contact(store, 'adult.noconsent@example.test'), now: NOW }).reason)
      .toBe('marketing_consent_required');
    expect(planJourney({ journeyId: 'welcome_caidens_courage', contact: contact(store, 'adult.unsub@example.test'), now: NOW, suppressions: store.suppressions }).reason)
      .toBe('unsubscribed');
    expect(planJourney({ journeyId: 'welcome_caidens_courage', contact: contact(store, 'child.blocked@example.test'), now: NOW }).reason)
      .toBe('child_recipient');
    expect(planJourney({ journeyId: 'welcome_caidens_courage', contact: contact(store, 'adult.prospect@example.test'), now: QUIET }).reason)
      .toBe('eligible_preview_quiet_hours');
    expect(planJourney({
      journeyId: 'welcome_caidens_courage',
      contact: contact(store, 'adult.prospect@example.test'),
      now: QUIET,
      enrollmentRequested: true,
    }).enroll).toBe(true);
    expect(planJourney({ journeyId: 'beyond_the_pages', contact: contact(store, 'adult.academy@example.test'), now: NOW }).reason)
      .toBe('academy_already_activated');
    expect(planJourney({ journeyId: 'reignite_your_flame', contact: contact(store, 'adult.academy@example.test'), now: NOW }).reason)
      .toBe('activity_resumed');

    const deliveries = [
      { email: 'adult.prospect@example.test', status: 'held', classification: 'marketing', createdAt: '2026-12-20T18:00:00Z' },
      { email: 'adult.prospect@example.test', status: 'held', classification: 'marketing', createdAt: '2026-12-19T18:00:00Z' },
    ];
    expect(planJourney({
      journeyId: 'welcome_caidens_courage',
      contact: contact(store, 'adult.prospect@example.test'),
      deliveries,
      now: NOW,
    }).reason).toBe('frequency_cap');

    expect(planJourney({
      journeyId: 'welcome_focus_flame_academy',
      contact: contact(store, 'adult.academy@example.test'),
      deliveries: store.deliveries,
      now: NOW,
    }).reason).toBe('idempotent_duplicate');
  });

  test('renders email bodies with Arial-compatible markup', () => {
    const rendered = require('../crmPhase2Engine').renderTemplate('welcome_caidens_courage', {
      firstName: 'Jordan',
      email: 'adult.prospect@example.test',
    });
    expect(rendered.html).toContain('font-family:Arial, Helvetica, sans-serif');
    expect(rendered.html).toContain('Hi Jordan');
    expect(rendered.html).toContain('logoCaiden.png');
    expect(rendered.html).toContain('unsubscribe');
    expect(rendered.text).toContain('Hi Jordan');
    expect(rendered.preheader).toBeTruthy();
  });

  test('reports unavailable click-through rate when no deliveries exist', () => {
    const analytics = buildAnalytics({ contacts: store.contacts, organizations: store.organizations, deliveries: [] });
    expect(analytics.clickThroughRate.available).toBe(false);
    expect(analytics.clickThroughRate.display).toBe('Unavailable');
    expect(analytics.totalContacts.available).toBe(true);
  });
});

describe('CRM Phase 2 admin and provider handlers', () => {
  beforeEach(() => {
    resetIsolatedStore(NOW);
    resetRateLimit();
    process.env.CRM_ISOLATED_PREVIEW = 'true';
    process.env.INTERNAL_EMAIL_SECRET = 'isolated-internal-secret';
    process.env.CRM_ISOLATED_WEBHOOK_SECRET = 'isolated-webhook-secret';
    process.env.KIT_ENABLED = 'false';
  });

  test('requires admin authorization and keeps sends off', async () => {
    const denied = await handleAdminCrm({ httpMethod: 'GET' }, {
      forceIsolated: true,
      requireAdmin: async () => ({ response: { statusCode: 401, body: JSON.stringify({ error: 'Authentication required.' }) } }),
    });
    expect(denied.statusCode).toBe(401);

    const overview = await handleAdminCrm({ httpMethod: 'GET', queryStringParameters: { view: 'overview' } }, {
      forceIsolated: true,
      requireAdmin: async () => ({ context: {} }),
      now: NOW,
    });
    const body = JSON.parse(overview.body);
    expect(overview.statusCode).toBe(200);
    expect(body.sendsEnabled).toBe(false);
    expect(body.analytics.totalContacts.available).toBe(true);
  });

  test('creates an adult contact, detects duplicates, and holds enrollment without sending', async () => {
    const created = await handleAdminCrm({
      httpMethod: 'POST',
      body: JSON.stringify({
        action: 'create_contact',
        email: 'adult.new@example.test',
        firstName: 'Jamie',
        classification: 'potential_customer',
        source: 'admin_manual',
        marketingConsent: true,
      }),
    }, {
      forceIsolated: true,
      requireAdmin: async () => ({ context: {} }),
      now: NOW,
    });
    expect(created.statusCode).toBe(200);

    const duplicate = await handleAdminCrm({
      httpMethod: 'POST',
      body: JSON.stringify({
        action: 'create_contact',
        email: 'adult.new@example.test',
        firstName: 'Jamie',
        classification: 'potential_customer',
        marketingConsent: true,
      }),
    }, {
      forceIsolated: true,
      requireAdmin: async () => ({ context: {} }),
    });
    expect(duplicate.statusCode).toBe(409);

    const enrolled = await handleAdminCrm({
      httpMethod: 'POST',
      body: JSON.stringify({
        action: 'enroll',
        email: 'adult.prospect@example.test',
        journeyId: 'welcome_caidens_courage',
      }),
    }, {
      forceIsolated: true,
      requireAdmin: async () => ({ context: {} }),
      now: NOW,
    });
    const enrolledBody = JSON.parse(enrolled.body);
    expect(enrolled.statusCode).toBe(200);
    expect(enrolledBody.enrollment.send).toBe(false);
    expect(enrolledBody.sendsEnabled).toBe(false);
  });

  test('rejects public welcome and Kit calls and accepts an authenticated provider bounce', async () => {
    const welcome = await sendWelcomeEmail({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({ recipientEmail: 'adult.prospect@example.test', emailType: 'welcome' }),
    });
    expect(welcome.statusCode).toBe(401);

    const kit = await syncKitEvent({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({ eventName: 'parent_signup', parentEmail: 'adult.prospect@example.test', marketingConsent: true }),
    });
    expect(kit.statusCode).toBe(401);

    const crypto = require('crypto');
    const payload = JSON.stringify({ type: 'email.bounced', data: { email: 'adult.prospect@example.test', email_id: 'msg-1' } });
    const timestamp = '1710000000';
    const signature = crypto.createHmac('sha256', 'isolated-webhook-secret').update(`${timestamp}.${payload}`).digest('base64');
    const webhook = await handleResendWebhook({
      httpMethod: 'POST',
      headers: { 'svix-timestamp': timestamp, 'svix-signature': `v1,${signature}` },
      body: payload,
    }, {
      env: { CRM_ISOLATED_PREVIEW: 'true', CRM_ISOLATED_WEBHOOK_SECRET: 'isolated-webhook-secret' },
    });
    expect(webhook.statusCode).toBe(200);
    expect(JSON.parse(webhook.body).suppressed).toBe(true);
  });
});
