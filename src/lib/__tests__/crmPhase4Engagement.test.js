const { handlePortalEngagementDispatch } = require('../../../netlify/functions/portal-engagement-dispatch');
const { handleCrmEngagementScheduler } = require('../../../netlify/functions/crm-engagement-scheduler');
const { handleAdminCrm } = require('../../../netlify/functions/admin-crm');
const { resetIsolatedStore, getIsolatedStore } = require('../../../netlify/functions/_lib/crmPhase2Store');
const { resetRateLimit } = require('../../../netlify/functions/_lib/crmPhase2Security');
const {
  createCampaign,
  evaluateAcademyTrigger,
  scheduleCampaign,
  seedAcademyRecords,
} = require('../crmPhase4Engine');
const {
  enableJourney,
  runScheduledCycle,
  setEmergencyStop,
} = require('../crmPhase3Scheduler');

const NOW = new Date('2026-12-21T18:00:00Z');

describe('Phase 4 security, campaigns, Academy notifications, and scheduling', () => {
  beforeEach(() => {
    resetIsolatedStore(NOW);
    resetRateLimit();
    process.env.CRM_ISOLATED_PREVIEW = 'true';
    process.env.INTERNAL_EMAIL_SECRET = 'isolated-internal-secret';
    process.env.ENGAGEMENT_EMAILS_ENABLED = 'false';
    process.env.CRM_MARKETING_SENDS_ACTIVATED = 'false';
  });

  test('rejects unauthorized welcome and Kit dispatch and skips Kit without consent', async () => {
    const denied = await handlePortalEngagementDispatch({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({ action: 'welcome', recipientEmail: 'adult.academy@example.test', emailType: 'welcome' }),
    }, { supabase: null, env: process.env });
    expect(denied.statusCode).toBe(401);

    const kitDenied = await handlePortalEngagementDispatch({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({ action: 'kit', eventName: 'parent_signup', parentEmail: 'adult.academy@example.test', marketingConsent: true }),
    }, { supabase: null, env: process.env });
    expect(kitDenied.statusCode).toBe(401);

    const skipped = await handlePortalEngagementDispatch({
      httpMethod: 'POST',
      headers: { 'x-internal-email-secret': 'isolated-internal-secret' },
      body: JSON.stringify({ action: 'kit', eventName: 'parent_signup', parentEmail: 'adult.academy@example.test' }),
    }, {
      env: process.env,
      supabase: null,
      authorize: async () => ({ ok: true, actor: 'admin' }),
      recipientAllowed: async () => true,
      syncKitEvent: async () => ({ statusCode: 200, body: JSON.stringify({ success: true }) }),
    });
    expect(skipped.statusCode).toBe(200);
    expect(JSON.parse(skipped.body).reason).toBe('marketing_consent_required');
  });

  test('authorized dispatch forwards a welcome without client HTML', async () => {
    const sendWelcomeEmail = jest.fn(async (event) => {
      const payload = JSON.parse(event.body);
      expect(payload.html).toBeUndefined();
      expect(payload.subject).toBeUndefined();
      expect(event.headers['x-internal-email-secret']).toBe('isolated-internal-secret');
      return { statusCode: 200, body: JSON.stringify({ success: true, status: 'sent' }) };
    });
    const response = await handlePortalEngagementDispatch({
      httpMethod: 'POST',
      headers: { 'x-internal-email-secret': 'isolated-internal-secret' },
      body: JSON.stringify({
        action: 'welcome',
        recipientEmail: 'adult.academy@example.test',
        emailType: 'welcome',
        html: '<p>injected</p>',
        subject: 'injected',
        familyAccessCode: 'FAM-ABC234',
        programType: 'independent_family',
      }),
    }, {
      env: process.env,
      supabase: null,
      sendWelcomeEmail,
    });
    expect(response.statusCode).toBe(200);
    expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
  });

  test('suppresses Academy notifications when supporting data or relationships are missing', () => {
    const academy = seedAcademyRecords(NOW);
    expect(evaluateAcademyTrigger('academy_inactive_3d', academy.households[1], NOW).reason).toBe('missing_activity_data');
    expect(evaluateAcademyTrigger('academy_inactive_3d', academy.households[2], NOW).reason).toBe('unverified_parent_relationship');
    expect(evaluateAcademyTrigger('academy_reading_practice', academy.households[1], NOW).reason).toBe('missing_reading_results');
    expect(evaluateAcademyTrigger('academy_inactive_3d', academy.households[0], NOW).eligible).toBe(true);
  });

  test('queues eligible Academy mail automatically after enablement and simulated time, without a browser enroll', () => {
    const store = getIsolatedStore();
    enableJourney(store, 'academy_inactive_3d', NOW);
    enableJourney(store, 'academy_parent_digest', NOW);
    enableJourney(store, 'academy_incomplete_adventure', NOW);
    const cycle = runScheduledCycle(store, { now: NOW, simulate: true, env: process.env });
    expect(cycle.eligibility.queued.length).toBeGreaterThan(0);
    expect(store.queue.some((job) => String(job.journeyId).startsWith('academy_'))).toBe(true);
    expect(cycle.queue.sendsEnabled).toBe(false);
    expect(store.suppressionLog.some((row) => row.reason === 'missing_activity_data')).toBe(true);
  });

  test('never schedules unreviewed promotional content and honors the emergency stop', async () => {
    const store = getIsolatedStore();
    const created = createCampaign(store, {
      name: 'Weekend bookstore note',
      kind: 'promotional',
      subject: 'A bookstore note',
    }, NOW);
    expect(scheduleCampaign(store, created.campaign.id, NOW.toISOString(), NOW).error).toBe('unreviewed_promotional_content');

    setEmergencyStop(store, true, NOW);
    const stopped = runScheduledCycle(store, { now: NOW, simulate: true, env: process.env });
    expect(stopped.emergencyStop).toBe(true);

    const denied = await handleCrmEngagementScheduler({ httpMethod: 'POST', headers: {} }, {
      forceIsolated: true,
      env: process.env,
    });
    expect(denied.statusCode).toBe(401);

    const scheduled = await handleCrmEngagementScheduler({ httpMethod: 'POST', headers: {} }, {
      forceIsolated: true,
      scheduled: true,
      env: process.env,
      now: NOW,
    });
    expect(scheduled.statusCode).toBe(200);
    expect(JSON.parse(scheduled.body).sendsEnabled).toBe(false);
  });

  test('lets an administrator enable, pause, resume, and disable an automation', async () => {
    const enable = await handleAdminCrm({
      httpMethod: 'POST',
      body: JSON.stringify({ action: 'enable_journey', journeyId: 'academy_inactive_3d' }),
    }, { forceIsolated: true, requireAdmin: async () => ({ context: {} }), now: NOW });
    expect(enable.statusCode).toBe(200);
    expect(getIsolatedStore().automationConfig.academy_inactive_3d.status).toBe('Active');

    await handleAdminCrm({
      httpMethod: 'POST',
      body: JSON.stringify({ action: 'pause_journey', journeyId: 'academy_inactive_3d' }),
    }, { forceIsolated: true, requireAdmin: async () => ({ context: {} }), now: NOW });
    expect(getIsolatedStore().automationConfig.academy_inactive_3d.status).toBe('Paused');

    await handleAdminCrm({
      httpMethod: 'POST',
      body: JSON.stringify({ action: 'resume_journey', journeyId: 'academy_inactive_3d' }),
    }, { forceIsolated: true, requireAdmin: async () => ({ context: {} }), now: NOW });
    expect(getIsolatedStore().automationConfig.academy_inactive_3d.status).toBe('Active');

    await handleAdminCrm({
      httpMethod: 'POST',
      body: JSON.stringify({ action: 'disable_journey', journeyId: 'academy_inactive_3d' }),
    }, { forceIsolated: true, requireAdmin: async () => ({ context: {} }), now: NOW });
    expect(getIsolatedStore().automationConfig.academy_inactive_3d.status).toBe('Disabled');
  });
});
