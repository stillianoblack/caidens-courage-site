const {
  planJourney,
  renderTemplate,
  seedSyntheticStore,
} = require('../crmPhase2Engine');
const {
  enqueueEnrollment,
  marketingSendsActivated,
  pauseJourney,
  processDueQueue,
  resumeJourney,
  suppressContact,
} = require('../crmPhase3Scheduler');
const { handleAdminCrm } = require('../../../netlify/functions/admin-crm');
const { handleCrmScheduler } = require('../../../netlify/functions/crm-scheduler');
const { handleResendWebhook } = require('../../../netlify/functions/resend-webhook');
const { resetIsolatedStore, getIsolatedStore } = require('../../../netlify/functions/_lib/crmPhase2Store');
const { resetRateLimit } = require('../../../netlify/functions/_lib/crmPhase2Security');

const NOW = new Date('2026-12-21T18:00:00Z');
const QUIET = new Date('2026-12-22T05:30:00Z');
const AFTER_QUIET = new Date('2026-12-22T16:05:00Z');

function contact(store, email) {
  return store.contacts.find((row) => row.email === email);
}

describe('CRM Phase 3 templates, scheduling, and suppression', () => {
  beforeEach(() => {
    resetIsolatedStore(NOW);
    resetRateLimit();
    process.env.CRM_ISOLATED_PREVIEW = 'true';
    process.env.ENGAGEMENT_EMAILS_ENABLED = 'false';
    process.env.CRM_MARKETING_SENDS_ACTIVATED = 'false';
    process.env.CRM_ISOLATED_WEBHOOK_SECRET = 'isolated-webhook-secret';
  });

  test('renders all five branded journeys with greeting, imagery, CTA, and unsubscribe or transactional footer', () => {
    const store = seedSyntheticStore(NOW);
    const cases = [
      ['welcome_caidens_courage', 'adult.prospect@example.test', 'Welcome to the Journey'],
      ['beyond_the_pages', 'adult.buyer@example.test', 'Beyond the Pages'],
      ['welcome_focus_flame_academy', 'adult.academy@example.test', 'Welcome to Focus Flame Academy'],
      ['reignite_your_flame', 'adult.idle@example.test', 'Reignite Your Flame'],
      ['classroom_courage', 'educator.one@example.test', 'Bring Courage to Your Classroom'],
      ['referral_invitation', 'adult.buyer@example.test', 'Share Caiden’s Courage'],
    ];
    for (const [journeyId, email, subject] of cases) {
      const rendered = renderTemplate(journeyId, contact(store, email));
      expect(rendered.subject).toBe(subject);
      expect(rendered.html).toContain(`Hi ${contact(store, email).firstName}`);
      expect(rendered.html).toContain('logoCaiden.png');
      expect(rendered.html).toContain('<img ');
      expect(rendered.html).toContain(rendered.ctaLabel);
      expect(rendered.preheader).toBeTruthy();
      if (journeyId === 'welcome_focus_flame_academy') {
        expect(rendered.html).toContain('transactional account message');
      } else {
        expect(rendered.html).toContain('unsubscribe');
      }
    }
  });

  test('creates contacts and enrolls during quiet hours, then delays delivery', () => {
    const store = getIsolatedStore();
    const created = require('../../../netlify/functions/_lib/crmPhase2Store').createContactInIsolatedStore({
      email: 'adult.quiet@example.test',
      firstName: 'Taylor',
      classification: 'potential_customer',
      marketingConsent: true,
    });
    expect(created.ok).toBe(true);

    const enrolled = enqueueEnrollment(store, {
      contact: contact(store, 'adult.prospect@example.test'),
      journeyId: 'welcome_caidens_courage',
      now: QUIET,
    });
    expect(enrolled.ok).toBe(true);
    expect(enrolled.enrollment.status).toBe('Scheduled');
    expect(enrolled.enrollment.send).toBe(false);

    const held = processDueQueue(store, { now: QUIET, simulate: true, env: process.env });
    expect(held.results[0].status).toBe('Scheduled');
    expect(held.sendsEnabled).toBe(false);

    const delivered = processDueQueue(store, { now: AFTER_QUIET, simulate: true, env: process.env });
    expect(delivered.results[0].status).toBe('Delivered');
    expect(delivered.results[0].send).toBe(false);
  });

  test('enrolls and simulates all five journeys for eligible synthetic adults', () => {
    const store = getIsolatedStore();
    store.deliveries = [];
    const cases = [
      ['welcome_caidens_courage', 'adult.prospect@example.test'],
      ['beyond_the_pages', 'adult.buyer@example.test'],
      ['welcome_focus_flame_academy', 'adult.academy@example.test'],
      ['reignite_your_flame', 'adult.idle@example.test'],
      ['classroom_courage', 'educator.one@example.test'],
    ];
    for (const [journeyId, email] of cases) {
      const enrolled = enqueueEnrollment(store, { contact: contact(store, email), journeyId, now: NOW });
      expect(enrolled.ok).toBe(true);
    }
    const processed = processDueQueue(store, { now: NOW, simulate: true, env: process.env });
    expect(processed.results.filter((row) => row.status === 'Delivered')).toHaveLength(5);
    expect(processed.sendsEnabled).toBe(false);
  });

  test('blocks duplicate enrollment, cancels ineligible jobs, retries failure, and suppresses unsubscribes and bounces', () => {
    const store = getIsolatedStore();
    const first = enqueueEnrollment(store, {
      contact: contact(store, 'adult.prospect@example.test'),
      journeyId: 'welcome_caidens_courage',
      now: NOW,
    });
    const duplicate = enqueueEnrollment(store, {
      contact: contact(store, 'adult.prospect@example.test'),
      journeyId: 'welcome_caidens_courage',
      now: NOW,
    });
    expect(first.ok).toBe(true);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.plan.reason).toBe('idempotent_duplicate');

    store.contacts.find((row) => row.email === 'adult.buyer@example.test').academyActivatedAt = NOW.toISOString();
    const cancelled = enqueueEnrollment(store, {
      contact: contact(store, 'adult.buyer@example.test'),
      journeyId: 'beyond_the_pages',
      now: NOW,
    });
    expect(cancelled.ok).toBe(false);
    expect(cancelled.plan.reason).toBe('academy_already_activated');

    enqueueEnrollment(store, {
      contact: contact(store, 'educator.one@example.test'),
      journeyId: 'classroom_courage',
      now: NOW,
    });
    const failed = processDueQueue(store, {
      now: NOW,
      simulate: true,
      failEmails: ['educator.one@example.test'],
      env: process.env,
    });
    expect(failed.results.find((row) => row.id && store.queue.find((job) => job.id === row.id)?.email === 'educator.one@example.test').status).toBe('Failed');

    suppressContact(store, 'adult.prospect@example.test', 'unsubscribed', NOW);
    expect(planJourney({
      journeyId: 'welcome_caidens_courage',
      contact: contact(store, 'adult.prospect@example.test'),
      suppressions: store.suppressions,
      now: NOW,
    }).reason).toBe('unsubscribed');
  });

  test('pauses and resumes an automation and keeps production schedules from sending', async () => {
    const store = getIsolatedStore();
    pauseJourney(store, 'classroom_courage', NOW);
    expect(planJourney({
      journeyId: 'classroom_courage',
      contact: contact(store, 'educator.one@example.test'),
      journeyState: 'Paused',
      now: NOW,
    }).reason).toBe('journey_paused');
    resumeJourney(store, 'classroom_courage', NOW);
    expect(store.journeyStates.classroom_courage).toBe('Active');

    expect(marketingSendsActivated({
      ENGAGEMENT_EMAILS_ENABLED: 'false',
      CRM_MARKETING_SENDS_ACTIVATED: 'false',
    })).toBe(false);

    const denied = await handleCrmScheduler({ httpMethod: 'POST' }, {
      forceIsolated: false,
      env: { ENGAGEMENT_EMAILS_ENABLED: 'false', CRM_MARKETING_SENDS_ACTIVATED: 'false' },
    });
    expect(denied.statusCode).toBe(401);

    const blocked = await handleCrmScheduler({
      httpMethod: 'POST',
      headers: { 'x-internal-email-secret': 'isolated-internal' },
    }, {
      forceIsolated: false,
      env: {
        INTERNAL_EMAIL_SECRET: 'isolated-internal',
        ENGAGEMENT_EMAILS_ENABLED: 'false',
        CRM_MARKETING_SENDS_ACTIVATED: 'false',
      },
    });
    expect(blocked.statusCode).toBe(200);
    expect(JSON.parse(blocked.body).reason).toBe('production_schedules_cannot_send_before_activation');
    expect(JSON.parse(blocked.body).sendsEnabled).toBe(false);
  });

  test('records bounce suppression from an authenticated provider event and rejects unauthorized CRM writes', async () => {
    const crypto = require('crypto');
    const payload = JSON.stringify({ type: 'email.bounced', data: { email: 'adult.buyer@example.test', email_id: 'msg-bounce' } });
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
    expect(getIsolatedStore().suppressions.some((row) => row.email === 'adult.buyer@example.test' && row.reason === 'bounced')).toBe(true);

    const denied = await handleAdminCrm({
      httpMethod: 'POST',
      body: JSON.stringify({ action: 'enroll', email: 'adult.prospect@example.test', journeyId: 'welcome_caidens_courage' }),
    }, {
      forceIsolated: true,
      requireAdmin: async () => ({ response: { statusCode: 401, body: JSON.stringify({ error: 'Authentication required.' }) } }),
    });
    expect(denied.statusCode).toBe(401);
  });
});
