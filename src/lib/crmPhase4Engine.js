'use strict';

const {
  BRAND,
  brandedEmailHtml,
  escapeHtml,
} = require('./crmEmailDesign');
const {
  findDuplicate,
  inQuietHours,
  nextQuietHoursEnd,
  normalizeEmail,
} = require('./crmPhase2Engine');

const DAY_MS = 24 * 60 * 60 * 1000;
const APPROVED_IMAGES = Object.freeze([
  { id: 'cover', label: 'Book cover', url: BRAND.coverUrl },
  { id: 'opened', label: 'Opened book', url: BRAND.bookUrl },
  { id: 'character', label: 'Caiden portrait', url: BRAND.characterUrl },
]);
const APPROVED_PRODUCT_LINKS = Object.freeze([
  { id: 'bookstore', label: 'Bookstore', path: '/bookstore' },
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
  const html = brandedEmailHtml({
    preheader,
    title,
    greeting: 'Hi {{firstName}},',
    paragraphs,
    imageUrl: BRAND.characterUrl,
    imageAlt: 'Caiden from Caiden’s Courage',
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

function courageChronicleTemplate(edition = {}) {
  const subject = edition.subject || 'The Courage Chronicle';
  const preheader = edition.preheader || 'The weekly Caiden’s Courage newsletter for opted-in adults.';
  const image = APPROVED_IMAGES.find((item) => item.id === edition.imageId) || APPROVED_IMAGES[0];
  const product = APPROVED_PRODUCT_LINKS.find((item) => item.id === edition.productLinkId) || APPROVED_PRODUCT_LINKS[0];
  const discount = edition.discountCode ? `Current adult offer code: ${escapeHtml(edition.discountCode)}.` : '';
  const paragraphs = [
    edition.intro || 'This week’s Courage Chronicle is ready for adult family members, educators, and partners.',
    edition.body || 'Approved stories, classroom notes, and bookstore updates appear here after administrator review.',
    discount,
    `Read more: ${BRAND.site}${product.path}`,
  ].filter(Boolean);
  return {
    id: 'courage_chronicle',
    name: 'The Courage Chronicle',
    subject,
    preheader,
    html: brandedEmailHtml({
      preheader,
      title: 'The Courage Chronicle',
      greeting: 'Hi {{firstName}},',
      paragraphs,
      imageUrl: image.url,
      imageAlt: image.label,
      ctaLabel: product.label,
      ctaUrl: `${BRAND.site}${product.path}`,
      unsubscribeUrl: `${BRAND.site}/.netlify/functions/engagement-unsubscribe?token={{unsubscribeToken}}`,
      transactional: false,
    }),
    text: ['Hi {{firstName}},', '', ...paragraphs, '', 'Unsubscribe: {{unsubscribeUrl}}'].join('\n'),
    classification: 'marketing',
    essential: false,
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
    ...Object.keys(ACADEMY_AUTOMATIONS),
    'courage_chronicle',
  ];
  const legacyActive = new Set([
    'welcome_caidens_courage',
    'beyond_the_pages',
    'welcome_focus_flame_academy',
    'reignite_your_flame',
    'classroom_courage',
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
    if (campaign.segment === 'verified_book_purchaser') return contact.verifiedPurchase === true;
    if (campaign.segment === 'academy_adult_member') return Boolean(contact.academyActivatedAt);
    if (campaign.segment === 'educator') return ['educator', 'school_prospect', 'institutional_partner'].includes(contact.classification);
    if (campaign.segment === 'consented_adults') return contact.marketingConsent === true && !contact.unsubscribedAt;
    return contact.marketingConsent === true && !contact.unsubscribedAt;
  });
}

function renderCampaign(campaign, contact = {}) {
  const template = campaign.templateId === 'courage_chronicle' || campaign.kind === 'newsletter'
    ? courageChronicleTemplate(campaign)
    : courageChronicleTemplate({ ...campaign, subject: campaign.subject, preheader: campaign.preheader });
  const firstName = contact.firstName || 'Friend';
  return {
    ...template,
    subject: campaign.subject || template.subject,
    preheader: campaign.preheader || template.preheader,
    html: String(template.html).replace(/\{\{firstName\}\}/g, escapeHtml(firstName)),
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
    imageId: input.imageId || 'cover',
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
  campaign.status = 'Scheduled';
  campaign.scheduledFor = scheduledFor || now.toISOString();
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
  defaultAutomationConfig,
  evaluateAcademyTrigger,
  findDuplicate,
  inQuietHours,
  nextQuietHoursEnd,
  nextSchedulerRun,
  normalizeEmail,
  renderCampaign,
  scheduleCampaign,
  schedulerHealth,
  seedAcademyRecords,
};
