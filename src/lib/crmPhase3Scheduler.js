'use strict';

const {
  MAX_DELIVERY_ATTEMPTS,
  MAX_NONESSENTIAL_PER_WEEK,
  cancellationReason,
  findDuplicate,
  inQuietHours,
  journeyStateFor,
  nextQuietHoursEnd,
  normalizeEmail,
  planJourney,
  recommendedJourney,
  suppressionFor,
} = require('./crmPhase2Engine');
const {
  ACADEMY_AUTOMATIONS,
  campaignAudience,
  evaluateAcademyTrigger,
  nextSchedulerRun,
  renderCampaign,
} = require('./crmPhase4Engine');
const {
  generateAutomaticNewsletter,
  newsletterAlreadyDelivered,
  wednesdayTenAmIso,
  weekKey,
} = require('./crmNewsletterEngine');
const {
  generateWeeklyReport,
  isStudentSchoolEmail,
  prepareDueFollowUps,
  runGrowthDiscovery,
  timezoneForState,
} = require('./crmGrowthEngine');

const RETRY_DELAYS_MS = [15 * 60 * 1000, 60 * 60 * 1000, 6 * 60 * 60 * 1000];

function marketingSendsActivated(env = process.env) {
  return env.ENGAGEMENT_EMAILS_ENABLED === 'true'
    && env.CRM_MARKETING_SENDS_ACTIVATED === 'true';
}

function transactionalSendsActivated(env = process.env) {
  return env.ENGAGEMENT_EMAILS_ENABLED === 'true'
    && env.CRM_TRANSACTIONAL_SENDS_ACTIVATED === 'true';
}

function liveSendAllowed(job, env = process.env) {
  if (env.CRM_ENGAGEMENT_EMERGENCY_STOP === 'true') return false;
  if (job?.classification === 'marketing' || job?.classification === 'educational' || job?.essential !== true) {
    return marketingSendsActivated(env);
  }
  return transactionalSendsActivated(env);
}

function emergencyStopActive(store, env = process.env) {
  return store?.engagementEmergencyStop === true || env.CRM_ENGAGEMENT_EMERGENCY_STOP === 'true';
}

function ensureCollections(store) {
  store.enrollments = store.enrollments || [];
  store.deliveries = store.deliveries || [];
  store.queue = store.queue || [];
  store.activity = store.activity || [];
  store.suppressions = store.suppressions || [];
  store.journeyStates = store.journeyStates || {};
  store.templateOverrides = store.templateOverrides || {};
  store.campaigns = store.campaigns || [];
  store.newsletterConfig = store.newsletterConfig || { generationMode: 'draft', publishingMode: false };
  store.automationConfig = store.automationConfig || {};
  store.suppressionLog = store.suppressionLog || [];
  store.scheduler = store.scheduler || { lastSuccessfulRun: null, nextScheduledRun: null, lastError: null };
  return store;
}

function automationEnabled(store, automationId) {
  const config = store.automationConfig?.[automationId];
  if (config) return config.enabled === true && config.status !== 'Disabled' && config.status !== 'Paused';
  return journeyStateFor(store, automationId) === 'Active';
}

function recordActivity(store, entry) {
  store.activity.unshift({
    id: `activity-${store.activity.length + 1}`,
    at: entry.at,
    ...entry,
  });
}

function enqueueEnrollment(store, { contact, journeyId, now = new Date(), eventKey } = {}) {
  ensureCollections(store);
  const plan = planJourney({
    journeyId,
    contact,
    deliveries: store.deliveries,
    suppressions: store.suppressions,
    now,
    eventKey,
    enrollmentRequested: true,
    journeyState: journeyStateFor(store, journeyId),
    templateOverrides: store.templateOverrides,
    mediaLibrary: store.emailMedia,
  });
  if (!plan.enroll) return { ok: false, plan };

  const scheduledFor = plan.scheduledFor || now.toISOString();
  const status = plan.scheduled ? 'Scheduled' : 'Active';
  const enrollment = {
    id: `enrollment-${store.enrollments.length + 1}`,
    contactId: contact.id,
    email: contact.email,
    journeyId,
    eventKey: plan.eventKey,
    status,
    send: false,
    scheduledFor,
    createdAt: now.toISOString(),
  };
  const job = {
    id: `job-${store.queue.length + 1}`,
    enrollmentId: enrollment.id,
    contactId: contact.id,
    email: contact.email,
    journeyId,
    eventKey: plan.eventKey,
    classification: plan.classification,
    essential: plan.essential,
    status,
    attempts: 0,
    scheduledFor,
    createdAt: now.toISOString(),
    send: false,
  };
  store.enrollments.push(enrollment);
  store.queue.push(job);
  store.deliveries.push({
    id: `delivery-${store.deliveries.length + 1}`,
    email: contact.email,
    eventKey: plan.eventKey,
    status,
    classification: plan.classification,
    essential: plan.essential,
    createdAt: enrollment.createdAt,
    scheduledFor,
  });
  recordActivity(store, {
    type: status === 'Scheduled' ? 'automation_scheduled' : 'automation_enrolled',
    contactId: contact.id,
    at: enrollment.createdAt,
    detail: `${journeyId} ${status.toLowerCase()} in isolated preview. Live send remains off.`,
  });
  return { ok: true, enrollment, job, plan };
}

function cancelEnrollment(store, { eventKey, reason, now = new Date() } = {}) {
  ensureCollections(store);
  const enrollment = store.enrollments.find((row) => row.eventKey === eventKey);
  const job = store.queue.find((row) => row.eventKey === eventKey);
  if (enrollment) enrollment.status = 'Completed';
  if (job) {
    job.status = 'Completed';
    job.cancelledReason = reason || 'cancelled';
  }
  const delivery = store.deliveries.find((row) => row.eventKey === eventKey);
  if (delivery && !['Delivered', 'delivered', 'sent'].includes(delivery.status)) {
    delivery.status = 'Completed';
    delivery.cancelledReason = reason || 'cancelled';
  }
  recordActivity(store, {
    type: 'automation_cancelled',
    contactId: enrollment?.contactId || job?.contactId || null,
    at: now.toISOString(),
    detail: `${eventKey} cancelled: ${reason || 'cancelled'}.`,
  });
  return { ok: true, reason: reason || 'cancelled' };
}

function suppressContact(store, email, reason, now = new Date()) {
  ensureCollections(store);
  const normalized = normalizeEmail(email);
  const contact = findDuplicate(store.contacts, normalized);
  if (contact) {
    if (reason === 'unsubscribed') contact.unsubscribedAt = now.toISOString();
    if (reason === 'bounced') contact.bouncedAt = now.toISOString();
    if (reason === 'complained') contact.complainedAt = now.toISOString();
    contact.marketingConsent = false;
  }
  if (normalized && !store.suppressions.some((row) => normalizeEmail(row.email) === normalized && row.reason === reason)) {
    store.suppressions.push({ email: normalized, reason, at: now.toISOString() });
  }
  for (const job of store.queue) {
    if (normalizeEmail(job.email) === normalized && !['Delivered', 'Completed'].includes(job.status)) {
      job.status = 'Suppressed';
    }
  }
  for (const enrollment of store.enrollments) {
    if (normalizeEmail(enrollment.email) === normalized && !['Delivered', 'Completed'].includes(enrollment.status)) {
      enrollment.status = 'Suppressed';
    }
  }
  recordActivity(store, {
    type: 'contact_suppressed',
    contactId: contact?.id || null,
    at: now.toISOString(),
    detail: `${normalized || 'unknown'} suppressed: ${reason}.`,
  });
  return { ok: true, contact };
}

function enableJourney(store, journeyId, now = new Date()) {
  ensureCollections(store);
  store.journeyStates[journeyId] = 'Active';
  store.automationConfig[journeyId] = {
    ...(store.automationConfig[journeyId] || { id: journeyId }),
    enabled: true,
    status: 'Active',
  };
  recordActivity(store, {
    type: 'automation_enabled',
    at: now.toISOString(),
    detail: `${journeyId} enabled.`,
  });
  return { ok: true, journeyId, status: 'Active' };
}

function disableJourney(store, journeyId, now = new Date()) {
  ensureCollections(store);
  store.journeyStates[journeyId] = 'Disabled';
  store.automationConfig[journeyId] = {
    ...(store.automationConfig[journeyId] || { id: journeyId }),
    enabled: false,
    status: 'Disabled',
  };
  for (const job of store.queue) {
    if (job.journeyId === journeyId && ['Scheduled', 'Active', 'Paused', 'Claimed'].includes(job.status)) {
      job.status = 'Completed';
      job.cancelledReason = 'automation_disabled';
    }
  }
  recordActivity(store, {
    type: 'automation_disabled',
    at: now.toISOString(),
    detail: `${journeyId} disabled.`,
  });
  return { ok: true, journeyId, status: 'Disabled' };
}

function setEmergencyStop(store, enabled, now = new Date()) {
  ensureCollections(store);
  store.engagementEmergencyStop = enabled === true;
  recordActivity(store, {
    type: enabled ? 'emergency_stop_enabled' : 'emergency_stop_cleared',
    at: now.toISOString(),
    detail: enabled ? 'Global engagement emergency stop enabled.' : 'Global engagement emergency stop cleared.',
  });
  return { ok: true, emergencyStop: store.engagementEmergencyStop };
}

function configureAutomation(store, journeyId, patch = {}, now = new Date()) {
  ensureCollections(store);
  store.automationConfig[journeyId] = {
    ...(store.automationConfig[journeyId] || { id: journeyId, enabled: false, status: 'Disabled' }),
    ...patch,
    id: journeyId,
  };
  recordActivity(store, {
    type: 'automation_configured',
    at: now.toISOString(),
    detail: `${journeyId} configuration updated.`,
  });
  return { ok: true, config: store.automationConfig[journeyId] };
}

function claimJob(store, job, now = new Date()) {
  if (job.status === 'Claimed' && job.claimedAt && Date.parse(job.claimedAt) > now.getTime() - 5 * 60 * 1000) {
    return false;
  }
  job.claimToken = `claim-${job.id}-${now.getTime()}`;
  job.claimedAt = now.toISOString();
  job.status = 'Claimed';
  return true;
}

function recentNonessentialTouches(store, email, now) {
  const normalized = normalizeEmail(email);
  const start = now.getTime() - (7 * 24 * 60 * 60 * 1000);
  const keys = new Set();
  for (const delivery of store.deliveries || []) {
    if (normalizeEmail(delivery.email) !== normalized) continue;
    if (delivery.essential === true || delivery.classification === 'transactional') continue;
    if (!['queued', 'held', 'scheduled', 'sent', 'delivered', 'previewed', 'Scheduled', 'Active', 'Paused', 'Delivered', 'Failed'].includes(delivery.status)) continue;
    const at = Date.parse(delivery.sentAt || delivery.createdAt || '');
    if (Number.isFinite(at) && at >= start) keys.add(delivery.eventKey || delivery.id);
  }
  for (const job of store.queue || []) {
    if (normalizeEmail(job.email) !== normalized) continue;
    if (job.essential === true || job.classification === 'transactional') continue;
    if (!['Scheduled', 'Active', 'Paused', 'Claimed'].includes(job.status)) continue;
    const at = Date.parse(job.createdAt || job.scheduledFor || '');
    if (Number.isFinite(at) && at >= start) keys.add(job.eventKey || job.id);
  }
  return keys.size;
}

function enqueueAcademyJob(store, { household, automationId, now, digestItems }) {
  const email = automationId === 'academy_facilitator_weekly'
    ? household.facilitatorEmail
    : household.parentEmail;
  const eventKey = ['academy', automationId, email, household.studentId || household.programCode, now.toISOString().slice(0, 10)].join(':');
  if (store.queue.some((job) => job.eventKey === eventKey)) {
    return { queued: false, reason: 'idempotent_duplicate' };
  }
  const automation = ACADEMY_AUTOMATIONS[automationId];
  if (automation?.essential !== true && recentNonessentialTouches(store, email, now) >= MAX_NONESSENTIAL_PER_WEEK) {
    return { queued: false, reason: 'frequency_cap' };
  }
  const scheduledFor = !automation.essential && inQuietHours(now)
    ? nextQuietHoursEnd(now).toISOString()
    : now.toISOString();
  const job = {
    id: `job-${store.queue.length + 1}`,
    email,
    journeyId: automationId,
    eventKey,
    classification: automation.classification,
    essential: automation.essential === true,
    status: Date.parse(scheduledFor) > now.getTime() ? 'Scheduled' : 'Active',
    attempts: 0,
    scheduledFor,
    createdAt: now.toISOString(),
    send: false,
    digestItems: digestItems || null,
    studentId: household.studentId || null,
    providerIdempotencyKey: eventKey,
  };
  store.queue.push(job);
  store.deliveries.push({
    id: `delivery-${store.deliveries.length + 1}`,
    email,
    eventKey,
    status: job.status,
    classification: job.classification,
    essential: job.essential,
    createdAt: job.createdAt,
    scheduledFor,
  });
  return { queued: true, job };
}

function runAutonomousEligibility(store, now = new Date()) {
  ensureCollections(store);
  const queued = [];
  const suppressed = [];
  const households = store.academy?.households || [];

  for (const household of households) {
    const parentReminders = [];
    for (const automationId of Object.keys(ACADEMY_AUTOMATIONS)) {
      if (automationId === 'academy_parent_digest') continue;
      if (!automationEnabled(store, automationId)) continue;
      const evaluation = evaluateAcademyTrigger(automationId, household, now);
      if (!evaluation.eligible) {
        suppressed.push({
          automationId,
          email: household.parentEmail,
          reason: evaluation.reason,
        });
        store.suppressionLog.push({
          at: now.toISOString(),
          automationId,
          email: household.parentEmail,
          reason: evaluation.reason,
        });
        continue;
      }
      if (automationId !== 'academy_facilitator_weekly' && automationId !== 'academy_access_expiring') {
        parentReminders.push(automationId);
        continue;
      }
      const result = enqueueAcademyJob(store, { household, automationId, now });
      if (result.queued) queued.push(result.job);
    }
    if (parentReminders.length > 1 && automationEnabled(store, 'academy_parent_digest')) {
      const result = enqueueAcademyJob(store, {
        household,
        automationId: 'academy_parent_digest',
        now,
        digestItems: parentReminders,
      });
      if (result.queued) queued.push(result.job);
    } else {
      for (const automationId of parentReminders) {
        const result = enqueueAcademyJob(store, { household, automationId, now });
        if (result.queued) queued.push(result.job);
      }
    }
  }

  for (const contact of store.contacts || []) {
    if (contact.isChild || contact.role === 'student') continue;
    const journeyId = recommendedJourney(contact);
    if (!journeyId || !automationEnabled(store, journeyId)) continue;
    const enrolled = enqueueEnrollment(store, { contact, journeyId, now });
    if (enrolled.ok) queued.push(enrolled.job);
    else if (enrolled.plan?.reason) {
      suppressed.push({ journeyId, email: contact.email, reason: enrolled.plan.reason });
    }
    if (
      journeyId !== 'referral_invitation'
      && (contact.verifiedPurchase || contact.academyActivatedAt)
      && automationEnabled(store, 'referral_invitation')
    ) {
      const referral = enqueueEnrollment(store, { contact, journeyId: 'referral_invitation', now });
      if (referral.ok) queued.push(referral.job);
    }
    if (
      journeyId !== 'school_partnership_follow_up'
      && ['school_prospect', 'institutional_partner'].includes(contact.classification)
      && automationEnabled(store, 'school_partnership_follow_up')
    ) {
      const followUp = enqueueEnrollment(store, { contact, journeyId: 'school_partnership_follow_up', now });
      if (followUp.ok) queued.push(followUp.job);
    }
  }

  generateAutomaticNewsletter(store, now);
  runGrowthDiscovery(store, now);
  prepareDueFollowUps(store, now);
  generateWeeklyReport(store, now);

  for (const campaign of store.campaigns || []) {
    if (campaign.status !== 'Scheduled') continue;
    if (campaign.kind === 'newsletter' && newsletterAlreadyDelivered(store, campaign.weekKey || weekKey(now))) {
      suppressed.push({ campaignId: campaign.id, reason: 'duplicate_weekly_delivery' });
      continue;
    }
    if (campaign.reviewed !== true) {
      campaign.status = 'Draft';
      suppressed.push({ campaignId: campaign.id, reason: 'unreviewed_content' });
      continue;
    }
    if (campaign.scheduledFor && Date.parse(campaign.scheduledFor) > now.getTime()) continue;
    if (!automationEnabled(store, campaign.kind === 'newsletter' ? 'courage_chronicle' : campaign.id) && campaign.kind === 'newsletter') {
      continue;
    }
    const audience = campaignAudience(store, campaign);
    for (const contact of audience) {
      if (isStudentSchoolEmail(contact.email)) {
        suppressed.push({ campaignId: campaign.id, email: contact.email, reason: 'student_school_email' });
        continue;
      }
      if (recentNonessentialTouches(store, contact.email, now) >= MAX_NONESSENTIAL_PER_WEEK) {
        suppressed.push({ campaignId: campaign.id, email: contact.email, reason: 'frequency_cap' });
        continue;
      }
      const eventKey = ['campaign', campaign.id, contact.email, campaign.scheduledFor || campaign.id].join(':');
      if (store.queue.some((job) => job.eventKey === eventKey)) continue;
      const rendered = renderCampaign(campaign, contact, { mediaLibrary: store.emailMedia, store, now });
      const recipientZone = contact.timeZone || timezoneForState(contact.state) || 'America/Los_Angeles';
      let scheduledFor = inQuietHours(now) ? nextQuietHoursEnd(now).toISOString() : now.toISOString();
      if (campaign.kind === 'newsletter') {
        scheduledFor = campaign.customEdition === true && campaign.scheduledFor
          ? campaign.scheduledFor
          : wednesdayTenAmIso(now, recipientZone);
      }
      store.queue.push({
        id: `job-${store.queue.length + 1}`,
        email: contact.email,
        journeyId: campaign.id,
        eventKey,
        classification: 'marketing',
        essential: false,
        status: Date.parse(scheduledFor) > now.getTime() || inQuietHours(now) ? 'Scheduled' : 'Active',
        attempts: 0,
        scheduledFor,
        createdAt: now.toISOString(),
        send: false,
        subject: rendered.subject,
        providerIdempotencyKey: eventKey,
      });
      store.deliveries.push({
        id: `delivery-${store.deliveries.length + 1}`,
        email: contact.email,
        eventKey,
        status: Date.parse(scheduledFor) > now.getTime() ? 'Scheduled' : 'Active',
        classification: 'marketing',
        essential: false,
        createdAt: now.toISOString(),
        scheduledFor,
      });
    }
    campaign.status = campaign.recurrence === 'weekly' ? 'Scheduled' : 'Active';
    if (campaign.kind === 'newsletter') {
      campaign.deliveredWeekKeys = [...(campaign.deliveredWeekKeys || []), campaign.weekKey || weekKey(now)];
    }
    if (campaign.recurrence === 'weekly') {
      campaign.scheduledFor = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
      campaign.reviewed = false;
      if (campaign.kind === 'newsletter') {
        campaign.weekKey = weekKey(new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000));
      }
    }
    campaign.history = campaign.history || [];
    campaign.history.unshift({ at: now.toISOString(), event: 'processed', audience: audience.length });
  }

  return { queued, suppressed };
}

function pauseJourney(store, journeyId, now = new Date()) {
  ensureCollections(store);
  store.journeyStates[journeyId] = 'Paused';
  store.automationConfig[journeyId] = {
    ...(store.automationConfig[journeyId] || { id: journeyId }),
    enabled: true,
    status: 'Paused',
  };
  for (const job of store.queue) {
    if (job.journeyId === journeyId && ['Scheduled', 'Active'].includes(job.status)) job.status = 'Paused';
  }
  for (const enrollment of store.enrollments) {
    if (enrollment.journeyId === journeyId && ['Scheduled', 'Active'].includes(enrollment.status)) enrollment.status = 'Paused';
  }
  recordActivity(store, {
    type: 'automation_paused',
    at: now.toISOString(),
    detail: `${journeyId} paused.`,
  });
  return { ok: true, journeyId, status: 'Paused' };
}

function resumeJourney(store, journeyId, now = new Date()) {
  ensureCollections(store);
  store.journeyStates[journeyId] = 'Active';
  store.automationConfig[journeyId] = {
    ...(store.automationConfig[journeyId] || { id: journeyId }),
    enabled: true,
    status: 'Active',
  };
  for (const job of store.queue) {
    if (job.journeyId === journeyId && job.status === 'Paused') {
      job.status = Date.parse(job.scheduledFor || '') > now.getTime() ? 'Scheduled' : 'Active';
    }
  }
  for (const enrollment of store.enrollments) {
    if (enrollment.journeyId === journeyId && enrollment.status === 'Paused') {
      enrollment.status = Date.parse(enrollment.scheduledFor || '') > now.getTime() ? 'Scheduled' : 'Active';
    }
  }
  recordActivity(store, {
    type: 'automation_resumed',
    at: now.toISOString(),
    detail: `${journeyId} resumed.`,
  });
  return { ok: true, journeyId, status: 'Active' };
}

function markJob(store, job, status, extra = {}) {
  job.status = status;
  Object.assign(job, extra);
  const enrollment = store.enrollments.find((row) => row.id === job.enrollmentId || row.eventKey === job.eventKey);
  if (enrollment) enrollment.status = status;
  const delivery = store.deliveries.find((row) => row.eventKey === job.eventKey);
  if (delivery) {
    delivery.status = status;
    Object.assign(delivery, extra);
  }
}

function processDueQueue(store, {
  now = new Date(),
  env = process.env,
  simulate = false,
  failEmails = [],
} = {}) {
  ensureCollections(store);
  const results = [];
  if (emergencyStopActive(store, env)) {
    store.scheduler.lastError = 'emergency_stop';
    return {
      processed: 0,
      results: [{ status: 'Paused', reason: 'emergency_stop', send: false }],
      sendsEnabled: false,
      emergencyStop: true,
    };
  }
  for (const job of store.queue) {
    if (!['Scheduled', 'Active', 'Failed', 'Claimed'].includes(job.status)) continue;
    if (job.status === 'Failed' && job.attempts >= MAX_DELIVERY_ATTEMPTS) continue;
    const dueAt = Date.parse(job.nextAttemptAt || job.scheduledFor || job.createdAt || '');
    if (Number.isFinite(dueAt) && dueAt > now.getTime()) {
      results.push({ id: job.id, status: job.status, reason: 'not_due', send: false, scheduledFor: job.scheduledFor });
      continue;
    }

    const contact = findDuplicate(store.contacts, job.email);
    if (!claimJob(store, job, now)) {
      results.push({ id: job.id, status: 'Claimed', reason: 'already_claimed', send: false });
      continue;
    }

    const journeyState = journeyStateFor(store, job.journeyId);
    const config = store.automationConfig?.[job.journeyId];
    if (journeyState === 'Paused' || config?.status === 'Paused') {
      markJob(store, job, 'Paused');
      results.push({ id: job.id, status: 'Paused', reason: 'journey_paused', send: false });
      continue;
    }
    if (journeyState === 'Disabled' || config?.status === 'Disabled') {
      markJob(store, job, 'Completed', { cancelledReason: 'automation_disabled' });
      results.push({ id: job.id, status: 'Completed', reason: 'automation_disabled', send: false });
      continue;
    }

    const suppressed = suppressionFor(contact, store.suppressions);
    if (suppressed) {
      markJob(store, job, 'Suppressed', { reason: suppressed });
      results.push({ id: job.id, status: 'Suppressed', reason: suppressed, send: false });
      continue;
    }

    const cancelled = contact ? cancellationReason(job.journeyId, contact, now) : null;
    if (cancelled) {
      markJob(store, job, 'Completed', { cancelledReason: cancelled });
      results.push({ id: job.id, status: 'Completed', reason: cancelled, send: false });
      continue;
    }

    if (!job.essential && isStudentSchoolEmail(job.email) && job.classification === 'marketing') {
      markJob(store, job, 'Suppressed', { reason: 'student_school_email' });
      results.push({ id: job.id, status: 'Suppressed', reason: 'student_school_email', send: false });
      continue;
    }

    if (!job.essential && recentNonessentialTouches(store, job.email, now) > MAX_NONESSENTIAL_PER_WEEK) {
      markJob(store, job, 'Suppressed', { reason: 'frequency_cap' });
      results.push({ id: job.id, status: 'Suppressed', reason: 'frequency_cap', send: false });
      continue;
    }

    if (!job.essential && inQuietHours(now)) {
      const scheduledFor = nextQuietHoursEnd(now).toISOString();
      markJob(store, job, 'Scheduled', { scheduledFor });
      results.push({ id: job.id, status: 'Scheduled', reason: 'quiet_hours', send: false, scheduledFor });
      continue;
    }

    const sendLive = liveSendAllowed(job, env);
    if (!simulate && !sendLive) {
      markJob(store, job, job.status === 'Failed' ? 'Failed' : (job.scheduledFor && Date.parse(job.scheduledFor) > now.getTime() ? 'Scheduled' : 'Active'), {
        heldReason: 'sends_disabled',
      });
      results.push({
        id: job.id,
        status: job.status,
        reason: 'sends_disabled',
        send: false,
      });
      continue;
    }

    job.attempts += 1;
    const shouldFail = failEmails.map(normalizeEmail).includes(normalizeEmail(job.email));
    if (shouldFail) {
      const exhausted = job.attempts >= MAX_DELIVERY_ATTEMPTS;
      const delay = RETRY_DELAYS_MS[Math.min(job.attempts - 1, RETRY_DELAYS_MS.length - 1)];
      markJob(store, job, 'Failed', {
        nextAttemptAt: exhausted ? null : new Date(now.getTime() + delay).toISOString(),
        lastError: 'simulated_delivery_failed',
      });
      recordActivity(store, {
        type: 'delivery_failed',
        contactId: job.contactId,
        at: now.toISOString(),
        detail: `${job.journeyId} failed for ${job.email}. Attempt ${job.attempts}.`,
      });
      results.push({ id: job.id, status: 'Failed', reason: 'simulated_delivery_failed', send: false, attempts: job.attempts });
      continue;
    }

    markJob(store, job, 'Delivered', {
      sentAt: now.toISOString(),
      simulated: simulate === true,
      send: false,
      providerIdempotencyKey: job.providerIdempotencyKey || job.eventKey,
    });
    recordActivity(store, {
      type: 'delivery_simulated',
      contactId: job.contactId,
      at: now.toISOString(),
      detail: `${job.journeyId} recorded as Delivered in isolated simulation. No provider send occurred.`,
    });
    results.push({ id: job.id, status: 'Delivered', send: false, simulated: true });
  }
  store.scheduler.lastSuccessfulRun = now.toISOString();
  store.scheduler.nextScheduledRun = nextSchedulerRun(now);
  store.scheduler.lastError = null;
  return {
    processed: results.length,
    results,
    sendsEnabled: false,
    marketingSendsActivated: marketingSendsActivated(env),
  };
}

function runScheduledCycle(store, options = {}) {
  const now = options.now || new Date();
  ensureCollections(store);
  if (emergencyStopActive(store, options.env || process.env)) {
    return {
      eligibility: { queued: [], suppressed: [] },
      queue: processDueQueue(store, options),
      sendsEnabled: false,
      emergencyStop: true,
    };
  }
  const eligibility = runAutonomousEligibility(store, now);
  const queue = processDueQueue(store, options);
  return { eligibility, queue, sendsEnabled: false, emergencyStop: false };
}

module.exports = {
  cancelEnrollment,
  configureAutomation,
  disableJourney,
  emergencyStopActive,
  enableJourney,
  enqueueEnrollment,
  liveSendAllowed,
  marketingSendsActivated,
  pauseJourney,
  processDueQueue,
  resumeJourney,
  runAutonomousEligibility,
  runScheduledCycle,
  setEmergencyStop,
  suppressContact,
  transactionalSendsActivated,
};
