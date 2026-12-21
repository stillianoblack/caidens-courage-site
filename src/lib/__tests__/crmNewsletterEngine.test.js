const { handleAdminCrm } = require('../../../netlify/functions/admin-crm');
const { resetIsolatedStore, getIsolatedStore } = require('../../../netlify/functions/_lib/crmPhase2Store');
const { ensureEmailMediaLibrary } = require('../../../netlify/functions/_lib/crmEmailMediaStore');
const {
  generateAutomaticNewsletter,
  renderNewsletter,
  seasonOfCourageEdition,
  setNewsletterPublishingMode,
  weekKey,
} = require('../crmNewsletterEngine');
const { scheduleCampaign } = require('../crmPhase4Engine');
const { runScheduledCycle } = require('../crmPhase3Scheduler');

const NOW = new Date('2026-12-21T18:00:00Z');

describe('Newsletter creation modes and Season of Courage', () => {
  beforeEach(async () => {
    process.env.CRM_ISOLATED_PREVIEW = 'true';
    process.env.ENGAGEMENT_EMAILS_ENABLED = 'false';
    process.env.CRM_MARKETING_SENDS_ACTIVATED = 'false';
    resetIsolatedStore(NOW);
    await ensureEmailMediaLibrary(getIsolatedStore(), { env: process.env, now: NOW });
  });

  test('seeds Season of Courage as a reviewable draft with approved bookstore imagery', () => {
    const edition = getIsolatedStore().campaigns.find((campaign) => campaign.name === 'Season of Courage');
    expect(edition.status).toBe('Draft');
    expect(edition.subject).toBe('This Season, Give the Gift of Courage');
    expect(edition.preheader).toBe('Celebrate the Season of Courage with 10% off our adventure bundles.');
    expect(edition.discountCode).toBe('seasonofcourage10');
    expect(edition.plannedSendAt).toBe('2026-12-23T18:00:00.000Z');
    expect(edition.status).toBe('Draft');
    const rendered = renderNewsletter(edition, { firstName: 'Jordan' }, { mediaLibrary: getIsolatedStore().emailMedia });
    expect(rendered.html).toContain('Season of Courage');
    expect(rendered.html).toContain('seasonofcourage10');
    expect(rendered.html).toContain('after verification');
    expect(rendered.html).toContain('Delivery before Christmas is not guaranteed');
    expect(rendered.html).toContain('/story/books');
    expect(rendered.html).toContain('gallery-hardcover-cover');
    expect(rendered.html).toContain('gallery-workbook-cover');
    expect(rendered.html).not.toMatch(/student|testimonial|score/i);
  });

  test('automatic generation stays in draft mode and is suppressed by the custom weekly edition', () => {
    const store = getIsolatedStore();
    const generated = generateAutomaticNewsletter(store, NOW);
    expect(generated.suppressed).toBe(true);
    expect(generated.reason).toBe('custom_newsletter_for_week');
    expect(store.newsletterConfig.publishingMode).toBe(false);
    expect(store.campaigns.filter((campaign) => campaign.creationMode === 'automatic' && campaign.status === 'Draft')).toHaveLength(0);
  });

  test('assisted and manual drafts can be created, duplicated, and previewed without sending', async () => {
    const assisted = await handleAdminCrm({
      httpMethod: 'POST',
      body: JSON.stringify({ action: 'prepare_newsletter', creationMode: 'assisted' }),
    }, { forceIsolated: true, requireAdmin: async () => ({ context: { ok: true } }), now: NOW });
    expect(JSON.parse(assisted.body).campaign.creationMode).toBe('assisted');
    expect(JSON.parse(assisted.body).campaign.subject).toMatch(/review/i);

    const created = await handleAdminCrm({
      httpMethod: 'POST',
      body: JSON.stringify({
        action: 'create_campaign',
        kind: 'newsletter',
        creationMode: 'manual',
        name: 'Manual edition',
        subject: 'Manual subject',
        preheader: 'Manual preheader',
        headline: 'Manual headline',
        contentBlocks: [
          { id: 'h1', type: 'heading', text: 'Manual headline' },
          { id: 'p1', type: 'paragraph', text: 'A family note about reading together.' },
        ],
      }),
    }, { forceIsolated: true, requireAdmin: async () => ({ context: { ok: true } }), now: NOW });
    const campaign = JSON.parse(created.body).campaign;
    const duplicated = await handleAdminCrm({
      httpMethod: 'POST',
      body: JSON.stringify({ action: 'duplicate_campaign', campaignId: campaign.id }),
    }, { forceIsolated: true, requireAdmin: async () => ({ context: { ok: true } }), now: NOW });
    expect(JSON.parse(duplicated.body).campaign.status).toBe('Draft');
    expect(JSON.parse(duplicated.body).sendsEnabled).toBe(false);
  });

  test('scheduling a custom newsletter prevents a second weekly delivery', () => {
    const store = getIsolatedStore();
    const edition = store.campaigns.find((campaign) => campaign.name === 'Season of Courage');
    edition.reviewed = true;
    expect(scheduleCampaign(store, edition.id, NOW.toISOString(), NOW).ok).toBe(true);
    const second = {
      ...seasonOfCourageEdition(NOW, store.emailMedia),
      id: 'newsletter-duplicate',
      name: 'Another edition',
      reviewed: true,
    };
    store.campaigns.push(second);
    expect(scheduleCampaign(store, second.id, NOW.toISOString(), NOW).error).toBe('duplicate_weekly_delivery');
    const cycle = runScheduledCycle(store, { now: NOW, simulate: true, env: process.env });
    expect(cycle.queue.sendsEnabled).toBe(false);
    expect(weekKey(NOW)).toBe(edition.weekKey);
  });

  test('automatic publishing stays off by default and can schedule only pre-approved content', () => {
    const store = getIsolatedStore();
    store.campaigns = store.campaigns.filter((campaign) => campaign.name !== 'Season of Courage');
    const draft = generateAutomaticNewsletter(store, NOW);
    expect(draft.campaign.status).toBe('Draft');
    expect(draft.campaign.reviewed).toBe(false);
    expect(store.newsletterConfig.publishingMode).toBe(false);

    setNewsletterPublishingMode(store, true);
    const published = generateAutomaticNewsletter(store, NOW);
    expect(published.campaign.status).toBe('Scheduled');
    expect(published.campaign.reviewed).toBe(true);
    expect(published.campaign.preapprovedContent).toBe(true);
    expect(published.campaign.discountCode).toBe('');
    const cycle = runScheduledCycle(store, { now: NOW, simulate: true, env: process.env });
    expect(cycle.queue.sendsEnabled).toBe(false);
  });
});
