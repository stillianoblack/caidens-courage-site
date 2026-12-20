// Netlify reads this CommonJS copy. The browser keeps src/lib/engagementEngine.js.
const ORIGIN = 'https://caidenscourage.com';
const SENDER = "Caiden's Courage <hello@notify.caidenscourage.com>";
const QUIET_START_HOUR = 20;
const QUIET_END_HOUR = 8;
const MAX_NONESSENTIAL_PER_WEEK = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

const PRODUCTS = Object.freeze({
  paperback: Object.freeze({ kind: 'book', premiumDays: 0, name: 'Paperback' }),
  hardcover: Object.freeze({ kind: 'book', premiumDays: 0, name: 'Hardcover' }),
  courage_adventure_paperback_bundle: Object.freeze({ kind: 'bundle', premiumDays: 30, name: 'Adventure Bundle' }),
  courage_adventure_bundle: Object.freeze({ kind: 'bundle', premiumDays: 90, name: 'Signature Bundle' }),
});

const TEMPLATES = Object.freeze({
  explorer_invitation: Object.freeze({
    id: 'explorer_invitation',
    version: '2026-11-18.1',
    classification: 'marketing',
    essential: false,
    subject: 'Your Caiden\'s Courage Adventure Continues',
    ctaLabel: 'Create Your Free Explorer Account',
    ctaPath: '/pilot-program-signup?entry=free-explorer',
    unsubscribe: true,
    premiumClaim: false,
  }),
  bundle_claim_reminder: Object.freeze({
    id: 'bundle_claim_reminder',
    version: '2026-11-17.1',
    classification: 'transactional',
    essential: true,
    subject: 'Your Academy claim is still waiting',
    ctaLabel: 'Continue to the claim page',
    ctaPath: '/story/books/claim',
    unsubscribe: false,
    premiumClaim: false,
  }),
  first_adventure_waiting: Object.freeze({
    id: 'first_adventure_waiting',
    version: '2026-11-17.1',
    classification: 'marketing',
    essential: false,
    subject: 'Your first adventure is waiting',
    ctaLabel: 'Start the B-4 baseline',
    ctaPath: '/portal/family/baseline-check',
    unsubscribe: true,
    premiumClaim: false,
  }),
  flame_still_burning: Object.freeze({
    id: 'flame_still_burning',
    version: '2026-11-17.1',
    classification: 'marketing',
    essential: false,
    subject: 'Your Focus Flame is still burning',
    ctaLabel: 'Return to the next adventure',
    ctaPath: '/family-hub',
    unsubscribe: true,
    premiumClaim: false,
  }),
  celebrate_first_adventure: Object.freeze({
    id: 'celebrate_first_adventure',
    version: '2026-11-17.1',
    classification: 'marketing',
    essential: false,
    subject: 'You completed your first adventure',
    ctaLabel: 'See the next adventure',
    ctaPath: '/family-hub',
    unsubscribe: true,
    premiumClaim: false,
  }),
});

function normalizeEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function emailsEnabled(env = {}) {
  return env.ENGAGEMENT_EMAILS_ENABLED === 'true';
}

function historicalCampaignsEnabled(env = {}) {
  return env.ENGAGEMENT_HISTORICAL_CAMPAIGNS_ENABLED === 'true';
}

function activationCutoff(env = {}) {
  const value = Date.parse(String(env.ENGAGEMENT_NEW_EVENT_CUTOFF || ''));
  return Number.isFinite(value) ? value : null;
}

function isHistorical(record, env) {
  const cutoff = activationCutoff(env);
  const created = Date.parse(record?.createdAt || '');
  if (!Number.isFinite(created) || cutoff === null) return true;
  return created < cutoff;
}

function productFor(productKey) {
  return PRODUCTS[productKey] || null;
}

function blockedOrder(order) {
  const status = String(order?.status || '').toLowerCase();
  if (order?.refunded === true || status === 'refunded') return 'refunded';
  if (order?.disputed === true || status === 'disputed') return 'disputed';
  if (status && status !== 'paid') return 'not_paid';
  if (order?.productKey === 'hardcover_bundle') return 'historical_record_locked';
  return null;
}

function adultFamilyByEmail(families) {
  const map = new Map();
  (families || []).forEach((family) => {
    if (family?.role === 'child' || family?.childAccount === true) return;
    const email = normalizeEmail(family?.adultEmail);
    if (!email || family.role !== 'adult') return;
    map.set(email, family);
  });
  return map;
}

function meaningfulActivity(activities, familyId) {
  return (activities || [])
    .filter((activity) => activity && activity.familyId === familyId && activity.completedAt)
    .map((activity) => ({ ...activity, at: Date.parse(activity.completedAt) }))
    .filter((activity) => Number.isFinite(activity.at))
    .sort((left, right) => left.at - right.at);
}

function losAngelesHour(now) {
  const hour = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: 'numeric',
    hourCycle: 'h23',
  }).format(now);
  return Number(hour);
}

function inQuietHours(now) {
  const hour = losAngelesHour(now);
  return hour >= QUIET_START_HOUR || hour < QUIET_END_HOUR;
}

function redactEmail(email) {
  const [name, domain] = String(email || '').split('@');
  if (!name || !domain) return 'adult';
  return `${name.slice(0, 1)}***@${domain}`;
}

function eventKey(journey, recipient, milestone) {
  return ['engagement', journey, recipient, milestone].filter(Boolean).join(':');
}

function priorNonessential(deliveries, email, now, recipientHash) {
  const start = now.getTime() - (7 * DAY_MS);
  return (deliveries || []).filter((delivery) => {
    const sameRecipient = normalizeEmail(delivery?.email) === email
      || (recipientHash && delivery?.recipientHash === recipientHash);
    if (!sameRecipient) return false;
    if (delivery?.essential === true || delivery?.classification === 'transactional') return false;
    if (!['queued', 'sent', 'delivered'].includes(delivery?.status)) return false;
    const sent = Date.parse(delivery.sentAt || delivery.createdAt || '');
    return Number.isFinite(sent) && sent >= start;
  }).length;
}

function alreadySent(deliveries, key) {
  return (deliveries || []).some((delivery) => (
    delivery?.eventKey === key && ['queued', 'sent', 'delivered', 'suppressed'].includes(delivery?.status)
  ));
}

function decision(partial) {
  return {
    send: false,
    grantPremium: false,
    premiumDays: 0,
    historical: true,
    previewOnly: true,
    ...partial,
  };
}

function reconcileCustomers(snapshot, env = {}, now = new Date()) {
  const families = adultFamilyByEmail(snapshot?.families);
  const deliveries = snapshot?.deliveries || [];
  const seenExplorer = new Set();
  const segments = {
    bookUnregistered: [],
    bundleUnredeemed: [],
    notStarted: [],
    inactiveSevenDays: [],
    firstAdventure: [],
  };
  const journeys = [];

  (snapshot?.orders || []).forEach((order) => {
    const email = normalizeEmail(order?.purchaserEmail || order?.email);
    const product = productFor(order?.productKey);
    const block = blockedOrder(order);
    if (!email || !product || block) {
      if (email && block) {
        journeys.push(decision({
          journey: product?.kind === 'bundle' ? 'bundle_purchase' : 'book_purchase',
          email,
          recipient: redactEmail(email),
          reason: block,
          templateId: null,
        }));
      }
      return;
    }
    const family = families.get(email) || null;
    const historical = isHistorical(order, env);
    if (product.kind === 'book') {
      if (seenExplorer.has(email)) {
        journeys.push(decision({
          journey: 'book_purchase',
          email,
          recipient: redactEmail(email),
          reason: 'duplicate_order',
          templateId: 'explorer_invitation',
          historical,
          previewOnly: historical,
        }));
        return;
      }
      seenExplorer.add(email);
      if (family) {
        journeys.push(decision({
          journey: 'book_purchase',
          email,
          recipient: redactEmail(email),
          reason: 'already_registered',
          templateId: 'explorer_invitation',
          historical,
          previewOnly: historical,
        }));
        return;
      }
      const row = {
        email,
        recipient: redactEmail(email),
        productKey: order.productKey,
        productName: product.name,
        premiumDays: 0,
        historical,
      };
      segments.bookUnregistered.push(row);
      journeys.push(decision({
        journey: 'book_purchase',
        templateId: 'explorer_invitation',
        eligible: true,
        ...row,
        previewOnly: historical,
      }));
      return;
    }
    const redeemed = Boolean(order.claimActivatedAt || order.entitlementStatus === 'active');
    if (!redeemed && !family?.premiumActivated) {
      segments.bundleUnredeemed.push({
        email,
        recipient: redactEmail(email),
        productKey: order.productKey,
        productName: product.name,
        premiumDays: product.premiumDays,
        invitationSent: Boolean(order.invitationSentAt),
        historical,
      });
    }
    journeys.push(decision({
      journey: 'bundle_purchase',
      email,
      recipient: redactEmail(email),
      templateId: 'bundle_claim_reminder',
      reason: order.invitationSentAt ? 'reuse_existing_claim' : 'claim_flow_pending',
      eligible: false,
      queueable: false,
      premiumDays: product.premiumDays,
      historical,
      previewOnly: true,
    }));
  });

  (snapshot?.families || []).forEach((family) => {
    if (family?.role === 'child' || family?.childAccount === true) {
      journeys.push(decision({
        journey: 'registered_not_started',
        recipient: 'child',
        reason: 'child_recipient',
        templateId: null,
      }));
      return;
    }
    const email = normalizeEmail(family?.adultEmail);
    if (!email || family?.role !== 'adult') return;
    if (family.activityKnown === false) {
      journeys.push(decision({
        journey: 'registered_not_started',
        email,
        recipient: redactEmail(email),
        familyId: family.id,
        reason: 'activity_unknown',
        templateId: null,
        eligible: false,
      }));
      return;
    }
    const activity = meaningfulActivity(snapshot?.activities, family.id);
    const registeredAt = Date.parse(family.registeredAt || '');
    if (!activity.length && Number.isFinite(registeredAt) && now.getTime() - registeredAt >= (2 * DAY_MS)) {
      segments.notStarted.push({ email, recipient: redactEmail(email), familyId: family.id });
      journeys.push(decision({
        journey: 'registered_not_started',
        email,
        recipient: redactEmail(email),
        familyId: family.id,
        templateId: 'first_adventure_waiting',
        eligible: true,
        historical: false,
        previewOnly: false,
        eventMilestone: 'not-started',
      }));
    }
    if (activity.length) {
      const last = activity[activity.length - 1];
      const idle = now.getTime() - last.at >= (7 * DAY_MS);
      const resumed = activity.some((item) => item.at > last.at);
      if (idle && !resumed) {
        segments.inactiveSevenDays.push({
          email,
          recipient: redactEmail(email),
          familyId: family.id,
          lastActivityAt: new Date(last.at).toISOString(),
        });
        journeys.push(decision({
          journey: 'inactive_seven_days',
          email,
          recipient: redactEmail(email),
          familyId: family.id,
          templateId: 'flame_still_burning',
          eligible: true,
          historical: false,
          previewOnly: false,
          eventMilestone: new Date(last.at).toISOString(),
        }));
      }
      const first = activity[0];
      segments.firstAdventure.push({
        email,
        recipient: redactEmail(email),
        familyId: family.id,
        completedAt: new Date(first.at).toISOString(),
      });
      journeys.push(decision({
        journey: 'first_adventure',
        email,
        recipient: redactEmail(email),
        familyId: family.id,
        templateId: 'celebrate_first_adventure',
        eligible: true,
        historical: false,
        previewOnly: false,
        eventMilestone: 'first',
      }));
    }
  });

  const activeSince = now.getTime() - (7 * DAY_MS);
  const activeFamilies = new Set();
  (snapshot?.activities || []).forEach((activity) => {
    const at = Date.parse(activity?.completedAt || '');
    if (activity?.familyId && Number.isFinite(at) && at >= activeSince) activeFamilies.add(activity.familyId);
  });
  const purchasers = new Set((snapshot?.orders || []).map((order) => normalizeEmail(order.purchaserEmail || order.email)).filter(Boolean));
  const delivered = (deliveries || []).filter((item) => item.status === 'delivered').length;
  const failed = (deliveries || []).filter((item) => item.status === 'failed' || item.status === 'suppressed').length;
  const queued = (deliveries || []).filter((item) => item.status === 'queued').length;

  return {
    generatedAt: now.toISOString(),
    sendsEnabled: emailsEnabled(env),
    historicalCampaignsEnabled: historicalCampaignsEnabled(env),
    kitWritesEnabled: false,
    counts: {
      purchasers: purchasers.size,
      unregistered: segments.bookUnregistered.length,
      pendingRedemptions: segments.bundleUnredeemed.length,
      registeredInactive: segments.notStarted.length + segments.inactiveSevenDays.length,
      activeSevenDays: activeFamilies.size,
      queued,
      delivered,
      failedOrSuppressed: failed,
      attributedRegistrations: (snapshot?.families || []).filter((family) => family?.attributedToOutreach === true && family?.role === 'adult').length,
      firstActivityAfterRegistration: (snapshot?.families || []).filter((family) => family?.firstActivityAfterRegistration === true).length,
      returningFamilies: (snapshot?.families || []).filter((family) => family?.returning === true).length,
      consentGranted: (snapshot?.families || []).filter((family) => family?.role === 'adult' && family?.marketingConsent === true).length,
      consentUnknown: (snapshot?.families || []).filter((family) => family?.role === 'adult' && family?.consentStatus === 'unknown').length,
      consentDenied: (snapshot?.families || []).filter((family) => family?.role === 'adult' && (family?.consentStatus === 'denied' || family?.unsubscribedAt)).length,
    },
    segments,
    journeys,
  };
}

function marketingBlocked(family, template) {
  if (!template || template.classification !== 'marketing') return null;
  if (family?.role === 'child' || family?.childAccount === true) return 'child_recipient';
  if (family?.unsubscribedAt || family?.suppressed === true) return 'unsubscribed';
  if (family?.consentStatus === 'denied') return 'consent_required';
  if (family?.marketingConsent === true || family?.consentStatus === 'granted') return null;
  if (family?.consentStatus === 'unknown') return 'consent_unknown';
  if (family && family.marketingConsent === false) return 'consent_required';
  return 'consent_unknown';
}

function consentFor(item, snapshot) {
  const template = item?.templateId ? TEMPLATES[item.templateId] : null;
  if (!template || template.classification !== 'marketing') return null;
  const family = (snapshot?.families || []).find((candidate) => (
    normalizeEmail(candidate?.adultEmail) === item.email && candidate?.role === 'adult'
  ));
  if (family) return marketingBlocked(family, template);
  const order = (snapshot?.orders || []).find((candidate) => (
    normalizeEmail(candidate?.purchaserEmail || candidate?.email) === item.email
  ));
  if (order?.consentStatus || order?.marketingConsent === true || order?.unsubscribedAt) {
    return marketingBlocked({ ...order, role: 'adult' }, template);
  }
  return 'consent_unknown';
}

function reviewJourney(item, snapshot, env = {}, now = new Date()) {
  const template = item.templateId ? TEMPLATES[item.templateId] : null;
  const key = item.email && template
    ? eventKey(item.journey, item.email, item.eventMilestone || item.productKey || template.id)
    : null;
  const consent = consentFor(item, snapshot);
  const finish = (result) => ({ ...result, consent });
  if (!item.eligible || !template) {
    return finish({ ...item, send: false, audit: auditEntry(key, item, 'suppressed') });
  }
  const family = (snapshot?.families || []).find((candidate) => normalizeEmail(candidate?.adultEmail) === item.email && candidate?.role === 'adult');
  if (item.historical || item.previewOnly) {
    return finish({ ...item, send: false, reason: 'historical_preview', audit: auditEntry(key, item, 'preview') });
  }
  const consentBlock = marketingBlocked(family, template);
  if (consentBlock) return finish({ ...item, send: false, reason: consentBlock, audit: auditEntry(key, item, 'suppressed') });
  if (alreadySent(snapshot?.deliveries, key)) {
    return finish({ ...item, send: false, reason: 'duplicate', audit: auditEntry(key, item, 'duplicate') });
  }
  if (!template.essential && inQuietHours(now)) {
    return finish({ ...item, send: false, reason: 'quiet_hours', audit: auditEntry(key, item, 'suppressed') });
  }
  if (!template.essential && priorNonessential(snapshot?.deliveries, item.email, now, family?.recipientHash) >= MAX_NONESSENTIAL_PER_WEEK) {
    return finish({ ...item, send: false, reason: 'frequency_cap', audit: auditEntry(key, item, 'suppressed') });
  }
  if (!emailsEnabled(env)) {
    return finish({ ...item, send: false, reason: 'emails_disabled', audit: auditEntry(key, item, 'preview') });
  }
  if (item.historical && !historicalCampaignsEnabled(env)) {
    return finish({ ...item, send: false, reason: 'historical_preview', audit: auditEntry(key, item, 'preview') });
  }
  return finish({ ...item, send: true, reason: 'ready', eventKey: key, audit: auditEntry(key, item, 'ready') });
}

function auditEntry(key, item, outcome) {
  return {
    eventKey: key,
    templateId: item.templateId || null,
    templateVersion: item.templateId ? TEMPLATES[item.templateId]?.version || null : null,
    outcome,
    recipient: item.recipient || redactEmail(item.email),
  };
}

function planEngagement(snapshot, env = {}, now = new Date()) {
  const reconciled = reconcileCustomers(snapshot, env, now);
  const reviews = reconciled.journeys.map((item) => reviewJourney(item, snapshot, env, now));
  return {
    ...reconciled,
    reviews,
    audit: reviews.map((item) => item.audit).filter(Boolean),
  };
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderTemplate(templateId, options = {}) {
  const template = TEMPLATES[templateId];
  if (!template) return null;
  const ctaUrl = `${ORIGIN}${template.ctaPath}`;
  const paragraphs = {
    explorer_invitation: [
      'Thank you for supporting Caiden\'s Courage.',
      'Focus Flame Academy is a place for interactive reading and social-emotional learning. Caiden, B-4, and the Focus Flame are ready when you are.',
      'You can create a free Explorer account. This invitation does not include premium Academy access.',
    ],
    bundle_claim_reminder: [
      'Your bundle claim is still open on the existing claim page.',
      'Adventure includes 30 premium days and Signature includes 90 premium days, only after the purchased claim is completed.',
      'This reminder does not create a second invitation or any extra access.',
    ],
    first_adventure_waiting: [
      'Welcome to Focus Flame Academy.',
      'When you are ready, help your Explorer begin with the B-4 baseline check-in or Week 1.',
    ],
    flame_still_burning: [
      'It has been a little while since the last adventure.',
      'The next story in Ember Forest is ready whenever you and your Explorer want to continue.',
    ],
    celebrate_first_adventure: [
      'Your Explorer completed a first adventure.',
      'That is a real step. The next activity is ready when you want to continue.',
    ],
  }[templateId];
  const text = [
    template.subject,
    '',
    ...paragraphs,
    '',
    `${template.ctaLabel}: ${ctaUrl}`,
    '',
    `From ${SENDER}`,
    template.unsubscribe
      ? (options.unsubscribeUrl ? `Unsubscribe: ${options.unsubscribeUrl}` : 'A signed unsubscribe link is added for each adult when sending is separately approved. This preview has no working link.')
      : 'This message is about your Caiden\'s Courage purchase.',
  ].join('\n');
  const html = `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:0;background:#f6f3ee;color:#16284a;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:24px;">
<tr><td style="padding:28px 24px;font-family:Georgia,serif;">
<p style="margin:0;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#8a6414;">Caiden's Courage</p>
<h1 style="margin:12px 0 0;font-size:28px;line-height:1.25;">${escapeHtml(template.subject)}</h1>
${paragraphs.map((paragraph) => `<p style="margin:16px 0 0;font-size:16px;line-height:1.55;">${escapeHtml(paragraph)}</p>`).join('')}
<p style="margin:24px 0 0;"><a href="${ctaUrl}" style="display:inline-block;background:#F2D06B;color:#16284a;text-decoration:none;border-radius:999px;padding:12px 18px;font-weight:700;">${escapeHtml(template.ctaLabel)}</a></p>
<p style="margin:24px 0 0;font-size:13px;line-height:1.5;">${template.unsubscribe ? (options.unsubscribeUrl ? `Unsubscribe: ${escapeHtml(options.unsubscribeUrl)}` : 'A signed unsubscribe link is added for each adult when sending is separately approved. This preview has no working link.') : 'This message is about your Caiden\'s Courage purchase.'}</p>
</td></tr></table></td></tr></table></body></html>`;
  return {
    ...template,
    sender: SENDER,
    ctaUrl,
    text,
    html,
  };
}

function planKitWrite(env = {}) {
  if (env.ENGAGEMENT_EMAILS_ENABLED !== 'true' || env.KIT_ENABLED !== 'true') {
    return { write: false, reason: 'kit_writes_disabled' };
  }
  return { write: false, reason: 'kit_write_not_activated' };
}

function unsubscribeReady(review) {
  const template = review?.templateId ? TEMPLATES[review.templateId] : null;
  if (!template?.unsubscribe) return true;
  return /^https:\/\/caidenscourage\.com\/\.netlify\/functions\/engagement-unsubscribe\?token=[\w.-]+$/.test(review?.unsubscribeUrl || '');
}

function executeEngagementSend(review, env = {}, mailer) {
  if (!unsubscribeReady(review)) {
    return { sent: false, reason: 'unsubscribe_missing', mailerCalled: false, grantPremium: false };
  }
  void env;
  void mailer;
  return { sent: false, reason: 'phase_send_locked', mailerCalled: false, grantPremium: false };
}

function prepareCampaign(plan, segment) {
  const reviews = (plan?.reviews || []).filter((item) => item.journey === segment && item.queueable !== false && item.templateId !== 'bundle_claim_reminder');
  const suppressed = {};
  const candidates = [];
  reviews.forEach((item) => {
    const blocked = !item.eligible || !['historical_preview', 'emails_disabled', 'ready'].includes(item.reason);
    const template = item.templateId ? TEMPLATES[item.templateId] : null;
    const consentBlock = template?.classification === 'marketing' ? item.consent : null;
    if (blocked) suppressed[item.reason || 'suppressed'] = (suppressed[item.reason || 'suppressed'] || 0) + 1;
    else if (consentBlock) suppressed[consentBlock] = (suppressed[consentBlock] || 0) + 1;
    else candidates.push(item.recipient);
  });
  const templateId = candidates.length ? reviews.find((item) => item.eligible && !item.consent)?.templateId || null : null;
  const previewTemplate = segment === 'book_purchase' ? TEMPLATES.explorer_invitation : TEMPLATES[templateId] || null;
  return {
    segment,
    templateId,
    templateVersion: templateId ? TEMPLATES[templateId]?.version || null : null,
    title: previewTemplate?.subject || null,
    ctaLabel: previewTemplate?.ctaLabel || null,
    ctaUrl: previewTemplate ? `${ORIGIN}${previewTemplate.ctaPath}` : null,
    recipientCount: candidates.length,
    suppressed,
    status: 'draft',
    immutable: true,
    send: false,
    grantPremium: false,
    snapshotId: [segment, templateId || 'none', plan?.generatedAt || 'undated', candidates.length].join(':'),
  };
}

function approveCampaign(draft, env = {}) {
  if (!draft?.snapshotId || !draft.templateId || draft.templateId === 'bundle_claim_reminder') {
    return { approved: false, send: false, reason: 'campaign_not_allowed', grantPremium: false };
  }
  const authorized = env.ENGAGEMENT_EMAILS_ENABLED === 'true' && env.ENGAGEMENT_SEND_AUTHORIZED === 'true';
  return {
    ...draft,
    status: 'approved',
    approved: true,
    persisted: false,
    sendAuthorized: authorized,
    send: false,
    reason: authorized ? 'phase_send_locked' : 'emails_disabled',
    grantPremium: false,
  };
}

function engagementReport(snapshot, env = {}, now = new Date()) {
  const plan = planEngagement(snapshot, env, now);
  const cutoff = activationCutoff(env);
  const ordersComplete = snapshot?.ordersComplete !== false;
  const familiesComplete = snapshot?.familiesComplete !== false;
  const claimsComplete = snapshot?.claimsComplete !== false;
  const activityKnown = snapshot?.activityKnown !== false;
  const earliest = new Map();
  const blockedEmails = new Set();
  (snapshot?.orders || []).forEach((order) => {
    const email = normalizeEmail(order?.purchaserEmail || order?.email);
    if (!email) return;
    if (blockedOrder(order)) {
      blockedEmails.add(email);
      return;
    }
    const created = Date.parse(order?.createdAt || '');
    const previous = earliest.get(email);
    if (!Number.isFinite(created)) return;
    if (previous == null || created < previous) earliest.set(email, created);
  });
  earliest.forEach((_created, email) => blockedEmails.delete(email));
  let historicalPurchasers = 0;
  let newPurchasers = 0;
  earliest.forEach((created) => {
    if (!cutoff || created < cutoff) historicalPurchasers += 1;
    else newPurchasers += 1;
  });
  const limitations = [];
  if (!ordersComplete) limitations.push('orders_incomplete');
  if (!familiesComplete) limitations.push('families_incomplete');
  if (!claimsComplete) limitations.push('claims_incomplete');
  if (!activityKnown) limitations.push('activity_unknown');
  if (!cutoff) limitations.push('historical_cutoff_unset');
  limitations.push('consent_unknown');
  if (snapshot?.preferencesComplete === false) limitations.push('preference_source_missing');
  limitations.push('stripe_audience_not_loaded');
  const known = (ready, value) => (ready ? value : null);
  const registrationReady = ordersComplete && familiesComplete;
  const preferencesReady = snapshot?.preferencesComplete !== false && familiesComplete;
  const deliveriesReady = snapshot?.deliveriesComplete === true;
  const deliveryRows = snapshot?.deliveries || [];
  const deliveryCount = (statuses) => deliveryRows.filter((delivery) => statuses.includes(delivery?.status)).length;
  const adults = (snapshot?.families || []).filter((family) => family?.role === 'adult' && family?.childAccount !== true);
  const draft = prepareCampaign(plan, 'book_purchase');
  return {
    refreshedAt: now.toISOString(),
    sendsEnabled: false,
    approvalsEnabled: false,
    grantPremium: false,
    historicalCutoff: cutoff ? new Date(cutoff).toISOString() : null,
    completeness: ordersComplete && familiesComplete && claimsComplete && activityKnown ? 'complete' : 'partial',
    activityKnown,
    limitations,
    counts: {
      purchasers: known(ordersComplete, earliest.size),
      bookUnregistered: known(registrationReady, plan.segments.bookUnregistered.length),
      bundleUnredeemed: known(ordersComplete && claimsComplete, plan.segments.bundleUnredeemed.length),
      notStarted: known(activityKnown && familiesComplete, plan.segments.notStarted.length),
      inactiveSevenDays: known(activityKnown && familiesComplete, plan.segments.inactiveSevenDays.length),
      firstAdventure: known(activityKnown && familiesComplete, plan.segments.firstAdventure.length),
      explorerCandidates: known(registrationReady, plan.segments.bookUnregistered.length),
      suppressed: known(ordersComplete, blockedEmails.size),
      historicalPurchasers: known(ordersComplete, historicalPurchasers),
      newPurchasers: cutoff && ordersComplete ? newPurchasers : null,
      consentGranted: known(preferencesReady, adults.filter((family) => !family.unsubscribedAt && family.marketingConsent === true).length),
      consentUnknown: known(preferencesReady, adults.filter((family) => !family.unsubscribedAt && family.consentStatus === 'unknown').length),
      consentDenied: known(preferencesReady, adults.filter((family) => !family.unsubscribedAt && family.consentStatus !== 'unknown' && family.marketingConsent !== true).length),
      unsubscribed: known(preferencesReady, adults.filter((family) => Boolean(family.unsubscribedAt)).length),
      deliveryQueued: known(deliveriesReady, deliveryCount(['queued'])),
      deliverySent: known(deliveriesReady, deliveryCount(['sent', 'delivered'])),
      deliveryFailed: known(deliveriesReady, deliveryCount(['failed', 'suppressed'])),
    },
    stripeAudience: {
      status: 'not_loaded',
      qualifyingOrders: null,
      note: 'Historical Stripe purchasers stay separate from bookstore orders and are not loaded.',
    },
    draft: {
      title: draft.title,
      ctaLabel: draft.ctaLabel,
      ctaUrl: draft.ctaUrl,
      status: 'draft',
      send: false,
      grantPremium: false,
      recipientCount: draft.recipientCount,
      suppressed: draft.suppressed,
      templateId: draft.templateId,
      snapshotId: draft.snapshotId,
    },
  };
}

function buildEngagementPreview(now = new Date('2026-11-17T18:00:00Z')) {
  const snapshot = {
    orders: [
      { purchaserEmail: 'adult.one@example.com', productKey: 'paperback', status: 'paid', createdAt: '2026-10-01T00:00:00Z' },
      { purchaserEmail: 'adult.one@example.com', productKey: 'paperback', status: 'paid', createdAt: '2026-10-02T00:00:00Z' },
      { purchaserEmail: 'adult.two@example.com', productKey: 'hardcover', status: 'paid', createdAt: '2026-10-03T00:00:00Z' },
      { purchaserEmail: 'adult.three@example.com', productKey: 'courage_adventure_paperback_bundle', status: 'paid', createdAt: '2026-10-04T00:00:00Z', invitationSentAt: '2026-10-04T00:10:00Z' },
      { purchaserEmail: 'adult.four@example.com', productKey: 'courage_adventure_bundle', status: 'paid', createdAt: '2026-10-05T00:00:00Z', invitationSentAt: '2026-10-05T00:10:00Z' },
      { purchaserEmail: 'adult.five@example.com', productKey: 'paperback', status: 'refunded', createdAt: '2026-10-06T00:00:00Z', refunded: true },
    ],
    families: [
      { id: 'family-registered', role: 'adult', adultEmail: 'adult.two@example.com', registeredAt: '2026-11-10T18:00:00Z', marketingConsent: true },
      { id: 'family-new', role: 'adult', adultEmail: 'adult.new@example.com', registeredAt: '2026-11-14T18:00:00Z', marketingConsent: false },
      { id: 'family-idle', role: 'adult', adultEmail: 'adult.idle@example.com', registeredAt: '2026-10-01T18:00:00Z', marketingConsent: true, unsubscribedAt: null },
      { id: 'family-returned', role: 'adult', adultEmail: 'adult.back@example.com', registeredAt: '2026-10-01T18:00:00Z', marketingConsent: true, returning: true },
      { id: 'family-child', role: 'child', adultEmail: 'child@example.com', childAccount: true },
    ],
    activities: [
      { familyId: 'family-idle', completedAt: '2026-11-01T18:00:00Z', kind: 'adventure' },
      { familyId: 'family-returned', completedAt: '2026-11-01T18:00:00Z', kind: 'adventure' },
      { familyId: 'family-returned', completedAt: '2026-11-17T17:00:00Z', kind: 'adventure' },
    ],
    deliveries: [],
  };
  const plan = planEngagement(snapshot, {}, now);
  return {
    ...plan,
    source: 'synthetic_preview',
    templates: Object.keys(TEMPLATES).map((id) => renderTemplate(id)),
  };
}

module.exports = {
  ORIGIN,
  PRODUCTS,
  TEMPLATES,
  MAX_NONESSENTIAL_PER_WEEK,
  buildEngagementPreview,
  executeEngagementSend,
  inQuietHours,
  planKitWrite,
  normalizeEmail,
  planEngagement,
  engagementReport,
  prepareCampaign,
  approveCampaign,
  reconcileCustomers,
  renderTemplate,
};
