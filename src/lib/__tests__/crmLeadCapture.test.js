const { handleLeadCapture } = require('../../../netlify/functions/crm-lead-capture');
const { handleAdminCrm } = require('../../../netlify/functions/admin-crm');
const { handleCrmEngagementScheduler } = require('../../../netlify/functions/crm-engagement-scheduler');
const { resetIsolatedStore, getIsolatedStore, recordLeadCapture } = require('../../../netlify/functions/_lib/crmPhase2Store');
const { resetRateLimit } = require('../../../netlify/functions/_lib/crmPhase2Security');
const { planJourney, renderTemplate } = require('../crmPhase2Engine');
const { enqueueEnrollment, runScheduledCycle } = require('../crmPhase3Scheduler');
const { generateWeeklyReport } = require('../crmGrowthEngine');

const NOW = new Date('2026-12-21T18:00:00Z');

describe('Isolated lead capture, remaining journeys, and weekly reporting', () => {
  beforeEach(() => {
    resetIsolatedStore(NOW);
    resetRateLimit();
    process.env.CRM_ISOLATED_PREVIEW = 'true';
    process.env.ENGAGEMENT_EMAILS_ENABLED = 'false';
    process.env.CRM_MARKETING_SENDS_ACTIVATED = 'false';
  });

  test('records adult resource requests without sending or auto-subscribing discovered contacts', async () => {
    const denied = await handleLeadCapture({
      httpMethod: 'POST',
      body: JSON.stringify({ email: 'adult.lead@example.test', journey: 'starter_kit' }),
    }, { forceIsolated: true, now: NOW });
    expect(denied.statusCode).toBe(400);

    const student = recordLeadCapture(getIsolatedStore(), {
      email: 'avery@students.example.k12.ga.us',
      adultConfirmed: true,
      journey: 'newsletter_signup',
      marketingConsent: true,
    }, NOW);
    expect(student.error).toBe('student_email_rejected');

    const captured = await handleLeadCapture({
      httpMethod: 'POST',
      body: JSON.stringify({
        email: 'adult.lead@example.test',
        firstName: 'Jordan',
        journey: 'starter_kit',
        adultConfirmed: true,
        marketingConsent: false,
        campaign: 'season-of-courage',
      }),
    }, { forceIsolated: true, now: NOW });
    expect(captured.statusCode).toBe(200);
    expect(JSON.parse(captured.body).subscribed).toBe(false);
    expect(JSON.parse(captured.body).sendsEnabled).toBe(false);
    expect(getIsolatedStore().contacts.some((contact) => contact.email === 'adult.lead@example.test')).toBe(false);

    const optedIn = await handleLeadCapture({
      httpMethod: 'POST',
      body: JSON.stringify({
        email: 'adult.chronicle@example.test',
        firstName: 'Riley',
        journey: 'newsletter_signup',
        adultConfirmed: true,
        marketingConsent: true,
      }),
    }, { forceIsolated: true, now: NOW });
    expect(JSON.parse(optedIn.body).subscribed).toBe(true);

    const production = await handleLeadCapture({
      httpMethod: 'POST',
      body: JSON.stringify({
        email: 'adult.lead@example.test',
        adultConfirmed: true,
        journey: 'starter_kit',
      }),
    }, { env: { CRM_ISOLATED_PREVIEW: 'false' }, now: NOW });
    expect(production.statusCode).toBe(503);
  });

  test('plans referral and school partnership journeys for eligible synthetic adults', () => {
    const store = getIsolatedStore();
    store.contacts.push({
      id: 'contact-partner',
      email: 'partner.one@example.test',
      firstName: 'Morgan',
      classification: 'institutional_partner',
      marketingConsent: true,
      verifiedPurchase: false,
    });
    expect(planJourney({
      journeyId: 'referral_invitation',
      contact: store.contacts.find((contact) => contact.email === 'adult.buyer@example.test'),
      now: NOW,
    }).reason).toBe('eligible_preview');
    expect(planJourney({
      journeyId: 'school_partnership_follow_up',
      contact: store.contacts.find((contact) => contact.email === 'partner.one@example.test'),
      now: NOW,
    }).reason).toBe('eligible_preview');
    expect(renderTemplate('referral_invitation', { firstName: 'Riley', email: 'adult.buyer@example.test' }).html)
      .toContain('unsubscribe');
    const enrolled = enqueueEnrollment(store, {
      contact: store.contacts.find((contact) => contact.email === 'adult.buyer@example.test'),
      journeyId: 'referral_invitation',
      now: NOW,
    });
    expect(enrolled.ok).toBe(true);
    const cycle = runScheduledCycle(store, { now: NOW, simulate: true, env: process.env });
    expect(cycle.sendsEnabled).toBe(false);
  });

  test('weekly administrator report uses verified metrics and keeps revenue unavailable', async () => {
    const report = generateWeeklyReport(getIsolatedStore(), NOW);
    expect(report.fabricated).toBe(false);
    expect(report.metrics.revenue.display).toBe('Unavailable');
    expect(report.metrics.bookSales.available).toBe(true);
    expect(report.metrics.institutionalLeads.available).toBe(true);
    expect(report.metrics.quoteRequests.available).toBe(true);

    const campaigns = await handleAdminCrm({
      httpMethod: 'GET',
      queryStringParameters: { view: 'campaigns' },
    }, { forceIsolated: true, requireAdmin: async () => ({ context: {} }), now: NOW });
    const body = JSON.parse(campaigns.body);
    expect(body.campaignReporting.some((row) => row.name === 'Season of Courage')).toBe(true);
    expect(body.sendsEnabled).toBe(false);
  });

  test('scheduled processing stays fail-closed without live queue tables', async () => {
    const scheduled = await handleCrmEngagementScheduler({ httpMethod: 'POST', headers: {} }, {
      forceIsolated: false,
      scheduled: true,
      env: { CRM_ISOLATED_PREVIEW: 'false' },
      client: {
        from() {
          return {
            select() {
              return {
                limit: async () => ({ data: null, error: { code: '42P01', message: 'does not exist' } }),
              };
            },
          };
        },
      },
      now: NOW,
    });
    expect(scheduled.statusCode).toBe(200);
    expect(JSON.parse(scheduled.body).reason).toBe('live_queue_unavailable');
    expect(JSON.parse(scheduled.body).sendsEnabled).toBe(false);
  });
});
