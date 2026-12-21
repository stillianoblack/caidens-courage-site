'use strict';

const {
  BRAND,
  brandedEmailHtml,
  escapeHtml,
} = require('./crmEmailDesign');
const {
  approvedCampaignImages,
  defaultImageBlock,
  sanitizeImageBlocks,
} = require('./crmEmailMedia');
const {
  BOOKSTORE_PATH,
  newsletterAlreadyDelivered,
  renderNewsletter,
  wednesdayTenAmIso,
} = require('./crmNewsletterEngine');
const { isStudentSchoolEmail } = require('./crmGrowthEngine');
const {
  findDuplicate,
  inQuietHours,
  nextQuietHoursEnd,
  normalizeEmail,
} = require('./crmPhase2Engine');

const DAY_MS = 24 * 60 * 60 * 1000;
const APPROVED_IMAGES = Object.freeze(approvedCampaignImages(null, BRAND.site));
const APPROVED_PRODUCT_LINKS = Object.freeze([
  { id: 'bookstore', label: 'Bookstore', path: '/story/books' },
  { id: 'story', label: 'Story', path: '/story' },
  { id: 'academy', label: 'Focus Flame Academy', path: '/portal' },
]);

const ACADEMY_AUTOMATIONS = Object.freeze({
  academy_inactive_3d: Object.freeze({
    id: 'academy_inactive_3d',
    name: 'Three-day inactivity',
    classification: 'educational',
    essential: false,
    trigger: 'verified_last_activity_3d',
    defaultDelayHours: 72,
  }),
  academy_inactive_7d: Object.freeze({
    id: 'academy_inactive_7d',
    name: 'Seven-day inactivity',
    classification: 'educational',
    essential: false,
    trigger: 'verified_last_activity_7d',
    defaultDelayHours: 168,
  }),
  academy_incomplete_adventure: Object.freeze({
    id: 'academy_incomplete_adventure',
    name: 'Incomplete assigned adventures',
    classification: 'educational',
    essential: false,
    trigger: 'assigned_week_incomplete',
    defaultDelayHours: 0,
  }),
  academy_reading_practice: Object.freeze({
    id: 'academy_reading_practice',
    name: 'Reading comprehension practice',
    classification: 'educational',
    essential: false,
    trigger: 'verified_reading_module_result',
    defaultDelayHours: 0,
  }),
  academy_weekly_parent_report: Object.freeze({
    id: 'academy_weekly_parent_report',
    name: 'Weekly parent progress report',
    classification: 'educational',
    essential: false,
    trigger: 'weekly_verified_progress',
    defaultDelayHours: 0,
  }),
  academy_adventure_completed: Object.freeze({
    id: 'academy_adventure_completed',
    name: 'Completed adventures',
    classification: 'educational',
    essential: false,
    trigger: 'verified_adventure_completion',
    defaultDelayHours: 0,
  }),
  academy_courage_milestone: Object.freeze({
    id: 'academy_courage_milestone',
    name: 'Courage milestones',
    classification: 'educational',
    essential: false,
    trigger: 'verified_reward_claim',
    defaultDelayHours: 0,
  }),
  academy_facilitator_weekly: Object.freeze({
    id: 'academy_facilitator_weekly',
    name: 'Weekly facilitator classroom progress',
    classification: 'educational',
    essential: false,
    trigger: 'weekly_program_activity',
    defaultDelayHours: 0,
  }),
  academy_access_expiring: Object.freeze({
    id: 'academy_access_expiring',
    name: 'Expiring Academy access',
    classification: 'transactional',
    essential: true,
    trigger: 'entitlement_ends_within_7d',
    defaultDelayHours: 0,
  }),
  academy_parent_digest: Object.freeze({
    id: 'academy_parent_digest',
    name: 'Parent learning digest',
    classification: 'educational',
    essential: false,
    trigger: 'consolidated_parent_reminders',
    defaultDelayHours: 0,
  }),
});

function academyTemplate(id, subject, preheader, title, paragraphs, transactional) {
  const imageBlocks = [defaultImageBlock(id)];
  const html = brandedEmailHtml({
    preheader,
    title,
    greeting: 'Hi {{firstName}},',
    paragraphs,
    imageBlocks,
    ctaLabel: 'Open the family portal',
    ctaUrl: `${BRAND.site}/portal`,
    unsubscribeUrl: `${BRAND.site}/.netlify/functions/engagement-unsubscribe?token={{unsubscribeToken}}`,
    transactional,
  });
  return Object.freeze({
    id,
    subject,
    preheader,
    title,
    paragraphs,
    imageBlocks,
    imageUrl: imageBlocks[0].url,
    imageAlt: imageBlocks[0].alt,
    ctaLabel: 'Open the family portal',
    ctaPath: '/portal',
    html,
    text: ['Hi {{firstName}},', '', ...paragraphs, '', 'Open the family portal: https://caidenscourage.com/portal'].join('\n'),
    classification: transactional ? 'transactional' : 'educational',
    essential: transactional === true,
  });
}

const ACADEMY_TEMPLATES = Object.freeze({
  academy_inactive_3d: academyTemplate(
    'academy_inactive_3d',
    'A gentle Academy check-in',
    'Open the family portal to see the latest activity.',
    'A gentle Academy check-in',
    [
      'It has been a few days since the last verified Academy activity for your learner.',
      'Open the family portal to see current progress. Detailed scores stay inside the authenticated portal.',
    ],
    false,
  ),
  academy_inactive_7d: academyTemplate(
    'academy_inactive_7d',
    'Your learner’s Academy week is waiting',
    'A weekly reminder for authorized parents and guardians.',
    'Your learner’s Academy week is waiting',
    [
      'A full week has passed since the last verified Academy activity.',
      'When you are ready, the family portal has the current adventure and progress view.',
    ],
    false,
  ),
  academy_incomplete_adventure: academyTemplate(
    'academy_incomplete_adventure',
    'An assigned adventure is still open',
    'Continue from the family portal when it suits your schedule.',
    'An assigned adventure is still open',
    [
      'An assigned adventure is still incomplete according to verified week progress.',
      'The family portal shows what remains. This note does not include scores.',
    ],
    false,
  ),
  academy_reading_practice: academyTemplate(
    'academy_reading_practice',
    'A reading practice suggestion',
    'Based on verified reading activity already stored for your learner.',
    'A reading practice suggestion',
    [
      'Verified reading practice is available for your learner.',
      'Open the family portal for the recommended next step. Assessment details stay in the portal.',
    ],
    false,
  ),
  academy_weekly_parent_report: academyTemplate(
    'academy_weekly_parent_report',
    'This week’s Academy progress is ready',
    'A weekly parent summary. Detailed records stay in the portal.',
    'This week’s Academy progress is ready',
    [
      'Verified Academy activity was recorded this week.',
      'Open the family portal for the full progress view. This email does not include scores or assessment records.',
    ],
    false,
  ),
  academy_adventure_completed: academyTemplate(
    'academy_adventure_completed',
    'An Academy adventure was completed',
    'Celebrate the completed adventure in the family portal.',
    'An Academy adventure was completed',
    [
      'A verified adventure completion was recorded.',
      'Open the family portal to see certificates and next steps.',
    ],
    false,
  ),
  academy_courage_milestone: academyTemplate(
    'academy_courage_milestone',
    'A Courage milestone was reached',
    'A verified milestone is ready to view in the portal.',
    'A Courage milestone was reached',
    [
      'A verified Courage milestone was recorded for your learner.',
      'Open the family portal to view the milestone. This email does not include confidential records.',
    ],
    false,
  ),
  academy_facilitator_weekly: academyTemplate(
    'academy_facilitator_weekly',
    'This week’s classroom progress is ready',
    'A facilitator summary. Student records stay in the educator portal.',
    'This week’s classroom progress is ready',
    [
      'Verified classroom activity was recorded this week.',
      'Open the facilitator portal for roster progress. This email does not include student scores.',
    ],
    false,
  ),
  academy_access_expiring: academyTemplate(
    'academy_access_expiring',
    'Focus Flame Academy access is ending soon',
    'This is an account notice for the adult Academy contact.',
    'Focus Flame Academy access is ending soon',
    [
      'Academy access for this adult account is scheduled to end within seven days.',
      'Open the family portal to review the account. This is a necessary account communication.',
    ],
    true,
  ),
  academy_parent_digest: academyTemplate(
    'academy_parent_digest',
    'Your Academy notes for this week',
    'Related learning reminders are combined into one parent digest.',
    'Your Academy notes for this week',
    [
      'Several Academy reminders were ready for your family.',
      'They are combined here so you receive one note. Open the family portal for current progress.',
    ],
    false,
  ),
});

function resolveCampaignImageBlocks(edition = {}, mediaLibrary, origin) {
  if (Array.isArray(edition.imageBlocks)) {
    return sanitizeImageBlocks(edition.imageBlocks, mediaLibrary, origin || BRAND.site, 'courage_chronicle');
  }
  const images = approvedCampaignImages(mediaLibrary, origin || BRAND.site);
  const image = images.find((item) => item.id === edition.imageId)
    || images.find((item) => item.id === 'gallery-hardcover-cover')
    || images[0];
  return sanitizeImageBlocks([{
    id: 'courage_chronicle-image-1',
    assetId: image.id,
    url: image.url,
    alt: edition.imageAlt || image.alt || image.label,
    align: edition.imageAlign || 'center',
    href: edition.imageHref || '',
    width: edition.imageWidth || 552,
  }], mediaLibrary, origin || BRAND.site, 'courage_chronicle');
}

function courageChronicleTemplate(edition = {}, { mediaLibrary, origin, templateOverrides, contact, store, now } = {}) {
  if (Array.isArray(edition.contentBlocks) && edition.contentBlocks.length) {
    return renderNewsletter(edition, contact || { firstName: '{{firstName}}' }, { mediaLibrary, origin, templateOverrides, store, now });
  }
  const override = templateOverrides?.courage_chronicle || {};
  const subject = override.subject || edition.subject || 'The Courage Chronicle';
  const preheader = override.preheader || edition.preheader || 'The weekly Caiden’s Courage newsletter for opted-in adults.';
  const imageBlocks = resolveCampaignImageBlocks({
    ...edition,
    imageBlocks: override.imageBlocks !== undefined ? override.imageBlocks : edition.imageBlocks,
  }, mediaLibrary, origin);
  const product = APPROVED_PRODUCT_LINKS.find((item) => item.id === edition.productLinkId) || APPROVED_PRODUCT_LINKS[0];
  const discount = edition.discountCode ? `Current adult offer code: ${escapeHtml(edition.discountCode)}.` : '';
  const paragraphs = [
    edition.intro || 'This week’s Courage Chronicle is ready for adult family members, educators, and partners.',
    edition.body || 'Approved stories, classroom notes, and bookstore updates appear here after administrator review.',
    discount,
    edition.holidayNotice || '',
    `Read more: ${BRAND.site}${product.path}`,
  ].filter(Boolean);
  return {
    id: 'courage_chronicle',
    name: edition.name || 'The Courage Chronicle',
    subject,
    preheader,
    title: edition.headline || 'The Courage Chronicle',
    paragraphs,
    imageBlocks,
    imageUrl: imageBlocks[0]?.url,
    imageAlt: imageBlocks[0]?.alt,
    html: brandedEmailHtml({
      preheader,
      title: edition.headline || 'The Courage Chronicle',
      greeting: 'Hi {{firstName}},',
      paragraphs,
      imageBlocks,
      ctaLabel: product.label,
      ctaUrl: `${BRAND.site}${product.path || BOOKSTORE_PATH}`,
      unsubscribeUrl: `${BRAND.site}/.netlify/functions/engagement-unsubscribe?token={{unsubscribeToken}}`,
      transactional: false,
    }),
    text: ['Hi {{firstName}},', '', ...paragraphs, '', 'Unsubscribe: {{unsubscribeUrl}}'].join('\n'),
    classification: 'marketing',
    essential: false,
  };
}

function renderAcademyTemplate(templateId, contact = {}, { templateOverrides = {}, mediaLibrary, origin } = {}) {
  const base = ACADEMY_TEMPLATES[templateId];
  if (!base) return null;
  const override = templateOverrides[templateId] || {};
  const imageBlocks = sanitizeImageBlocks(
    override.imageBlocks !== undefined ? override.imageBlocks : base.imageBlocks,
    mediaLibrary,
    origin || BRAND.site,
    templateId,
  );
  const firstName = contact.firstName || 'Friend';
  const html = brandedEmailHtml({
    preheader: override.preheader || base.preheader,
    title: base.title,
    greeting: `Hi ${escapeHtml(firstName)},`,
    paragraphs: base.paragraphs,
    imageBlocks,
    ctaLabel: base.ctaLabel,
    ctaUrl: `${BRAND.site}${base.ctaPath}`,
    unsubscribeUrl: `${BRAND.site}/.netlify/functions/engagement-unsubscribe?token=preview`,
    transactional: base.essential === true,
  });
  const localized = origin ? html.split(BRAND.site).join(String(origin).replace(/\/$/, '')) : html;
  return {
    ...base,
    subject: override.subject || base.subject,
    preheader: override.preheader || base.preheader,
    imageBlocks,
    html: localized,
    text: String(base.text).replace(/\{\{firstName\}\}/g, firstName),
  };
}

function seedAcademyRecords(now = new Date('2026-12-21T18:00:00Z')) {
  const threeDaysAgo = new Date(now.getTime() - (3 * DAY_MS + 60 * 60 * 1000)).toISOString();
  const eightDaysAgo = new Date(now.getTime() - 8 * DAY_MS).toISOString();
  return {
    households: [
      {
        id: 'hh-academy-1',
        parentEmail: 'adult.academy@example.test',
        parentFirstName: 'Morgan',
        facilitatorEmail: 'educator.one@example.test',
        facilitatorFirstName: 'Casey',
        studentId: 'student-synth-1',
        studentDisplayName: 'Avery',
        programCode: 'FAM-SYNTH-1',
        verifiedParent: true,
        verifiedFacilitator: true,
        educationalOptIn: true,
        lastActivityAt: threeDaysAgo,
        lastActivitySource: 'kid_play_sessions.last_activity_at',
        assignedWeekId: 'week-2',
        weekCompleted: false,
        weekProgressSource: 'participant_week_progress',
        moduleResults: [{ skillArea: 'reading', completedAt: threeDaysAgo, source: 'module_results' }],
        rewardClaims: [{ rewardKey: 'courage-milestone', claimedAt: threeDaysAgo, source: 'player_reward_claims' }],
        entitlementEndsAt: new Date(now.getTime() + 5 * DAY_MS).toISOString(),
        entitlementSource: 'academy_entitlements.ends_at',
        timezone: 'America/Los_Angeles',
      },
      {
        id: 'hh-missing-activity',
        parentEmail: 'adult.idle@example.test',
        parentFirstName: 'Quinn',
        studentId: 'student-synth-2',
        studentDisplayName: 'Riley',
        programCode: 'FAM-SYNTH-2',
        verifiedParent: true,
        educationalOptIn: true,
        lastActivityAt: null,
        lastActivitySource: null,
        assignedWeekId: null,
        weekCompleted: null,
        moduleResults: [],
        rewardClaims: [],
        entitlementEndsAt: null,
        timezone: 'America/New_York',
      },
      {
        id: 'hh-unrelated',
        parentEmail: 'adult.prospect@example.test',
        parentFirstName: 'Jordan',
        studentId: 'student-synth-1',
        verifiedParent: false,
        educationalOptIn: true,
        lastActivityAt: eightDaysAgo,
        lastActivitySource: 'kid_play_sessions.last_activity_at',
      },
    ],
  };
}

function defaultAutomationConfig() {
  const journeys = [
    'welcome_caidens_courage',
    'beyond_the_pages',
    'welcome_focus_flame_academy',
    'reignite_your_flame',
    'classroom_courage',
    'referral_invitation',
    'school_partnership_follow_up',
    ...Object.keys(ACADEMY_AUTOMATIONS),
    'courage_chronicle',
  ];
  const legacyActive = new Set([
    'welcome_caidens_courage',
    'beyond_the_pages',
    'welcome_focus_flame_academy',
    'reignite_your_flame',
    'classroom_courage',
    'referral_invitation',
    'school_partnership_follow_up',
  ]);
  return Object.fromEntries(journeys.map((id) => [id, {
    id,
    enabled: legacyActive.has(id),
    status: legacyActive.has(id) ? 'Active' : 'Disabled',
    delayHours: ACADEMY_AUTOMATIONS[id]?.defaultDelayHours ?? 0,
    frequency: id === 'courage_chronicle' || id.includes('weekly') ? 'weekly' : 'event',
    audience: id.startsWith('academy_facilitator') ? 'verified_facilitator' : 'verified_adult',
    templateId: id,
  }]));
}

function daysBetween(later, earlier) {
  const end = Date.parse(later);
  const start = Date.parse(earlier);
  if (!Number.isFinite(end) || !Number.isFinite(start)) return null;
  return (end - start) / DAY_MS;
}

function evaluateAcademyTrigger(automationId, household, now = new Date()) {
  if (!household) return { eligible: false, reason: 'missing_household' };
  if (automationId !== 'academy_facilitator_weekly' && household.verifiedParent !== true) {
    return { eligible: false, reason: 'unverified_parent_relationship' };
  }
  if (automationId === 'academy_facilitator_weekly' && household.verifiedFacilitator !== true) {
    return { eligible: false, reason: 'unverified_facilitator_relationship' };
  }
  if (ACADEMY_AUTOMATIONS[automationId]?.classification === 'educational' && household.educationalOptIn !== true) {
    return { eligible: false, reason: 'educational_preference_missing' };
  }

  if (automationId === 'academy_inactive_3d' || automationId === 'academy_inactive_7d') {
    if (!household.lastActivityAt || !household.lastActivitySource) {
      return { eligible: false, reason: 'missing_activity_data' };
    }
    const idleDays = daysBetween(now.toISOString(), household.lastActivityAt);
    if (idleDays == null) return { eligible: false, reason: 'missing_activity_data' };
    if (automationId === 'academy_inactive_3d' && idleDays < 3) return { eligible: false, reason: 'not_inactive_3d' };
    if (automationId === 'academy_inactive_7d' && idleDays < 7) return { eligible: false, reason: 'not_inactive_7d' };
    if (automationId === 'academy_inactive_3d' && idleDays >= 7) return { eligible: false, reason: 'superseded_by_7d' };
    return { eligible: true, reason: 'eligible' };
  }

  if (automationId === 'academy_incomplete_adventure') {
    if (!household.assignedWeekId || household.weekCompleted == null || !household.weekProgressSource) {
      return { eligible: false, reason: 'missing_assignment_data' };
    }
    return household.weekCompleted === false
      ? { eligible: true, reason: 'eligible' }
      : { eligible: false, reason: 'adventure_complete' };
  }

  if (automationId === 'academy_reading_practice') {
    const reading = (household.moduleResults || []).find((row) => row.skillArea === 'reading' && row.source === 'module_results');
    if (!reading) return { eligible: false, reason: 'missing_reading_results' };
    return { eligible: true, reason: 'eligible' };
  }

  if (automationId === 'academy_weekly_parent_report') {
    if (!household.lastActivityAt || !household.lastActivitySource) {
      return { eligible: false, reason: 'missing_progress_data' };
    }
    const recent = daysBetween(now.toISOString(), household.lastActivityAt);
    return recent != null && recent <= 7
      ? { eligible: true, reason: 'eligible' }
      : { eligible: false, reason: 'no_verified_weekly_progress' };
  }

  if (automationId === 'academy_adventure_completed') {
    if (household.weekCompleted !== true || !household.weekProgressSource) {
      return { eligible: false, reason: household.weekCompleted == null ? 'missing_completion_data' : 'adventure_incomplete' };
    }
    return { eligible: true, reason: 'eligible' };
  }

  if (automationId === 'academy_courage_milestone') {
    if (!(household.rewardClaims || []).length) return { eligible: false, reason: 'missing_milestone_data' };
    return { eligible: true, reason: 'eligible' };
  }

  if (automationId === 'academy_facilitator_weekly') {
    if (!household.lastActivityAt || !household.programCode) {
      return { eligible: false, reason: 'missing_classroom_activity' };
    }
    return { eligible: true, reason: 'eligible' };
  }

  if (automationId === 'academy_access_expiring') {
    if (!household.entitlementEndsAt || !household.entitlementSource) {
      return { eligible: false, reason: 'missing_entitlement_data' };
    }
    const remaining = daysBetween(household.entitlementEndsAt, now.toISOString());
    return remaining != null && remaining >= 0 && remaining <= 7
      ? { eligible: true, reason: 'eligible' }
      : { eligible: false, reason: 'access_not_expiring' };
  }

  return { eligible: false, reason: 'unknown_automation' };
}

function campaignAudience(store, campaign) {
  const contacts = store.contacts || [];
  return contacts.filter((contact) => {
    if (contact.isChild) return false;
    if (isStudentSchoolEmail(contact.email) || contact.role === 'student') return false;
    if (campaign.segment === 'verified_book_purchaser') return contact.verifiedPurchase === true;
    if (campaign.segment === 'academy_adult_member') return Boolean(contact.academyActivatedAt);
    if (campaign.segment === 'educator') return ['educator', 'school_prospect', 'institutional_partner'].includes(contact.classification);
    if (campaign.segment === 'consented_adults') return contact.marketingConsent === true && !contact.unsubscribedAt;
    return contact.marketingConsent === true && !contact.unsubscribedAt;
  });
}

function renderCampaign(campaign, contact = {}, { mediaLibrary, origin, store, now } = {}) {
  const template = campaign.templateId === 'courage_chronicle' || campaign.kind === 'newsletter'
    ? courageChronicleTemplate(campaign, { mediaLibrary, origin, contact, store, now })
    : courageChronicleTemplate({ ...campaign, subject: campaign.subject, preheader: campaign.preheader }, { mediaLibrary, origin, contact, store, now });
  const firstName = contact.firstName || 'Friend';
  const html = String(template.html).replace(/\{\{firstName\}\}/g, escapeHtml(firstName));
  return {
    ...template,
    subject: campaign.subject || template.subject,
    preheader: campaign.preheader || template.preheader,
    html: origin ? html.split(BRAND.site).join(String(origin).replace(/\/$/, '')) : html,
    text: String(template.text).replace(/\{\{firstName\}\}/g, firstName),
  };
}

function createCampaign(store, input, now = new Date()) {
  store.campaigns = store.campaigns || [];
  const campaign = {
    id: `campaign-${store.campaigns.length + 1}`,
    name: String(input.name || 'Untitled campaign').slice(0, 120),
    kind: input.kind === 'newsletter' ? 'newsletter' : 'promotional',
    status: 'Draft',
    segment: input.segment || 'consented_adults',
    templateId: input.templateId || (input.kind === 'newsletter' ? 'courage_chronicle' : 'courage_chronicle'),
    subject: input.subject || (input.kind === 'newsletter' ? 'The Courage Chronicle' : 'Caiden’s Courage update'),
    preheader: input.preheader || '',
    imageId: input.imageId || 'gallery-hardcover-cover',
    imageBlocks: Array.isArray(input.imageBlocks) ? input.imageBlocks : undefined,
    imageAlign: input.imageAlign || 'center',
    imageHref: input.imageHref || '',
    imageAlt: input.imageAlt || '',
    imageWidth: input.imageWidth || 552,
    deliveredImageUrls: [],
    productLinkId: input.productLinkId || 'bookstore',
    discountCode: input.discountCode || '',
    intro: input.intro || '',
    body: input.body || '',
    reviewed: input.reviewed === true,
    scheduledFor: input.scheduledFor || null,
    recurrence: input.kind === 'newsletter' ? 'weekly' : 'once',
    createdAt: now.toISOString(),
    history: [],
  };
  store.campaigns.push(campaign);
  return { ok: true, campaign };
}

function scheduleCampaign(store, campaignId, scheduledFor, now = new Date()) {
  const campaign = (store.campaigns || []).find((row) => row.id === campaignId);
  if (!campaign) return { ok: false, error: 'campaign_not_found' };
  if (campaign.kind === 'promotional' && campaign.reviewed !== true) {
    return { ok: false, error: 'unreviewed_promotional_content' };
  }
  if (campaign.kind === 'newsletter' && campaign.reviewed !== true) {
    return { ok: false, error: 'unreviewed_newsletter_content' };
  }
  if (campaign.kind === 'newsletter') {
    const week = campaign.weekKey;
    if (newsletterAlreadyDelivered(store, week)) {
      return { ok: false, error: 'duplicate_weekly_delivery' };
    }
    const duplicate = (store.campaigns || []).find((row) => (
      row.id !== campaign.id
      && row.kind === 'newsletter'
      && row.weekKey === week
      && ['Scheduled', 'Active', 'Delivered'].includes(row.status)
    ));
    if (duplicate) return { ok: false, error: 'duplicate_weekly_delivery' };
    for (const row of store.campaigns || []) {
      if (row.id !== campaign.id && row.kind === 'newsletter' && row.weekKey === week && row.creationMode === 'automatic') {
        row.status = 'Suppressed';
        row.suppressedReason = 'custom_newsletter_for_week';
      }
    }
  }
  campaign.status = 'Scheduled';
  campaign.scheduledFor = scheduledFor
    || campaign.plannedSendAt
    || (campaign.kind === 'newsletter' ? wednesdayTenAmIso(now) : now.toISOString());
  const preview = renderCampaign(campaign, { firstName: 'Friend' }, { mediaLibrary: store.emailMedia, store });
  campaign.imageBlocks = preview.imageBlocks;
  campaign.deliveredImageUrls = (preview.imageBlocks || []).map((block) => block.url);
  return { ok: true, campaign };
}

function cancelCampaign(store, campaignId) {
  const campaign = (store.campaigns || []).find((row) => row.id === campaignId);
  if (!campaign) return { ok: false, error: 'campaign_not_found' };
  campaign.status = 'Completed';
  campaign.cancelledAt = new Date().toISOString();
  return { ok: true, campaign };
}

function nextSchedulerRun(now = new Date()) {
  return new Date(now.getTime() + 15 * 60 * 1000).toISOString();
}

function schedulerHealth(store, now = new Date()) {
  const queue = store.queue || [];
  return {
    lastSuccessfulRun: store.scheduler?.lastSuccessfulRun || null,
    nextScheduledRun: store.scheduler?.nextScheduledRun || nextSchedulerRun(now),
    pending: queue.filter((job) => ['Scheduled', 'Active', 'Claimed'].includes(job.status)).length,
    failed: queue.filter((job) => job.status === 'Failed').length,
    suppressed: queue.filter((job) => job.status === 'Suppressed').length,
    emergencyStop: store.engagementEmergencyStop === true,
    healthy: store.scheduler?.lastError ? false : true,
  };
}

module.exports = {
  ACADEMY_AUTOMATIONS,
  ACADEMY_TEMPLATES,
  APPROVED_IMAGES,
  APPROVED_PRODUCT_LINKS,
  campaignAudience,
  cancelCampaign,
  courageChronicleTemplate,
  createCampaign,
  renderAcademyTemplate,
  defaultAutomationConfig,
  evaluateAcademyTrigger,
  findDuplicate,
  inQuietHours,
  nextQuietHoursEnd,
  nextSchedulerRun,
  normalizeEmail,
  renderCampaign,
  renderNewsletter,
  scheduleCampaign,
  schedulerHealth,
  seedAcademyRecords,
};
