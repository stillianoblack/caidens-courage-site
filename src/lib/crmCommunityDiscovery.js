'use strict';

const TRUSTED_SOURCE_HOSTS = Object.freeze([
  'loc.gov',
  'imls.gov',
  'unitedway.org',
  '211.org',
  'idealist.org',
  'volunteermatch.org',
  'feedingamerica.org',
  'usa.gov',
]);

const KINDNESS_CHALLENGES = Object.freeze([
  Object.freeze({
    id: 'call-a-friend',
    title: 'Call a friend',
    body: 'Call a friend you have been meaning to check on. Ask how they are, and stay long enough to hear the answer.',
  }),
  Object.freeze({
    id: 'read-together',
    title: 'Read together as a family',
    body: 'Read a few pages together and talk about who in the story needed a friend.',
  }),
  Object.freeze({
    id: 'donate-a-book',
    title: 'Donate a book',
    body: 'Choose a book your family has finished and donate it to a library, classroom, or neighbor.',
  }),
  Object.freeze({
    id: 'help-a-neighbor',
    title: 'Help a neighbor',
    body: 'Offer one practical kindness to a neighbor, such as carrying a bag, sharing a meal, or checking in.',
  }),
  Object.freeze({
    id: 'share-kindness',
    title: 'Share an act of kindness',
    body: 'Do one quiet kindness today, then tell someone in your family what you noticed.',
  }),
]);

function safeText(value, max = 240) {
  const text = String(value || '').trim();
  return text ? text.slice(0, max) : '';
}

function normalizeZipCode(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length >= 5 ? digits.slice(0, 5) : '';
}

function hostAllowed(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
  if (!host) return false;
  if (host.endsWith('.gov') || host.endsWith('.edu') || host.includes('library') || host.endsWith('lib.org')) return true;
  return TRUSTED_SOURCE_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

function parseHttpsUrl(value) {
  try {
    const url = new URL(String(value || ''));
    if (url.protocol !== 'https:') return null;
    return url;
  } catch {
    return null;
  }
}

function kindnessChallengeForWeek(weekOffset = 0) {
  return KINDNESS_CHALLENGES[Math.abs(weekOffset) % KINDNESS_CHALLENGES.length];
}

function verifyOpportunity(opportunity = {}, now = new Date()) {
  const title = safeText(opportunity.title, 140);
  const location = safeText(opportunity.location, 160);
  const sourceUrl = parseHttpsUrl(opportunity.sourceUrl);
  const startsAt = Date.parse(opportunity.startsAt);
  const endsAt = Date.parse(opportunity.endsAt || opportunity.startsAt);
  const familyFriendly = opportunity.familyFriendly === true;
  if (!title || !location || !sourceUrl || !hostAllowed(sourceUrl.hostname)) {
    return { ok: false, error: 'unverified_source_or_location' };
  }
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt)) {
    return { ok: false, error: 'unverified_event_date' };
  }
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  if (endsAt < startOfToday.getTime()) {
    return { ok: false, error: 'event_date_passed' };
  }
  if (!familyFriendly) {
    return { ok: false, error: 'not_family_friendly' };
  }
  return {
    ok: true,
    opportunity: {
      id: safeText(opportunity.id, 80) || `opportunity-${startsAt}`,
      zipCode: normalizeZipCode(opportunity.zipCode),
      title,
      kind: safeText(opportunity.kind, 40) || 'community',
      location,
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(endsAt).toISOString(),
      sourceName: safeText(opportunity.sourceName, 80) || sourceUrl.hostname,
      sourceUrl: sourceUrl.toString(),
      familyFriendly: true,
      verifiedAt: now.toISOString(),
      status: opportunity.status === 'approved' ? 'approved' : 'pending_review',
    },
  };
}

function contactCommunityPreferences(contact = {}) {
  if (contact.isChild) {
    return { zipCode: '', optedIn: false, reason: 'child_contact_rejected' };
  }
  const zipCode = normalizeZipCode(contact.zipCode);
  const optedIn = contact.communityRecommendationsOptIn === true && Boolean(zipCode);
  return {
    zipCode: optedIn ? zipCode : '',
    optedIn,
    reason: optedIn ? null : 'community_opt_in_required',
  };
}

function approvedOpportunityForZip(store, zipCode, now = new Date()) {
  const zip = normalizeZipCode(zipCode);
  if (!zip) return null;
  const match = (store?.communityOpportunities || []).find((row) => {
    if (row.status !== 'approved' || normalizeZipCode(row.zipCode) !== zip) return false;
    return verifyOpportunity(row, now).ok;
  });
  return match || null;
}

function communitySectionForContact(contact, store, now = new Date(), { allowLocalized = false, weekOffset = 0 } = {}) {
  const prefs = contactCommunityPreferences(contact);
  if (allowLocalized && prefs.optedIn) {
    const opportunity = approvedOpportunityForZip(store, prefs.zipCode, now);
    if (opportunity) {
      return {
        type: 'verified_opportunity',
        heading: 'A local way to take part',
        body: `${opportunity.title} · ${opportunity.location}. Starts ${opportunity.startsAt.slice(0, 10)}. Source: ${opportunity.sourceName}.`,
        url: opportunity.sourceUrl,
        opportunity,
      };
    }
  }
  const challenge = kindnessChallengeForWeek(weekOffset);
  return {
    type: 'kindness_challenge',
    heading: challenge.title,
    body: challenge.body,
    url: '',
    opportunity: null,
    reason: prefs.optedIn ? 'no_verified_local_opportunity' : 'community_opt_in_not_used',
  };
}

function recordCommunityOpportunity(store, input, now = new Date()) {
  store.communityOpportunities = store.communityOpportunities || [];
  const verified = verifyOpportunity({ ...input, status: 'pending_review' }, now);
  if (!verified.ok) return verified;
  if (!verified.opportunity.zipCode) return { ok: false, error: 'zip_code_required' };
  store.communityOpportunities.push(verified.opportunity);
  return { ok: true, opportunity: verified.opportunity };
}

function reviewCommunityOpportunity(store, opportunityId, decision, now = new Date()) {
  const opportunity = (store.communityOpportunities || []).find((row) => row.id === opportunityId);
  if (!opportunity) return { ok: false, error: 'opportunity_not_found' };
  const verified = verifyOpportunity(opportunity, now);
  if (!verified.ok) return verified;
  if (decision === 'approve') {
    opportunity.status = 'approved';
    opportunity.reviewedAt = now.toISOString();
    return { ok: true, opportunity };
  }
  opportunity.status = 'rejected';
  opportunity.reviewedAt = now.toISOString();
  return { ok: true, opportunity };
}

function recordNewsletterSubmission(store, input, now = new Date()) {
  store.newsletterSubmissions = store.newsletterSubmissions || [];
  const fromEmail = safeText(input.fromEmail, 120).toLowerCase();
  const story = safeText(input.story, 2000);
  if (!fromEmail || !story) return { ok: false, error: 'submission_incomplete' };
  const submission = {
    id: `submission-${store.newsletterSubmissions.length + 1}`,
    fromEmail,
    story,
    hasPhotograph: input.hasPhotograph === true,
    includesChild: input.includesChild === true,
    permissionDocumented: input.permissionDocumented === true,
    status: 'pending_moderation',
    publish: false,
    receivedAt: now.toISOString(),
    channel: 'contact_page',
  };
  store.newsletterSubmissions.push(submission);
  return { ok: true, submission };
}

function moderateNewsletterSubmission(store, submissionId, decision, now = new Date()) {
  const submission = (store.newsletterSubmissions || []).find((row) => row.id === submissionId);
  if (!submission) return { ok: false, error: 'submission_not_found' };
  if (decision === 'approve_archive') {
    if (submission.includesChild && submission.permissionDocumented !== true) {
      return { ok: false, error: 'child_permission_required' };
    }
    if (submission.hasPhotograph && submission.permissionDocumented !== true) {
      return { ok: false, error: 'photograph_permission_required' };
    }
    submission.status = 'archived_unpublished';
    submission.publish = false;
    submission.moderatedAt = now.toISOString();
    return { ok: true, submission };
  }
  submission.status = 'rejected';
  submission.publish = false;
  submission.moderatedAt = now.toISOString();
  return { ok: true, submission };
}

function liveDiscoveryEnabled(env = process.env) {
  return env.CRM_COMMUNITY_DISCOVERY_LIVE === 'true';
}

module.exports = {
  KINDNESS_CHALLENGES,
  TRUSTED_SOURCE_HOSTS,
  approvedOpportunityForZip,
  communitySectionForContact,
  contactCommunityPreferences,
  hostAllowed,
  kindnessChallengeForWeek,
  liveDiscoveryEnabled,
  moderateNewsletterSubmission,
  normalizeZipCode,
  recordCommunityOpportunity,
  recordNewsletterSubmission,
  reviewCommunityOpportunity,
  verifyOpportunity,
};
