'use strict';

const {
  BRAND,
  EMAIL_FONT,
  brandedEmailHtml,
  escapeHtml,
} = require('./crmEmailDesign');
const {
  defaultAssetIdForTemplate,
  defaultImageBlock,
  sanitizeImageBlocks,
} = require('./crmEmailMedia');

const QUIET_START_HOUR = 20;
const QUIET_END_HOUR = 8;
const MAX_NONESSENTIAL_PER_WEEK = 2;
const DAY_MS = 24 * 60 * 60 * 1000;
const INACTIVITY_MS = 72 * 60 * 60 * 1000;
const MAX_DELIVERY_ATTEMPTS = 3;

const STATUSES = Object.freeze([
  'Draft',
  'Scheduled',
  'Active',
  'Paused',
  'Completed',
  'Suppressed',
  'Delivered',
  'Failed',
]);

const CLASSIFICATIONS = Object.freeze([
  'potential_customer',
  'verified_book_purchaser',
  'academy_adult_member',
  'educator',
  'school_prospect',
  'institutional_partner',
]);

const JOURNEYS = Object.freeze({
  welcome_caidens_courage: Object.freeze({
    id: 'welcome_caidens_courage',
    name: 'Welcome to the Journey',
    classification: 'marketing',
    essential: false,
    trigger: 'adult_contact_created',
  }),
  beyond_the_pages: Object.freeze({
    id: 'beyond_the_pages',
    name: 'Beyond the Pages',
    classification: 'marketing',
    essential: false,
    trigger: 'verified_book_purchase',
  }),
  welcome_focus_flame_academy: Object.freeze({
    id: 'welcome_focus_flame_academy',
    name: 'Welcome to Focus Flame Academy',
    classification: 'transactional',
    essential: true,
    trigger: 'academy_activation',
  }),
  reignite_your_flame: Object.freeze({
    id: 'reignite_your_flame',
    name: 'Reignite Your Flame',
    classification: 'marketing',
    essential: false,
    trigger: 'academy_inactive_72h',
  }),
  classroom_courage: Object.freeze({
    id: 'classroom_courage',
    name: 'Bring Courage to Your Classroom',
    classification: 'marketing',
    essential: false,
    trigger: 'educator_contact_created',
  }),
  referral_invitation: Object.freeze({
    id: 'referral_invitation',
    name: 'Referral invitation',
    classification: 'marketing',
    essential: false,
    trigger: 'verified_purchase_or_activation',
  }),
  school_partnership_follow_up: Object.freeze({
    id: 'school_partnership_follow_up',
    name: 'School partnership follow-up',
    classification: 'marketing',
    essential: false,
    trigger: 'institutional_contact_created',
  }),
});

function templateRecord({
  id,
  classification,
  essential,
  subject,
  preheader,
  preview,
  title,
  paragraphs,
  imageUrl,
  imageAlt,
  imageBlocks,
  ctaLabel,
  ctaPath,
  textLines,
}) {
  const unsubscribeUrl = `${BRAND.site}/.netlify/functions/engagement-unsubscribe?token={{unsubscribeToken}}`;
  const blocks = imageBlocks || [{
    id: `${id}-image-1`,
    assetId: defaultAssetIdForTemplate(id),
    url: imageUrl,
    alt: imageAlt,
    align: 'center',
    href: '',
    width: 552,
  }];
  const html = brandedEmailHtml({
    preheader,
    title,
    greeting: 'Hi {{firstName}},',
    paragraphs,
    imageBlocks: blocks,
    ctaLabel,
    ctaUrl: `${BRAND.site}${ctaPath}`,
    unsubscribeUrl,
    transactional: essential === true,
  });
  return Object.freeze({
    id,
    journeyId: id,
    version: '2026-12-21.4',
    classification,
    essential,
    subject,
    preheader,
    preview,
    title,
    paragraphs,
    imageUrl,
    imageAlt,
    imageBlocks: blocks,
    ctaLabel,
    ctaPath,
    text: textLines.join('\n'),
    html,
  });
}

const TEMPLATES = Object.freeze({
  welcome_caidens_courage: templateRecord({
    id: 'welcome_caidens_courage',
    classification: 'marketing',
    essential: false,
    subject: 'Welcome to the Journey',
    preheader: 'A short welcome for adult family members, educators, and partners.',
    preview: 'Welcome opted-in adult contacts to Caiden’s Courage.',
    title: 'Welcome to the Journey',
    paragraphs: [
      'Welcome to Caiden’s Courage.',
      'This note is for adult family members, educators, and partners.',
      'You can explore the story, family resources, and Focus Flame Academy from the adult pages.',
    ],
    imageUrl: `${BRAND.site}/images/Caiden-vale-book/BookPreview_CaidenVale/1_bookslide_video_1.webp`,
    imageAlt: 'Caiden Vale and the Focus Flame: hardcover graphic novel cover',
    ctaLabel: 'Explore the story',
    ctaPath: '/story',
    textLines: [
      'Hi {{firstName}},',
      '',
      'Welcome to Caiden’s Courage.',
      'This note is for adult family members, educators, and partners.',
      'You can explore the story, family resources, and Focus Flame Academy from the adult pages.',
      '',
      'Explore the story: https://caidenscourage.com/story',
      'Unsubscribe: {{unsubscribeUrl}}',
    ],
  }),
  beyond_the_pages: templateRecord({
    id: 'beyond_the_pages',
    classification: 'marketing',
    essential: false,
    subject: 'Beyond the Pages',
    preheader: 'A parent or guardian can activate Focus Flame Academy from the adult claim page.',
    preview: 'Invite a verified adult book purchaser to activate Academy access.',
    title: 'Beyond the Pages',
    paragraphs: [
      'Thank you for bringing Caiden Vale home.',
      'If your purchase includes Focus Flame Academy, a parent or guardian can activate that access from the adult claim page.',
      'This message does not start a paid membership and does not grant access by itself.',
    ],
    imageUrl: `${BRAND.site}/images/Caiden-vale-book/BookPreview_CaidenVale/2_bookslide_opened_2.webp`,
    imageAlt: 'Caiden Vale and the Focus Flame: interior spread',
    ctaLabel: 'Open the adult claim page',
    ctaPath: '/story/books/claim',
    textLines: [
      'Hi {{firstName}},',
      '',
      'Thank you for bringing Caiden Vale home.',
      'If your purchase includes Focus Flame Academy, a parent or guardian can activate that access from the adult claim page.',
      'This message does not start a paid membership and does not grant access by itself.',
      '',
      'Open the adult claim page: https://caidenscourage.com/story/books/claim',
      'Unsubscribe: {{unsubscribeUrl}}',
    ],
  }),
  welcome_focus_flame_academy: templateRecord({
    id: 'welcome_focus_flame_academy',
    classification: 'transactional',
    essential: true,
    subject: 'Welcome to Focus Flame Academy',
    preheader: 'Academy access is active for your family.',
    preview: 'Transactional confirmation after a verified adult Academy activation.',
    title: 'Welcome to Focus Flame Academy',
    paragraphs: [
      'Focus Flame Academy access is now active for your family.',
      'Use the Family Portal to continue adventures, missions, and progress.',
      'This confirmation is a transactional account message.',
    ],
    imageUrl: `${BRAND.site}/images/Caiden-vale-book/BookPreview_CaidenVale/1_bookslide_video_1.webp`,
    imageAlt: 'Caiden Vale and the Focus Flame: hardcover graphic novel cover',
    ctaLabel: 'Open the Family Portal',
    ctaPath: '/portal',
    textLines: [
      'Hi {{firstName}},',
      '',
      'Focus Flame Academy access is now active for your family.',
      'Use the Family Portal to continue adventures, missions, and progress.',
      'This confirmation is a transactional account message.',
      '',
      'Open the Family Portal: https://caidenscourage.com/portal',
    ],
  }),
  reignite_your_flame: templateRecord({
    id: 'reignite_your_flame',
    classification: 'marketing',
    essential: false,
    subject: 'Reignite Your Flame',
    preheader: 'Your Focus Flame Academy adventure is ready when your family wants to return.',
    preview: 'Adult reminder after 72 hours without Academy activity.',
    title: 'Reignite Your Flame',
    paragraphs: [
      'Your Focus Flame Academy adventure is ready whenever your family wants to return.',
      'Open the Family Portal to pick up the next activity.',
    ],
    imageUrl: `${BRAND.site}/images/Caiden-vale-book/BookPreview_CaidenVale/6_slide_mobile.webp`,
    imageAlt: 'Focus Flight Simulator Online on a phone',
    ctaLabel: 'Return to the Family Portal',
    ctaPath: '/portal',
    textLines: [
      'Hi {{firstName}},',
      '',
      'Your Focus Flame Academy adventure is ready whenever your family wants to return.',
      'Open the Family Portal to pick up the next activity.',
      '',
      'Return to the Family Portal: https://caidenscourage.com/portal',
      'Unsubscribe: {{unsubscribeUrl}}',
    ],
  }),
  classroom_courage: templateRecord({
    id: 'classroom_courage',
    classification: 'marketing',
    essential: false,
    subject: 'Bring Courage to Your Classroom',
    preheader: 'Adult onboarding for classroom and program contacts.',
    preview: 'Educator onboarding for opted-in adult classroom contacts.',
    title: 'Bring Courage to Your Classroom',
    paragraphs: [
      'Thank you for exploring Caiden’s Courage for your classroom or program.',
      'A short adult onboarding path can help you review the story, classroom resources, and Focus Flame Academy options.',
    ],
    imageUrl: `${BRAND.site}/images/Caiden-vale-book/BookPreview_CaidenVale/5_workbook_opened.webp`,
    imageAlt: 'Courage Companion Activity Workbook opened pages',
    ctaLabel: 'Review classroom resources',
    ctaPath: '/teachers',
    textLines: [
      'Hi {{firstName}},',
      '',
      'Thank you for exploring Caiden’s Courage for your classroom or program.',
      'A short adult onboarding path can help you review the story, classroom resources, and Focus Flame Academy options.',
      '',
      'Review classroom resources: https://caidenscourage.com/teachers',
      'Unsubscribe: {{unsubscribeUrl}}',
    ],
  }),
  referral_invitation: templateRecord({
    id: 'referral_invitation',
    classification: 'marketing',
    essential: false,
    subject: 'Share Caiden’s Courage',
    preheader: 'Invite another adult family or educator to explore the story.',
    preview: 'Optional referral invitation for opted-in adult purchasers and Academy families.',
    title: 'Share Caiden’s Courage',
    paragraphs: [
      'If Caiden’s Courage has been useful in your home or classroom, you may share the story with another adult.',
      'This invitation is optional. It does not enroll anyone automatically.',
    ],
    imageUrl: `${BRAND.site}/images/Caiden-vale-book/BookPreview_CaidenVale/1_bookslide_video_1.webp`,
    imageAlt: 'Caiden Vale and the Focus Flame: hardcover graphic novel cover',
    ctaLabel: 'Explore Caiden’s Courage',
    ctaPath: '/',
    textLines: [
      'Hi {{firstName}},',
      '',
      'If Caiden’s Courage has been useful in your home or classroom, you may share the story with another adult.',
      'This invitation is optional. It does not enroll anyone automatically.',
      '',
      'Explore Caiden’s Courage: https://caidenscourage.com/',
      'Unsubscribe: {{unsubscribeUrl}}',
    ],
  }),
  school_partnership_follow_up: templateRecord({
    id: 'school_partnership_follow_up',
    classification: 'marketing',
    essential: false,
    subject: 'School partnership follow-up',
    preheader: 'A short adult follow-up for schools and institutional partners.',
    preview: 'Follow-up for opted-in school and institutional adult contacts.',
    title: 'School partnership follow-up',
    paragraphs: [
      'Thank you for considering Caiden’s Courage for your school or program.',
      'You can request educational pricing, a sample, or an introductory meeting from the contact page.',
    ],
    imageUrl: `${BRAND.site}/images/Caiden-vale-book/BookPreview_CaidenVale/5_workbook_opened.webp`,
    imageAlt: 'Courage Companion Activity Workbook opened pages',
    ctaLabel: 'Explore a school partnership',
    ctaPath: '/contact',
    textLines: [
      'Hi {{firstName}},',
      '',
      'Thank you for considering Caiden’s Courage for your school or program.',
      'You can request educational pricing, a sample, or an introductory meeting from the contact page.',
      '',
      'Explore a school partnership: https://caidenscourage.com/contact',
      'Unsubscribe: {{unsubscribeUrl}}',
    ],
  }),
});

function normalizeEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function safeText(value, max = 160) {
  const text = String(value || '').trim();
  return text ? text.slice(0, max) : '';
}

function isChildContact(contact) {
  const classification = String(contact?.classification || '').toLowerCase();
  const role = String(contact?.role || contact?.audience || '').toLowerCase();
  return contact?.isChild === true
    || contact?.childAccount === true
    || classification === 'child'
    || classification === 'student'
    || role === 'child'
    || role === 'student';
}

function losAngelesParts(now) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);
  const read = (type) => Number(parts.find((part) => part.type === type)?.value);
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour'),
  };
}

function losAngelesHour(now) {
  return losAngelesParts(now).hour;
}

function inQuietHours(now = new Date()) {
  const hour = losAngelesHour(now);
  return hour >= QUIET_START_HOUR || hour < QUIET_END_HOUR;
}

function zonedLocalToUtc({ year, month, day, hour }) {
  const guess = new Date(Date.UTC(year, month - 1, day, hour, 0, 0));
  const shown = losAngelesParts(guess);
  const shownAsUtc = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, 0, 0);
  const wantedAsUtc = Date.UTC(year, month - 1, day, hour, 0, 0);
  return new Date(guess.getTime() + (wantedAsUtc - shownAsUtc));
}

function nextQuietHoursEnd(now = new Date()) {
  if (!inQuietHours(now)) return now;
  const parts = losAngelesParts(now);
  if (parts.hour >= QUIET_START_HOUR) {
    const nextDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
    return zonedLocalToUtc({
      year: nextDay.getUTCFullYear(),
      month: nextDay.getUTCMonth() + 1,
      day: nextDay.getUTCDate(),
      hour: QUIET_END_HOUR,
    });
  }
  return zonedLocalToUtc({ ...parts, hour: QUIET_END_HOUR });
}

function recommendedJourney(contact) {
  if (isChildContact(contact)) return null;
  if (contact?.classification === 'institutional_partner') {
    return 'school_partnership_follow_up';
  }
  if (contact?.classification === 'educator' || contact?.classification === 'school_prospect') {
    return 'classroom_courage';
  }
  if (contact?.academyActivatedAt && contact?.lastActivityAt) {
    const idleFor = Date.now() - Date.parse(contact.lastActivityAt);
    if (Number.isFinite(idleFor) && idleFor >= INACTIVITY_MS) return 'reignite_your_flame';
    return 'welcome_focus_flame_academy';
  }
  if (contact?.academyActivatedAt) return 'welcome_focus_flame_academy';
  if (contact?.verifiedPurchase) return 'beyond_the_pages';
  return 'welcome_caidens_courage';
}

function validateContactInput(input = {}) {
  const email = normalizeEmail(input.email);
  if (!email) return { ok: false, error: 'invalid_email' };
  if (isChildContact(input)) return { ok: false, error: 'child_contact_rejected' };
  const classification = CLASSIFICATIONS.includes(input.classification)
    ? input.classification
    : null;
  if (!classification) return { ok: false, error: 'invalid_classification' };
  const marketingConsent = input.marketingConsent === true;
  return {
    ok: true,
    contact: {
      email,
      firstName: safeText(input.firstName, 80) || 'Friend',
      classification,
      organizationId: safeText(input.organizationId, 80) || null,
      organizationName: safeText(input.organizationName, 120) || null,
      source: safeText(input.source, 80) || 'admin_manual',
      notes: safeText(input.notes, 1000),
      zipCode: String(input.zipCode || '').replace(/\D/g, '').slice(0, 5),
      communityRecommendationsOptIn: input.communityRecommendationsOptIn === true && String(input.zipCode || '').replace(/\D/g, '').length >= 5,
      marketingConsent,
      consentDocumentedAt: marketingConsent ? (input.consentDocumentedAt || new Date().toISOString()) : null,
      consentSource: marketingConsent ? (safeText(input.consentSource, 80) || 'admin_documented') : null,
      recommendedJourney: recommendedJourney({ ...input, classification, email }),
      isChild: false,
    },
  };
}

function findDuplicate(contacts, email) {
  const normalized = normalizeEmail(email);
  return (contacts || []).find((contact) => normalizeEmail(contact.email) === normalized) || null;
}

function suppressionFor(contact, suppressions = []) {
  if (!contact) return 'missing_contact';
  if (isChildContact(contact)) return 'child_recipient';
  if (contact.unsubscribedAt) return 'unsubscribed';
  if (contact.bouncedAt) return 'bounced';
  if (contact.complainedAt) return 'complained';
  const email = normalizeEmail(contact.email);
  const match = (suppressions || []).find((row) => (
    (email && normalizeEmail(row.email) === email)
    || (contact.recipientHash && row.recipientHash && row.recipientHash === contact.recipientHash)
  ));
  return match ? (match.reason || 'suppressed') : null;
}

function recentNonessentialCount(deliveries, email, now) {
  const start = now.getTime() - (7 * DAY_MS);
  return (deliveries || []).filter((delivery) => {
    if (normalizeEmail(delivery.email) !== email) return false;
    if (delivery.essential === true || delivery.classification === 'transactional') return false;
    if (!['queued', 'held', 'scheduled', 'sent', 'delivered', 'previewed', 'Scheduled', 'Active', 'Paused', 'Delivered', 'Failed'].includes(delivery.status)) return false;
    const at = Date.parse(delivery.sentAt || delivery.createdAt || '');
    return Number.isFinite(at) && at >= start;
  }).length;
}

function alreadyProcessed(deliveries, eventKey) {
  return (deliveries || []).some((delivery) => (
    delivery.eventKey === eventKey && ['queued', 'held', 'scheduled', 'sent', 'delivered', 'previewed', 'suppressed', 'cancelled', 'Scheduled', 'Active', 'Paused', 'Delivered', 'Suppressed', 'Completed', 'Failed'].includes(delivery.status)
  ));
}

function cancellationReason(journeyId, contact, now) {
  if (!contact) return 'missing_contact';
  if (journeyId === 'welcome_caidens_courage' && contact.verifiedPurchase) return 'already_purchased';
  if (journeyId === 'beyond_the_pages' && contact.academyActivatedAt) return 'academy_already_activated';
  if (journeyId === 'beyond_the_pages' && !contact.verifiedPurchase) return 'purchase_not_verified';
  if (journeyId === 'welcome_focus_flame_academy' && !contact.academyActivatedAt) return 'academy_not_activated';
  if (journeyId === 'reignite_your_flame') {
    if (!contact.academyActivatedAt) return 'academy_not_activated';
    const last = Date.parse(contact.lastActivityAt || contact.academyActivatedAt || '');
    if (!Number.isFinite(last)) return 'activity_unknown';
    if ((now.getTime() - last) < INACTIVITY_MS) return 'activity_resumed';
  }
  if (journeyId === 'classroom_courage' && !['educator', 'school_prospect', 'institutional_partner'].includes(contact.classification)) {
    return 'not_educator_audience';
  }
  if (journeyId === 'referral_invitation' && !(contact.verifiedPurchase || contact.academyActivatedAt)) {
    return 'referral_not_eligible';
  }
  if (journeyId === 'school_partnership_follow_up' && !['school_prospect', 'institutional_partner', 'educator'].includes(contact.classification)) {
    return 'not_institutional_audience';
  }
  return null;
}

function journeyStateFor(store, journeyId) {
  return store?.journeyStates?.[journeyId] || 'Active';
}

function rebuildTemplateHtml(template, imageBlocks) {
  const unsubscribeUrl = `${BRAND.site}/.netlify/functions/engagement-unsubscribe?token={{unsubscribeToken}}`;
  return brandedEmailHtml({
    preheader: template.preheader,
    title: template.title,
    greeting: 'Hi {{firstName}},',
    paragraphs: template.paragraphs || [],
    imageBlocks,
    ctaLabel: template.ctaLabel,
    ctaUrl: `${BRAND.site}${template.ctaPath || '/portal'}`,
    unsubscribeUrl,
    transactional: template.essential === true,
  });
}

function applyTemplateOverrides(template, overrides = {}, { mediaLibrary, origin } = {}) {
  if (!template) return null;
  const override = overrides[template.id] || {};
  const imageBlocks = sanitizeImageBlocks(
    override.imageBlocks !== undefined ? override.imageBlocks : template.imageBlocks,
    mediaLibrary,
    origin || BRAND.site,
    template.id,
  );
  const next = {
    ...template,
    subject: safeText(override.subject, 140) || template.subject,
    preheader: safeText(override.preheader, 180) || template.preheader,
    imageBlocks,
    imageUrl: imageBlocks[0]?.url || template.imageUrl,
    imageAlt: imageBlocks[0]?.alt || template.imageAlt,
  };
  next.html = rebuildTemplateHtml(next, imageBlocks);
  return next;
}

function planJourney({
  journeyId,
  contact,
  deliveries = [],
  suppressions = [],
  now = new Date(),
  eventKey,
  enrollmentRequested = false,
  journeyState = 'Active',
  templateOverrides = {},
  mediaLibrary,
  origin,
} = {}) {
  const journey = JOURNEYS[journeyId];
  const template = applyTemplateOverrides(TEMPLATES[journeyId], templateOverrides, {
    mediaLibrary,
    origin,
  });
  const email = normalizeEmail(contact?.email);
  const key = eventKey || ['crm', journeyId, email, contact?.id || 'unknown'].join(':');
  const base = {
    journeyId,
    templateId: template?.id || null,
    eventKey: key,
    send: false,
    enroll: false,
    previewOnly: true,
    classification: journey?.classification || null,
    essential: journey?.essential === true,
    status: 'Draft',
  };

  if (!journey || !template) return { ...base, reason: 'unknown_journey' };
  if (!contact || !email) return { ...base, reason: 'invalid_contact' };
  if (isChildContact(contact)) return { ...base, reason: 'child_recipient', status: 'Suppressed' };
  if (journey.classification === 'marketing' && (
    /\.k12\.[a-z]{2}\.us$/.test(email)
    || /(^|[._-])(student|pupil|scholar)([._-]|@)/.test(email)
    || /@students?\./.test(email)
  )) {
    return { ...base, reason: 'student_school_email', status: 'Suppressed' };
  }
  if (journeyState === 'Paused') return { ...base, reason: 'journey_paused', status: 'Paused' };
  if (journeyState === 'Draft') return { ...base, reason: 'journey_draft', status: 'Draft' };

  const suppressed = suppressionFor(contact, suppressions);
  if (suppressed) return { ...base, reason: suppressed, status: 'Suppressed' };

  if (journey.classification === 'marketing' && contact.marketingConsent !== true) {
    return { ...base, reason: 'marketing_consent_required' };
  }

  const cancelled = cancellationReason(journeyId, contact, now);
  if (cancelled) return { ...base, reason: cancelled, cancelled: true, status: 'Completed' };

  if (alreadyProcessed(deliveries, key)) {
    return { ...base, reason: 'idempotent_duplicate' };
  }

  if (!journey.essential && recentNonessentialCount(deliveries, email, now) >= MAX_NONESSENTIAL_PER_WEEK) {
    return { ...base, reason: 'frequency_cap' };
  }

  const quiet = !journey.essential && inQuietHours(now);
  const scheduledFor = quiet ? nextQuietHoursEnd(now).toISOString() : now.toISOString();
  return {
    ...base,
    reason: enrollmentRequested
      ? (quiet ? 'eligible_scheduled' : 'eligible_for_explicit_enrollment')
      : (quiet ? 'eligible_preview_quiet_hours' : 'eligible_preview'),
    enroll: enrollmentRequested === true,
    scheduled: quiet,
    scheduledFor,
    status: quiet ? 'Scheduled' : (enrollmentRequested ? 'Active' : 'Draft'),
    preview: renderTemplate(template.id, contact, { templateOverrides, mediaLibrary, origin }),
  };
}

function renderTemplate(templateId, contact = {}, { templateOverrides = {}, origin, mediaLibrary } = {}) {
  const template = applyTemplateOverrides(TEMPLATES[templateId], templateOverrides, { mediaLibrary, origin });
  if (!template) return null;
  const firstName = safeText(contact.firstName, 80) || 'Friend';
  const unsubscribeUrl = `${BRAND.site}/.netlify/functions/engagement-unsubscribe?token=preview-${encodeURIComponent(normalizeEmail(contact.email) || 'adult')}`;
  const replaceAll = (value) => String(value || '')
    .replace(/\{\{firstName\}\}/g, escapeHtml(firstName))
    .replace(/\{\{unsubscribeUrl\}\}/g, unsubscribeUrl)
    .replace(/\{\{unsubscribeToken\}\}/g, `preview-${encodeURIComponent(normalizeEmail(contact.email) || 'adult')}`);
  const html = replaceAll(template.html);
  const text = String(template.text || '')
    .replace(/\{\{firstName\}\}/g, firstName)
    .replace(/\{\{unsubscribeUrl\}\}/g, unsubscribeUrl);
  return {
    ...template,
    subject: template.subject,
    preheader: template.preheader,
    text,
    html: origin ? html.split(BRAND.site).join(String(origin).replace(/\/$/, '')) : html,
    to: normalizeEmail(contact.email),
  };
}

function defaultTemplateImageBlocks(templateId, mediaLibrary, origin) {
  return [defaultImageBlock(templateId, mediaLibrary, origin || BRAND.site)];
}

function contactStatus(contact, enrollments = []) {
  if (!contact) return 'Draft';
  if (contact.unsubscribedAt || contact.bouncedAt || contact.complainedAt) return 'Suppressed';
  const related = (enrollments || []).filter((row) => row.contactId === contact.id || row.email === contact.email);
  if (related.some((row) => row.status === 'Failed')) return 'Failed';
  if (related.some((row) => row.status === 'Scheduled')) return 'Scheduled';
  if (related.some((row) => row.status === 'Active')) return 'Active';
  if (related.some((row) => row.status === 'Paused')) return 'Paused';
  if (related.some((row) => row.status === 'Delivered' || row.status === 'Completed')) return 'Completed';
  return 'Draft';
}

function metric(value, source, available = true) {
  if (!available || value == null) {
    return { value: null, display: 'Unavailable', source, available: false };
  }
  return { value, display: String(value), source, available: true };
}

function buildAnalytics(store = {}, { live = false } = {}) {
  const contacts = store.contacts || [];
  const deliveries = store.deliveries || [];
  const organizations = store.organizations || [];
  const source = live ? 'isolated_or_live_store' : 'synthetic_preview';
  const adultContacts = contacts.filter((contact) => !isChildContact(contact));
  const now = Date.now();
  const weekAgo = now - (7 * DAY_MS);

  const delivered = deliveries.filter((row) => ['sent', 'delivered', 'Delivered'].includes(row.status));
  const clicked = deliveries.filter((row) => row.clickedAt);
  const unsubscribed = adultContacts.filter((contact) => contact.unsubscribedAt);
  const conversions = adultContacts.filter((contact) => contact.verifiedPurchase || contact.academyActivatedAt);

  return {
    totalContacts: metric(adultContacts.length, `${source}.contacts`),
    newContacts: metric(adultContacts.filter((contact) => Date.parse(contact.createdAt || '') >= weekAgo).length, `${source}.contacts.createdAt`),
    potentialCustomers: metric(adultContacts.filter((contact) => contact.classification === 'potential_customer').length, `${source}.contacts.classification`),
    verifiedBookPurchasers: metric(adultContacts.filter((contact) => contact.verifiedPurchase === true).length, `${source}.bookstore_orders`),
    academyActivations: metric(adultContacts.filter((contact) => Boolean(contact.academyActivatedAt)).length, `${source}.academy_bundle_claims`),
    activeAdultMembers: metric(adultContacts.filter((contact) => {
      if (!contact.academyActivatedAt) return false;
      const last = Date.parse(contact.lastActivityAt || '');
      return Number.isFinite(last) && (now - last) < INACTIVITY_MS;
    }).length, `${source}.academy_activity`),
    inactiveAdultMembers: metric(adultContacts.filter((contact) => {
      if (!contact.academyActivatedAt) return false;
      const last = Date.parse(contact.lastActivityAt || contact.academyActivatedAt || '');
      return Number.isFinite(last) && (now - last) >= INACTIVITY_MS;
    }).length, `${source}.academy_activity`),
    schoolProspects: metric(
      adultContacts.filter((contact) => contact.classification === 'school_prospect').length
        + organizations.filter((org) => org.kind === 'school_prospect').length,
      `${source}.organizations`,
    ),
    institutionalPartners: metric(
      adultContacts.filter((contact) => contact.classification === 'institutional_partner').length
        + organizations.filter((org) => org.kind === 'institutional_partner').length,
      `${source}.organizations`,
    ),
    emailsDelivered: metric(delivered.length, `${source}.email_delivery_logs`),
    clickThroughRate: delivered.length
      ? metric(Number(((clicked.length / delivered.length) * 100).toFixed(1)), `${source}.provider_delivery_events`)
      : metric(null, `${source}.provider_delivery_events`, false),
    unsubscribes: metric(unsubscribed.length, `${source}.adult_email_preferences`),
    customerConversions: metric(conversions.length, `${source}.verified_purchase_or_activation`),
    bookSales: metric(
      adultContacts.filter((contact) => (contact.purchaseHistory || []).some((row) => /book|paperback|hardcover|graphic/i.test(row.productKey || ''))).length
        || adultContacts.filter((contact) => contact.verifiedPurchase === true).length,
      `${source}.bookstore_orders`,
    ),
    workbookSales: (store.orders || []).some((order) => /workbook/i.test(order.productKey || order.product_key || ''))
      ? metric((store.orders || []).filter((order) => /workbook/i.test(order.productKey || order.product_key || '')).length, `${source}.bookstore_orders`)
      : metric(null, `${source}.bookstore_orders.workbook`, false),
    revenue: store.revenueAvailable === true && Array.isArray(store.orders)
      ? metric(store.orders.reduce((sum, order) => sum + Number(order.amount || ((order.amount_cents || 0) / 100) || 0), 0), `${source}.bookstore_orders.amount`)
      : metric(null, `${source}.bookstore_orders.amount`, false),
    newSubscribers: metric(adultContacts.filter((contact) => contact.marketingConsent === true && Date.parse(contact.createdAt || contact.consentDocumentedAt || '') >= weekAgo).length, `${source}.adult_email_preferences`),
    returningFamilies: metric(adultContacts.filter((contact) => (contact.purchaseHistory || []).length > 1).length, `${source}.bookstore_orders`),
    campaignConversions: metric((store.campaigns || []).filter((campaign) => campaign.status === 'Completed' || campaign.status === 'Delivered').length, `${source}.crm_campaigns`),
    institutionalLeads: metric(
      (store.growth?.prospects || []).length
        + adultContacts.filter((contact) => ['school_prospect', 'institutional_partner', 'educator'].includes(contact.classification)).length,
      `${source}.growth_pipeline`,
    ),
    quoteRequests: metric((store.growth?.prospects || []).filter((prospect) => prospect.status === 'Quote requested').length, `${source}.growth_pipeline`),
    schoolPartnershipConversions: metric((store.growth?.prospects || []).filter((prospect) => prospect.status === 'Converted').length, `${source}.growth_pipeline`),
  };
}

function defaultJourneyStates() {
  return Object.fromEntries(Object.keys(JOURNEYS).map((id) => [id, 'Active']));
}

function seedSyntheticStore(now = new Date('2026-12-21T18:00:00Z')) {
  const createdAt = now.toISOString();
  return {
    mode: 'synthetic_preview',
    contacts: [
      {
        id: 'contact-prospect',
        email: 'adult.prospect@example.test',
        firstName: 'Jordan',
        classification: 'potential_customer',
        organizationId: null,
        source: 'admin_manual',
        notes: 'Synthetic adult prospect.',
        marketingConsent: true,
        consentDocumentedAt: createdAt,
        consentSource: 'admin_documented',
        createdAt,
        verifiedPurchase: false,
        academyActivatedAt: null,
        lastActivityAt: null,
        recommendedJourney: 'welcome_caidens_courage',
      },
      {
        id: 'contact-buyer',
        email: 'adult.buyer@example.test',
        firstName: 'Riley',
        classification: 'verified_book_purchaser',
        organizationId: null,
        source: 'bookstore_order',
        notes: 'Verified paperback purchase. Academy not activated.',
        marketingConsent: true,
        consentDocumentedAt: createdAt,
        consentSource: 'admin_documented',
        createdAt,
        verifiedPurchase: true,
        purchaseHistory: [{ productKey: 'paperback', status: 'paid', verified: true }],
        academyActivatedAt: null,
        lastActivityAt: null,
        recommendedJourney: 'beyond_the_pages',
      },
      {
        id: 'contact-academy',
        email: 'adult.academy@example.test',
        firstName: 'Morgan',
        classification: 'academy_adult_member',
        organizationId: null,
        source: 'academy_activation',
        notes: 'Academy activated and recently active.',
        marketingConsent: true,
        createdAt,
        verifiedPurchase: true,
        academyActivatedAt: '2026-12-20T18:00:00Z',
        lastActivityAt: '2026-12-21T16:00:00Z',
        recommendedJourney: 'welcome_focus_flame_academy',
      },
      {
        id: 'contact-idle',
        email: 'adult.idle@example.test',
        firstName: 'Casey',
        classification: 'academy_adult_member',
        organizationId: null,
        source: 'academy_activation',
        notes: 'Academy adult inactive for more than 72 hours.',
        marketingConsent: true,
        createdAt: '2026-12-10T18:00:00Z',
        verifiedPurchase: true,
        academyActivatedAt: '2026-12-10T18:00:00Z',
        lastActivityAt: '2026-12-17T12:00:00Z',
        recommendedJourney: 'reignite_your_flame',
      },
      {
        id: 'contact-educator',
        email: 'educator.one@example.test',
        firstName: 'Avery',
        classification: 'educator',
        organizationId: 'org-school',
        organizationName: 'Synthetic Elementary',
        source: 'admin_manual',
        notes: 'Synthetic educator contact.',
        marketingConsent: true,
        createdAt,
        verifiedPurchase: false,
        recommendedJourney: 'classroom_courage',
      },
      {
        id: 'contact-noconsent',
        email: 'adult.noconsent@example.test',
        firstName: 'Quinn',
        classification: 'potential_customer',
        source: 'admin_manual',
        notes: 'No documented marketing consent.',
        marketingConsent: false,
        createdAt,
        recommendedJourney: 'welcome_caidens_courage',
      },
      {
        id: 'contact-unsub',
        email: 'adult.unsub@example.test',
        firstName: 'Sam',
        classification: 'potential_customer',
        source: 'admin_manual',
        marketingConsent: false,
        unsubscribedAt: '2026-12-18T18:00:00Z',
        createdAt: '2026-12-01T18:00:00Z',
        recommendedJourney: 'welcome_caidens_courage',
      },
      {
        id: 'contact-child',
        email: 'child.blocked@example.test',
        firstName: 'Student',
        classification: 'potential_customer',
        isChild: true,
        role: 'student',
        marketingConsent: false,
        createdAt,
      },
    ],
    organizations: [
      {
        id: 'org-school',
        name: 'Synthetic Elementary',
        kind: 'school_prospect',
        contactCount: 1,
        notes: 'Synthetic school prospect. Not a live customer.',
      },
      {
        id: 'org-partner',
        name: 'Synthetic District Partner',
        kind: 'institutional_partner',
        contactCount: 0,
        notes: 'Synthetic institutional partner record.',
      },
    ],
    deliveries: [
      {
        id: 'delivery-1',
        email: 'adult.academy@example.test',
        eventKey: 'crm:welcome_focus_flame_academy:adult.academy@example.test:contact-academy',
        status: 'Delivered',
        classification: 'transactional',
        essential: true,
        createdAt: '2026-12-20T18:05:00Z',
        sentAt: '2026-12-20T18:05:00Z',
        clickedAt: '2026-12-20T19:00:00Z',
      },
    ],
    enrollments: [],
    queue: [],
    suppressions: [
      { email: 'adult.unsub@example.test', reason: 'unsubscribed' },
    ],
    journeyStates: defaultJourneyStates(),
    templateOverrides: {},
    activity: [
      { id: 'activity-1', type: 'contact_created', contactId: 'contact-prospect', at: createdAt, detail: 'Synthetic adult prospect added.' },
      { id: 'activity-2', type: 'purchase_verified', contactId: 'contact-buyer', at: createdAt, detail: 'Verified paperback order.' },
      { id: 'activity-3', type: 'academy_activated', contactId: 'contact-academy', at: '2026-12-20T18:00:00Z', detail: 'Academy activation recorded.' },
    ],
  };
}

module.exports = {
  CLASSIFICATIONS,
  JOURNEYS,
  TEMPLATES,
  STATUSES,
  EMAIL_FONT,
  MAX_NONESSENTIAL_PER_WEEK,
  MAX_DELIVERY_ATTEMPTS,
  INACTIVITY_MS,
  normalizeEmail,
  isChildContact,
  inQuietHours,
  nextQuietHoursEnd,
  recommendedJourney,
  validateContactInput,
  findDuplicate,
  suppressionFor,
  cancellationReason,
  journeyStateFor,
  applyTemplateOverrides,
  defaultTemplateImageBlocks,
  planJourney,
  renderTemplate,
  contactStatus,
  buildAnalytics,
  defaultJourneyStates,
  seedSyntheticStore,
};
