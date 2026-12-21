'use strict';

const { BRAND } = require('./crmEmailDesign');

const US_JURISDICTIONS = Object.freeze([
  ['AL', 'Alabama', 'America/Chicago'], ['AK', 'Alaska', 'America/Anchorage'], ['AZ', 'Arizona', 'America/Phoenix'],
  ['AR', 'Arkansas', 'America/Chicago'], ['CA', 'California', 'America/Los_Angeles'], ['CO', 'Colorado', 'America/Denver'],
  ['CT', 'Connecticut', 'America/New_York'], ['DE', 'Delaware', 'America/New_York'], ['DC', 'Washington, D.C.', 'America/New_York'],
  ['FL', 'Florida', 'America/New_York'], ['GA', 'Georgia', 'America/New_York'], ['HI', 'Hawaii', 'Pacific/Honolulu'],
  ['ID', 'Idaho', 'America/Boise'], ['IL', 'Illinois', 'America/Chicago'], ['IN', 'Indiana', 'America/Indiana/Indianapolis'],
  ['IA', 'Iowa', 'America/Chicago'], ['KS', 'Kansas', 'America/Chicago'], ['KY', 'Kentucky', 'America/New_York'],
  ['LA', 'Louisiana', 'America/Chicago'], ['ME', 'Maine', 'America/New_York'], ['MD', 'Maryland', 'America/New_York'],
  ['MA', 'Massachusetts', 'America/New_York'], ['MI', 'Michigan', 'America/Detroit'], ['MN', 'Minnesota', 'America/Chicago'],
  ['MS', 'Mississippi', 'America/Chicago'], ['MO', 'Missouri', 'America/Chicago'], ['MT', 'Montana', 'America/Denver'],
  ['NE', 'Nebraska', 'America/Chicago'], ['NV', 'Nevada', 'America/Los_Angeles'], ['NH', 'New Hampshire', 'America/New_York'],
  ['NJ', 'New Jersey', 'America/New_York'], ['NM', 'New Mexico', 'America/Denver'], ['NY', 'New York', 'America/New_York'],
  ['NC', 'North Carolina', 'America/New_York'], ['ND', 'North Dakota', 'America/Chicago'], ['OH', 'Ohio', 'America/New_York'],
  ['OK', 'Oklahoma', 'America/Chicago'], ['OR', 'Oregon', 'America/Los_Angeles'], ['PA', 'Pennsylvania', 'America/New_York'],
  ['RI', 'Rhode Island', 'America/New_York'], ['SC', 'South Carolina', 'America/New_York'], ['SD', 'South Dakota', 'America/Chicago'],
  ['TN', 'Tennessee', 'America/Chicago'], ['TX', 'Texas', 'America/Chicago'], ['UT', 'Utah', 'America/Denver'],
  ['VT', 'Vermont', 'America/New_York'], ['VA', 'Virginia', 'America/New_York'], ['WA', 'Washington', 'America/Los_Angeles'],
  ['WV', 'West Virginia', 'America/New_York'], ['WI', 'Wisconsin', 'America/Chicago'], ['WY', 'Wyoming', 'America/Denver'],
]);

const PRIORITY_STATES = Object.freeze(['GA', 'SC', 'CA']);

const RESEARCH_CATEGORIES = Object.freeze([
  'elementary_middle_school',
  'school_district',
  'after_school_program',
  'summer_camp',
  'library',
  'independent_bookstore',
  'literacy_organization',
  'neurodiversity_organization',
  'homeschool_association',
  'educational_nonprofit',
  'youth_development',
  'education_creator',
  'book_reviewer',
  'podcast',
  'community_organization',
]);

const PIPELINE_STAGES = Object.freeze([
  'Discovered',
  'Qualified',
  'Outreach pending',
  'Contacted',
  'Responded',
  'Meeting scheduled',
  'Quote requested',
  'Converted',
  'Follow-up required',
  'Closed',
]);

const OUTREACH_CTAS = Object.freeze([
  { id: 'explore_site', label: 'Explore Caiden’s Courage', path: '/' },
  { id: 'academy', label: 'Discover Focus Flame Academy', path: '/portal' },
  { id: 'pricing', label: 'Request educational pricing', path: '/contact' },
  { id: 'sample', label: 'Request a sample', path: '/contact' },
  { id: 'meeting', label: 'Schedule an introductory meeting', path: '/contact' },
  { id: 'partnership', label: 'Explore a school partnership', path: '/contact' },
]);

const PERMITTED_SOURCES = Object.freeze([
  { id: 'nces_ccd', label: 'NCES Common Core of Data school directory', url: 'https://nces.ed.gov/ccd/schoolsearch/' },
  { id: 'imls_pls', label: 'IMLS Public Libraries Survey', url: 'https://www.imls.gov/research-evaluation/data-collection/public-libraries-survey' },
  { id: 'state_doe', label: 'Official state education agency directories', url: 'https://www.ed.gov/contact-us/state-contacts' },
  { id: 'org_website', label: 'Official organization websites', url: 'https://caidenscourage.com/' },
]);

const CONSUMER_MAILBOXES = Object.freeze(['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com']);
const MAX_OUTREACH_PER_PROSPECT_30D = 3;

function safeText(value, max = 240) {
  const text = String(value || '').trim();
  return text ? text.slice(0, max) : '';
}

function jurisdictionByCode(code) {
  return US_JURISDICTIONS.find((row) => row[0] === code) || null;
}

function timezoneForState(code) {
  return jurisdictionByCode(code)?.[2] || 'America/Los_Angeles';
}

function prospectKey(prospect) {
  return [safeText(prospect.organizationName, 120).toLowerCase(), safeText(prospect.state, 8).toUpperCase(), safeText(prospect.website, 180).toLowerCase()].join('|');
}

function isStudentSchoolEmail(email) {
  const value = String(email || '').toLowerCase();
  return /\.k12\.[a-z]{2}\.us$/.test(value)
    || /(^|[._-])(student|pupil|scholar)([._-]|@)/.test(value)
    || /@students?\./.test(value);
}

function isConsumerMailbox(email) {
  const domain = String(email || '').toLowerCase().split('@')[1] || '';
  return CONSUMER_MAILBOXES.includes(domain);
}

function isSocialHarvest(source = {}) {
  const channel = String(source.channel || source.sourceType || '').toLowerCase();
  return ['social_media', 'social_listening_personal', 'forum_dm'].includes(channel);
}

function qualifyProspect(input = {}) {
  const organizationName = safeText(input.organizationName, 140);
  const state = safeText(input.state, 8).toUpperCase();
  const website = safeText(input.website, 200);
  const sourceUrl = safeText(input.sourceUrl, 240);
  const contactEmail = safeText(input.contactEmail, 120).toLowerCase();
  if (!organizationName || !jurisdictionByCode(state) || !website || !sourceUrl) {
    return { ok: false, error: 'incomplete_public_record' };
  }
  if (input.country && input.country !== 'US') {
    return { ok: false, error: 'international_expansion_not_enabled' };
  }
  if (isSocialHarvest(input)) return { ok: false, error: 'social_harvest_rejected' };
  if (contactEmail && isStudentSchoolEmail(contactEmail)) return { ok: false, error: 'student_email_rejected' };
  if (contactEmail && isConsumerMailbox(contactEmail) && input.professionalContact !== true) {
    return { ok: false, error: 'consumer_email_rejected' };
  }
  if (input.inferredHealthCondition === true) return { ok: false, error: 'health_inference_rejected' };
  return { ok: true };
}

function categoryLabel(category) {
  return String(category || '').replace(/_/g, ' ');
}

function recommendedCta(category) {
  if (['elementary_middle_school', 'school_district', 'after_school_program', 'homeschool_association'].includes(category)) {
    return OUTREACH_CTAS.find((item) => item.id === 'partnership');
  }
  if (['library', 'literacy_organization', 'independent_bookstore'].includes(category)) {
    return OUTREACH_CTAS.find((item) => item.id === 'sample');
  }
  if (category === 'neurodiversity_organization' || category === 'educational_nonprofit') {
    return OUTREACH_CTAS.find((item) => item.id === 'academy');
  }
  return OUTREACH_CTAS.find((item) => item.id === 'explore_site');
}

function outreachDraftFor(prospect) {
  const cta = recommendedCta(prospect.category);
  return {
    subject: `${prospect.organizationName}: a Courage partnership conversation`,
    body: [
      `Hello ${prospect.contactRole || 'team'},`,
      '',
      `I am writing to ${prospect.organizationName} in ${prospect.location} because your work in ${categoryLabel(prospect.category)} aligns with Caiden’s Courage.`,
      prospect.relevance,
      '',
      `${cta.label}: ${BRAND.site}${cta.path}`,
      '',
      'This draft stays unsent until an administrator approves outreach. Discovered organizations are not added to the newsletter list.',
    ].join('\n'),
    ctaLabel: cta.label,
    ctaUrl: `${BRAND.site}${cta.path}`,
    approved: false,
    sent: false,
  };
}

function seedProspectFor(stateCode, category, index, now) {
  const jurisdiction = jurisdictionByCode(stateCode);
  const priority = PRIORITY_STATES.includes(stateCode);
  const source = category === 'library' ? PERMITTED_SOURCES[1] : (category.includes('school') || category === 'school_district' ? PERMITTED_SOURCES[0] : PERMITTED_SOURCES[2]);
  const prospect = {
    id: `prospect-${stateCode.toLowerCase()}-${category}-${index}`,
    organizationName: `Synthetic ${jurisdiction[1]} ${categoryLabel(category)}`,
    location: `${jurisdiction[1]}, US`,
    state: stateCode,
    country: 'US',
    timezone: jurisdiction[2],
    website: `https://example.test/${stateCode.toLowerCase()}/${category}`,
    contactEmail: `partnerships.${stateCode.toLowerCase()}.${category}@example.test`,
    contactRole: 'Public partnerships desk',
    professionalContact: true,
    sourceUrl: source.url,
    sourceName: source.label,
    category,
    partnershipOpportunity: category.includes('school') || category === 'school_district' ? 'School partnership and educational pricing' : 'Community or educational collaboration',
    relevance: `This synthetic ${categoryLabel(category)} record stands in for a permitted public-directory listing in ${jurisdiction[1]}.`,
    recommendedAction: priority ? 'Prioritize administrator review because of established state relationships.' : 'Review after priority-state prospects.',
    recommendedOutreachMessage: '',
    status: priority ? 'Qualified' : 'Discovered',
    discoveredAt: now.toISOString(),
    priority,
    newsletterSubscriber: false,
    outreachCount30d: 0,
  };
  prospect.outreachDraft = outreachDraftFor(prospect);
  prospect.recommendedOutreachMessage = prospect.outreachDraft.body;
  return prospect;
}

function seedNationwideProspects(now = new Date()) {
  const prospects = [];
  US_JURISDICTIONS.forEach(([code], index) => {
    const category = RESEARCH_CATEGORIES[index % RESEARCH_CATEGORIES.length];
    prospects.push(seedProspectFor(code, category, 1, now));
  });
  PRIORITY_STATES.forEach((code) => {
    RESEARCH_CATEGORIES.slice(0, 6).forEach((category, index) => {
      if (!prospects.some((row) => row.state === code && row.category === category)) {
        prospects.push(seedProspectFor(code, category, index + 2, now));
      }
    });
  });
  return prospects;
}

function ensureGrowthCollections(store, now = new Date()) {
  store.growth = store.growth || {};
  store.growth.prospects = store.growth.prospects || seedNationwideProspects(now);
  store.growth.outreach = store.growth.outreach || [];
  store.growth.reports = store.growth.reports || [];
  store.growth.config = store.growth.config || {
    nationwide: true,
    priorityStates: [...PRIORITY_STATES],
    internationalEnabled: false,
    liveDiscovery: false,
    liveOutreach: false,
    jurisdictions: US_JURISDICTIONS.map(([code, name]) => ({ code, name })),
    communicationRequirements: {
      unitedStates: 'CAN-SPAM: honor unsubscribe, identify the sender, and use a physical mailing address before any live institutional send.',
      international: 'International outreach stays disabled until CASL, GDPR, and local consent rules are reviewed for each country.',
    },
  };
  store.growth.revenueJourneys = store.growth.revenueJourneys || defaultRevenueJourneys();
  store.growth.starterKit = store.growth.starterKit || {
    id: 'courage_starter_kit',
    name: 'Courage Starter Kit',
    status: 'proposed',
    requiresAdultOptIn: true,
    autoSubscribe: false,
    resources: ['graphic novel overview', 'family reading prompt', 'Focus Flame Academy introduction'],
  };
  return store.growth;
}

function defaultRevenueJourneys() {
  return [
    { id: 'workbook_recommendation', name: 'Book-to-workbook recommendation', status: 'draft', audience: 'verified_book_purchaser' },
    { id: 'academy_introduction', name: 'Academy introduction', status: 'draft', audience: 'verified_book_purchaser' },
    { id: 'referral_invitation', name: 'Referral invitation', status: 'draft', audience: 'consented_adults' },
    { id: 'school_reorder', name: 'School reorder reminder', status: 'draft', audience: 'institutional_partner' },
    { id: 'quote_follow_up', name: 'Quote follow-up', status: 'draft', audience: 'institutional_partner' },
    { id: 'author_visit', name: 'Author visit opportunity', status: 'draft', audience: 'educator' },
    { id: 'product_announcement', name: 'New product announcement', status: 'draft', audience: 'consented_adults' },
  ];
}

function findProspect(store, prospectId) {
  return (store.growth?.prospects || []).find((row) => row.id === prospectId) || null;
}

function addProspect(store, input, now = new Date()) {
  ensureGrowthCollections(store, now);
  const qualified = qualifyProspect(input);
  if (!qualified.ok) return qualified;
  const key = prospectKey(input);
  if (store.growth.prospects.some((row) => prospectKey(row) === key)) {
    return { ok: false, error: 'duplicate_prospect' };
  }
  const prospect = {
    ...input,
    id: input.id || `prospect-${store.growth.prospects.length + 1}`,
    status: 'Discovered',
    discoveredAt: now.toISOString(),
    newsletterSubscriber: false,
    outreachCount30d: 0,
    timezone: input.timezone || timezoneForState(input.state),
  };
  prospect.outreachDraft = outreachDraftFor(prospect);
  prospect.recommendedOutreachMessage = prospect.outreachDraft.body;
  store.growth.prospects.push(prospect);
  return { ok: true, prospect };
}

function advancePipeline(store, prospectId, status, now = new Date()) {
  const prospect = findProspect(store, prospectId);
  if (!prospect) return { ok: false, error: 'prospect_not_found' };
  if (!PIPELINE_STAGES.includes(status)) return { ok: false, error: 'invalid_pipeline_stage' };
  prospect.status = status;
  prospect.updatedAt = now.toISOString();
  return { ok: true, prospect };
}

function prepareOutreach(store, prospectId, now = new Date()) {
  const prospect = findProspect(store, prospectId);
  if (!prospect) return { ok: false, error: 'prospect_not_found' };
  if (prospect.newsletterSubscriber === true) return { ok: false, error: 'prospect_newsletter_separation' };
  if ((store.suppressions || []).some((row) => row.email === prospect.contactEmail) || prospect.unsubscribedAt) {
    return { ok: false, error: 'suppressed_contact' };
  }
  prospect.outreachDraft = outreachDraftFor(prospect);
  prospect.recommendedOutreachMessage = prospect.outreachDraft.body;
  prospect.status = 'Outreach pending';
  prospect.updatedAt = now.toISOString();
  store.growth.outreach.unshift({
    id: `outreach-${store.growth.outreach.length + 1}`,
    prospectId,
    status: 'pending_review',
    createdAt: now.toISOString(),
    sent: false,
  });
  return { ok: true, prospect, draft: prospect.outreachDraft };
}

function approveOutreach(store, prospectId, now = new Date()) {
  const prospect = findProspect(store, prospectId);
  if (!prospect) return { ok: false, error: 'prospect_not_found' };
  if ((store.suppressions || []).some((row) => row.email === prospect.contactEmail)) {
    return { ok: false, error: 'suppressed_contact' };
  }
  if ((prospect.outreachCount30d || 0) >= MAX_OUTREACH_PER_PROSPECT_30D) {
    return { ok: false, error: 'outreach_limit_reached' };
  }
  prospect.outreachDraft = { ...(prospect.outreachDraft || outreachDraftFor(prospect)), approved: true, sent: false };
  prospect.status = 'Outreach pending';
  prospect.updatedAt = now.toISOString();
  return { ok: true, prospect, sendsEnabled: false, reason: 'live_outreach_requires_approval' };
}

function cancelOutreach(store, prospectId, now = new Date()) {
  const prospect = findProspect(store, prospectId);
  if (!prospect) return { ok: false, error: 'prospect_not_found' };
  prospect.status = 'Closed';
  prospect.cancelledAt = now.toISOString();
  if (prospect.outreachDraft) prospect.outreachDraft.cancelled = true;
  return { ok: true, prospect };
}

function scheduleFollowUp(store, prospectId, followUpAt, now = new Date()) {
  const prospect = findProspect(store, prospectId);
  if (!prospect) return { ok: false, error: 'prospect_not_found' };
  prospect.status = 'Follow-up required';
  prospect.followUpAt = followUpAt || new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  prospect.updatedAt = now.toISOString();
  return { ok: true, prospect, sendsEnabled: false };
}

function recordResponse(store, prospectId, now = new Date()) {
  const prospect = findProspect(store, prospectId);
  if (!prospect) return { ok: false, error: 'prospect_not_found' };
  prospect.status = 'Responded';
  prospect.respondedAt = now.toISOString();
  prospect.updatedAt = now.toISOString();
  return { ok: true, prospect };
}

function unsubscribeProspect(store, prospectId, now = new Date()) {
  const prospect = findProspect(store, prospectId);
  if (!prospect) return { ok: false, error: 'prospect_not_found' };
  prospect.unsubscribedAt = now.toISOString();
  prospect.status = 'Closed';
  prospect.newsletterSubscriber = false;
  store.suppressions = store.suppressions || [];
  if (prospect.contactEmail && !store.suppressions.some((row) => row.email === prospect.contactEmail && row.reason === 'unsubscribed')) {
    store.suppressions.push({ email: prospect.contactEmail, reason: 'unsubscribed', at: now.toISOString() });
  }
  if (prospect.outreachDraft) prospect.outreachDraft.cancelled = true;
  return { ok: true, prospect };
}

function prepareDueFollowUps(store, now = new Date()) {
  const growth = ensureGrowthCollections(store, now);
  const prepared = [];
  for (const prospect of growth.prospects) {
    if (prospect.status !== 'Follow-up required') continue;
    if (!prospect.followUpAt || Date.parse(prospect.followUpAt) > now.getTime()) continue;
    const result = prepareOutreach(store, prospect.id, now);
    if (result.ok) prepared.push(prospect.id);
  }
  return { ok: true, prepared, sendsEnabled: false };
}

function runGrowthDiscovery(store, now = new Date(), { state } = {}) {
  const growth = ensureGrowthCollections(store, now);
  const discovered = growth.prospects.filter((prospect) => !state || prospect.state === state);
  growth.lastDiscoveryAt = now.toISOString();
  growth.lastDiscoveryCount = discovered.length;
  return {
    ok: true,
    nationwide: true,
    liveDiscovery: false,
    discovered: discovered.length,
    priorityStates: PRIORITY_STATES,
    jurisdictions: US_JURISDICTIONS.length,
  };
}

function verifiedMetric(value, source, available = true) {
  return available
    ? { value, display: String(value), source, available: true }
    : { value: null, display: 'Unavailable', source, available: false };
}

function buildGrowthAnalytics(store) {
  const { buildAnalytics } = require('./crmPhase2Engine');
  const deliveries = store.deliveries || [];
  const contacts = (store.contacts || []).filter((contact) => !contact.isChild);
  const prospects = store.growth?.prospects || [];
  const purchases = contacts.filter((contact) => contact.verifiedPurchase === true);
  const activations = contacts.filter((contact) => contact.academyActivatedAt);
  const converted = prospects.filter((prospect) => prospect.status === 'Converted');
  const business = buildAnalytics(store, { live: store.mode === 'live' });
  return {
    campaignDelivery: verifiedMetric(deliveries.filter((row) => ['Delivered', 'delivered', 'sent'].includes(row.status)).length, 'synthetic_preview.email_delivery_logs'),
    clicks: verifiedMetric(deliveries.filter((row) => row.clickedAt).length, 'synthetic_preview.provider_delivery_events'),
    subscriberGrowth: verifiedMetric(contacts.filter((contact) => contact.marketingConsent === true).length, 'synthetic_preview.contacts'),
    verifiedPurchases: verifiedMetric(purchases.length, 'synthetic_preview.bookstore_orders'),
    revenueAttribution: business.revenue,
    academyActivation: verifiedMetric(activations.length, 'synthetic_preview.academy_bundle_claims'),
    repeatPurchases: verifiedMetric(contacts.filter((contact) => (contact.purchaseHistory || []).length > 1).length, 'synthetic_preview.bookstore_orders'),
    institutionalConversion: verifiedMetric(converted.length, 'synthetic_preview.growth_pipeline'),
    bookSales: business.bookSales,
    workbookSales: business.workbookSales,
    revenue: business.revenue,
    newSubscribers: business.newSubscribers,
    returningFamilies: business.returningFamilies,
    emailsDelivered: business.emailsDelivered,
    clickThroughRate: business.clickThroughRate,
    campaignConversions: business.campaignConversions,
    institutionalLeads: business.institutionalLeads,
    quoteRequests: business.quoteRequests,
    schoolPartnershipConversions: business.schoolPartnershipConversions,
    academyActivations: business.academyActivations,
  };
}

function generateWeeklyReport(store, now = new Date()) {
  const growth = ensureGrowthCollections(store, now);
  if (growth.reports[0] && now.getTime() - Date.parse(growth.reports[0].generatedAt) < 7 * 24 * 60 * 60 * 1000) {
    return growth.reports[0];
  }
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const report = {
    id: `report-${growth.reports.length + 1}`,
    generatedAt: now.toISOString(),
    metrics: buildGrowthAnalytics(store),
    newOpportunities: growth.prospects.filter((prospect) => Date.parse(prospect.discoveredAt) >= weekAgo).length,
    recommendedPriorities: growth.prospects
      .filter((prospect) => prospect.priority && ['Discovered', 'Qualified', 'Outreach pending'].includes(prospect.status))
      .slice(0, 8)
      .map((prospect) => ({
        organizationName: prospect.organizationName,
        state: prospect.state,
        status: prospect.status,
        recommendedAction: prospect.recommendedAction,
      })),
    fabricated: false,
    sendsEnabled: false,
  };
  growth.reports.unshift(report);
  return report;
}

function publicGrowthSnapshot(store, now = new Date()) {
  const growth = ensureGrowthCollections(store, now);
  return {
    config: growth.config,
    categories: RESEARCH_CATEGORIES,
    stages: PIPELINE_STAGES,
    sources: PERMITTED_SOURCES,
    prospects: growth.prospects,
    outreach: growth.outreach,
    analytics: buildGrowthAnalytics(store),
    report: growth.reports[0] || generateWeeklyReport(store, now),
    revenueJourneys: growth.revenueJourneys,
    starterKit: growth.starterKit,
    sendsEnabled: false,
    liveOutreach: false,
  };
}

module.exports = {
  MAX_OUTREACH_PER_PROSPECT_30D,
  OUTREACH_CTAS,
  PIPELINE_STAGES,
  PRIORITY_STATES,
  RESEARCH_CATEGORIES,
  US_JURISDICTIONS,
  addProspect,
  advancePipeline,
  approveOutreach,
  buildGrowthAnalytics,
  cancelOutreach,
  ensureGrowthCollections,
  generateWeeklyReport,
  isConsumerMailbox,
  isStudentSchoolEmail,
  prepareDueFollowUps,
  prepareOutreach,
  publicGrowthSnapshot,
  qualifyProspect,
  recordResponse,
  runGrowthDiscovery,
  scheduleFollowUp,
  unsubscribeProspect,
  seedNationwideProspects,
  timezoneForState,
};
