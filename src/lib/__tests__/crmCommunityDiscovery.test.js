const { resetIsolatedStore, getIsolatedStore } = require('../../../netlify/functions/_lib/crmPhase2Store');
const { handleAdminCrm } = require('../../../netlify/functions/admin-crm');
const {
  assembleAutomaticEdition,
  generateAutomaticNewsletter,
  renderNewsletter,
  setNewsletterPublishingMode,
} = require('../crmNewsletterEngine');
const {
  communitySectionForContact,
  moderateNewsletterSubmission,
  recordCommunityOpportunity,
  recordNewsletterSubmission,
  reviewCommunityOpportunity,
  verifyOpportunity,
} = require('../crmCommunityDiscovery');

const NOW = new Date('2026-12-21T18:00:00Z');

describe('Community-first Courage Chronicle', () => {
  beforeEach(() => {
    process.env.CRM_ISOLATED_PREVIEW = 'true';
    process.env.ENGAGEMENT_EMAILS_ENABLED = 'false';
    process.env.CRM_MARKETING_SENDS_ACTIVATED = 'false';
    process.env.CRM_COMMUNITY_DISCOVERY_LIVE = 'false';
    resetIsolatedStore(NOW);
  });

  test('automatic editions stay short, editorial, and free of product promotion', () => {
    for (let offset = 0; offset < 9; offset += 1) {
      const edition = assembleAutomaticEdition(NOW, null, null, offset);
      expect(edition.wordCount).toBeGreaterThanOrEqual(75);
      expect(edition.wordCount).toBeLessThanOrEqual(150);
      expect(edition.discountCode).toBe('');
      expect(edition.preapprovedContent).toBe(true);
      const rendered = renderNewsletter(edition, { firstName: 'Jordan' });
      expect(rendered.html).not.toMatch(/seasonofcourage10|% off|bookstore|workbook bundle/i);
      expect(rendered.html).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
    }
    const textOnly = assembleAutomaticEdition(NOW, null, null, 0);
    expect(textOnly.textOnly).toBe(true);
    expect(textOnly.imageBlocks).toHaveLength(0);
  });

  test('localized recommendations require an opted-in adult ZIP and ignore shipping data', () => {
    const store = getIsolatedStore();
    store.contacts[0].shippingPostalCode = '10001';
    store.contacts[0].zipCode = '97201';
    store.contacts[0].communityRecommendationsOptIn = false;
    const denied = communitySectionForContact(store.contacts[0], store, NOW, { allowLocalized: true });
    expect(denied.type).toBe('kindness_challenge');

    store.contacts[0].communityRecommendationsOptIn = true;
    const fallback = communitySectionForContact(store.contacts[0], store, NOW, { allowLocalized: true });
    expect(fallback.type).toBe('kindness_challenge');
    expect(fallback.reason).toBe('no_verified_local_opportunity');
  });

  test('only verified current family-friendly opportunities can be approved', () => {
    expect(verifyOpportunity({
      title: 'Family book drive',
      location: 'Central Library',
      startsAt: '2026-12-27T18:00:00Z',
      sourceUrl: 'https://example.com/event',
      familyFriendly: true,
    }, NOW).ok).toBe(false);

    const store = getIsolatedStore();
    const recorded = recordCommunityOpportunity(store, {
      zipCode: '97201',
      title: 'Family book drive',
      location: 'Central Library, Portland, OR',
      startsAt: '2026-12-27T18:00:00Z',
      sourceName: 'Multnomah County Library',
      sourceUrl: 'https://multcolib.org/',
      familyFriendly: true,
    }, NOW);
    expect(recorded.ok).toBe(true);
    expect(recorded.opportunity.status).toBe('pending_review');
    expect(reviewCommunityOpportunity(store, recorded.opportunity.id, 'approve', NOW).opportunity.status).toBe('approved');

    store.contacts[0].zipCode = '97201';
    store.contacts[0].communityRecommendationsOptIn = true;
    const section = communitySectionForContact(store.contacts[0], store, NOW, { allowLocalized: true });
    expect(section.type).toBe('verified_opportunity');
    expect(section.url).toContain('https://multcolib.org/');
  });

  test('pending external content blocks automatic publishing and submissions stay unpublished', () => {
    const store = getIsolatedStore();
    store.campaigns = store.campaigns.filter((campaign) => campaign.name !== 'Season of Courage');
    recordCommunityOpportunity(store, {
      zipCode: '97201',
      title: 'Library volunteer morning',
      location: 'Central Library, Portland, OR',
      startsAt: '2026-12-28T17:00:00Z',
      sourceUrl: 'https://multcolib.org/',
      familyFriendly: true,
    }, NOW);
    setNewsletterPublishingMode(store, true);
    const generated = generateAutomaticNewsletter(store, NOW);
    expect(generated.campaign.status).toBe('Draft');
    expect(generated.campaign.requiresEditorialReview).toBe(true);

    const submission = recordNewsletterSubmission(store, {
      fromEmail: 'adult.parent@example.test',
      story: 'We read together after dinner.',
      hasPhotograph: true,
      includesChild: true,
      permissionDocumented: false,
    }, NOW);
    expect(moderateNewsletterSubmission(store, submission.submission.id, 'approve_archive', NOW).error).toBe('child_permission_required');
    expect(store.newsletterSubmissions[0].publish).toBe(false);
  });

  test('adult community preferences can be saved without sending mail', async () => {
    const updated = await handleAdminCrm({
      httpMethod: 'POST',
      body: JSON.stringify({
        action: 'update_community_preferences',
        email: 'adult.prospect@example.test',
        zipCode: '97201',
        communityRecommendationsOptIn: true,
      }),
    }, { forceIsolated: true, requireAdmin: async () => ({ context: { ok: true } }), now: NOW });
    expect(JSON.parse(updated.body).contact.communityRecommendationsOptIn).toBe(true);
    expect(JSON.parse(updated.body).sendsEnabled).toBe(false);
  });
});
