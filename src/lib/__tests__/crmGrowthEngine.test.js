const { handleAdminCrm } = require('../../../netlify/functions/admin-crm');
const { resetIsolatedStore, getIsolatedStore } = require('../../../netlify/functions/_lib/crmPhase2Store');
const {
  US_JURISDICTIONS,
  addProspect,
  approveOutreach,
  generateWeeklyReport,
  isStudentSchoolEmail,
  prepareOutreach,
  publicGrowthSnapshot,
  qualifyProspect,
  runGrowthDiscovery,
} = require('../crmGrowthEngine');
const { campaignAudience } = require('../crmPhase4Engine');
const { wednesdayTenAmIso, weekKey } = require('../crmNewsletterEngine');
const { planJourney } = require('../crmPhase2Engine');
const { runScheduledCycle } = require('../crmPhase3Scheduler');

const NOW = new Date('2026-12-21T18:00:00Z');

describe('Nationwide growth intelligence and sales pipeline', () => {
  beforeEach(() => {
    process.env.CRM_ISOLATED_PREVIEW = 'true';
    process.env.ENGAGEMENT_EMAILS_ENABLED = 'false';
    process.env.CRM_MARKETING_SENDS_ACTIVATED = 'false';
    resetIsolatedStore(NOW);
  });

  test('seeds synthetic prospects for every U.S. state and Washington, D.C.', () => {
    const snapshot = publicGrowthSnapshot(getIsolatedStore(), NOW);
    const states = new Set(snapshot.prospects.map((prospect) => prospect.state));
    expect(US_JURISDICTIONS).toHaveLength(51);
    expect(states.size).toBe(51);
    expect(snapshot.prospects.every((prospect) => prospect.contactEmail.endsWith('@example.test'))).toBe(true);
    expect(snapshot.prospects.every((prospect) => prospect.newsletterSubscriber === false)).toBe(true);
    expect(snapshot.config.priorityStates).toEqual(['GA', 'SC', 'CA']);
    expect(snapshot.config.liveDiscovery).toBe(false);
    expect(snapshot.liveOutreach).toBe(false);
    expect(getIsolatedStore().contacts.some((contact) => contact.email.includes('partnerships.'))).toBe(false);
  });

  test('rejects private, student, social, and incomplete prospect records', () => {
    expect(qualifyProspect({
      organizationName: 'Example Library',
      state: 'GA',
      website: 'https://example.test/library',
      sourceUrl: 'https://www.imls.gov/',
      contactEmail: 'parent@gmail.com',
    }).error).toBe('consumer_email_rejected');
    expect(qualifyProspect({
      organizationName: 'Example School',
      state: 'GA',
      website: 'https://example.test/school',
      sourceUrl: 'https://nces.ed.gov/ccd/schoolsearch/',
      contactEmail: 'alex@students.example.k12.ga.us',
    }).error).toBe('student_email_rejected');
    expect(qualifyProspect({
      organizationName: 'Social mention',
      state: 'CA',
      website: 'https://example.test/social',
      sourceUrl: 'https://example.test/post',
      channel: 'social_media',
    }).error).toBe('social_harvest_rejected');
    expect(addProspect(getIsolatedStore(), {
      organizationName: 'Synthetic Georgia library',
      state: 'GA',
      website: 'https://example.test/ga/library',
      sourceUrl: 'https://www.imls.gov/research-evaluation/data-collection/public-libraries-survey',
    }, NOW).error).toBe('duplicate_prospect');
  });

  test('prepares administrator-reviewed outreach drafts without sending or subscribing', async () => {
    const store = getIsolatedStore();
    const prospect = store.growth.prospects.find((row) => row.state === 'GA');
    expect(prepareOutreach(store, prospect.id, NOW).ok).toBe(true);
    const approved = approveOutreach(store, prospect.id, NOW);
    expect(approved.prospect.outreachDraft.approved).toBe(true);
    expect(approved.prospect.outreachDraft.sent).toBe(false);
    expect(approved.sendsEnabled).toBe(false);
    expect(store.contacts.some((contact) => contact.email === prospect.contactEmail)).toBe(false);

    const view = await handleAdminCrm({
      httpMethod: 'GET',
      queryStringParameters: { view: 'growth' },
    }, { forceIsolated: true, requireAdmin: async () => ({ context: { ok: true } }), now: NOW });
    expect(view.statusCode).toBe(200);
    expect(JSON.parse(view.body).sendsEnabled).toBe(false);
    expect(JSON.parse(view.body).analytics.revenueAttribution.display).toBe('Unavailable');
  });

  test('excludes student school emails from marketing audiences and journeys', () => {
    expect(isStudentSchoolEmail('avery@students.example.k12.ga.us')).toBe(true);
    const store = getIsolatedStore();
    store.contacts.push({
      id: 'contact-student-mail',
      email: 'avery@students.example.k12.ga.us',
      firstName: 'Avery',
      classification: 'potential_customer',
      marketingConsent: true,
    });
    expect(campaignAudience(store, { segment: 'consented_adults' }).some((contact) => contact.email.includes('students.example'))).toBe(false);
    expect(planJourney({
      journeyId: 'welcome_caidens_courage',
      contact: store.contacts.find((contact) => contact.id === 'contact-student-mail'),
      now: NOW,
    }).reason).toBe('student_school_email');
  });

  test('plans Wednesday 10 a.m. newsletter delivery and keeps Season of Courage unsent', () => {
    const store = getIsolatedStore();
    const edition = store.campaigns.find((campaign) => campaign.name === 'Season of Courage');
    expect(edition.status).toBe('Draft');
    expect(edition.reviewed).toBe(false);
    expect(edition.plannedSendAt).toBe('2026-12-23T18:00:00.000Z');
    expect(weekKey(NOW)).toBe('2026-12-21');
    expect(wednesdayTenAmIso(NOW, 'America/Los_Angeles')).toBe('2026-12-23T18:00:00.000Z');
    expect(wednesdayTenAmIso(NOW, 'America/New_York')).toBe('2026-12-23T15:00:00.000Z');
    const cycle = runScheduledCycle(store, { now: NOW, simulate: true, env: process.env });
    expect(cycle.queue.sendsEnabled).toBe(false);
    expect(store.queue.some((job) => job.journeyId === edition.id)).toBe(false);
  });

  test('weekly report uses verified metrics and does not fabricate revenue', () => {
    const report = generateWeeklyReport(getIsolatedStore(), NOW);
    expect(report.fabricated).toBe(false);
    expect(report.metrics.revenueAttribution.display).toBe('Unavailable');
    expect(report.metrics.revenue.display).toBe('Unavailable');
    expect(report.metrics.bookSales.available).toBe(true);
    expect(report.sendsEnabled).toBe(false);
    expect(runGrowthDiscovery(getIsolatedStore(), NOW).jurisdictions).toBe(51);
    expect(runGrowthDiscovery(getIsolatedStore(), NOW).liveDiscovery).toBe(false);
  });
});
