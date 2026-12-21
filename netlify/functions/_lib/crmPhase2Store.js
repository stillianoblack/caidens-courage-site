'use strict';

const {
  findDuplicate,
  seedSyntheticStore,
  validateContactInput,
} = require('../../../src/lib/crmPhase2Engine');
const {
  defaultAutomationConfig,
  seedAcademyRecords,
} = require('../../../src/lib/crmPhase4Engine');
const { resetEmailMediaStore } = require('./crmEmailMediaStore');
const { seedSeasonOfCourage } = require('../../../src/lib/crmNewsletterEngine');
const { ensureGrowthCollections, isStudentSchoolEmail } = require('../../../src/lib/crmGrowthEngine');

function withPhase4Collections(store, now) {
  store.campaigns = store.campaigns || [];
  store.academy = store.academy || seedAcademyRecords(now);
  store.automationConfig = store.automationConfig || defaultAutomationConfig();
  store.engagementEmergencyStop = store.engagementEmergencyStop === true;
  store.scheduler = store.scheduler || {
    lastSuccessfulRun: null,
    nextScheduledRun: null,
    lastError: null,
  };
  store.suppressionLog = store.suppressionLog || [];
  store.emailMedia = store.emailMedia || { assets: [], seededAt: null };
  store.communityOpportunities = store.communityOpportunities || [];
  store.newsletterSubmissions = store.newsletterSubmissions || [];
  store.leadCaptures = store.leadCaptures || [];
  seedSeasonOfCourage(store, now);
  ensureGrowthCollections(store, now);
  return store;
}

const isolatedSeedNow = new Date();
let isolatedStore = withPhase4Collections(seedSyntheticStore(isolatedSeedNow), isolatedSeedNow);

function resetIsolatedStore(now) {
  const seedNow = now || new Date();
  resetEmailMediaStore();
  isolatedStore = withPhase4Collections(seedSyntheticStore(seedNow), seedNow);
  return isolatedStore;
}

function getIsolatedStore() {
  return isolatedStore;
}

function isolatedPreviewEnabled(env = process.env) {
  return env.CRM_ISOLATED_PREVIEW === 'true' || env.LOCAL_SUPABASE_ISOLATED === 'true';
}

function missingTable(error) {
  const message = String(error?.message || '');
  return error?.code === '42P01' || /does not exist|schema cache|could not find the table/i.test(message);
}

async function tableAvailable(client, table) {
  if (!client) return false;
  const result = await client.from(table).select('id').limit(1);
  if (result?.error) return missingTable(result.error) ? false : false;
  return true;
}

async function readLiveStore(client) {
  const availability = {
    contacts: await tableAvailable(client, 'contacts'),
    organizations: await tableAvailable(client, 'organizations'),
    adultEmailPreferences: await tableAvailable(client, 'adult_email_preferences'),
    emailDeliveryLogs: await tableAvailable(client, 'email_delivery_logs'),
    bookstoreOrders: await tableAvailable(client, 'bookstore_orders'),
    academyBundleClaims: await tableAvailable(client, 'academy_bundle_claims'),
    campaigns: await tableAvailable(client, 'crm_campaigns'),
    queue: await tableAvailable(client, 'email_queue'),
    enrollments: await tableAvailable(client, 'automation_enrollments'),
    suppressions: await tableAvailable(client, 'email_suppressions'),
    controls: await tableAvailable(client, 'crm_engagement_controls'),
    leadCaptures: await tableAvailable(client, 'crm_lead_captures'),
  };

  if (!availability.contacts) {
    return {
      mode: 'live',
      available: false,
      availability,
      contacts: [],
      organizations: [],
      deliveries: [],
      enrollments: [],
      queue: [],
      suppressions: [],
      activity: [],
      journeyStates: {},
      templateOverrides: {},
      limitations: ['crm_tables_missing'],
    };
  }

  const contactsResult = await client.from('contacts').select('*').limit(500);
  const organizationsResult = availability.organizations
    ? await client.from('organizations').select('*').limit(200)
    : { data: [], error: null };
  const deliveriesResult = availability.emailDeliveryLogs
    ? await client.from('email_delivery_logs').select('*').limit(500)
    : { data: [] };
  const ordersResult = availability.bookstoreOrders
    ? await client.from('bookstore_orders').select('*').limit(500)
    : { data: [] };
  const campaignsResult = availability.campaigns
    ? await client.from('crm_campaigns').select('*').limit(200)
    : { data: [] };
  const queueResult = availability.queue
    ? await client.from('email_queue').select('*').limit(500)
    : { data: [] };
  const enrollmentsResult = availability.enrollments
    ? await client.from('automation_enrollments').select('*').limit(500)
    : { data: [] };
  const suppressionsResult = availability.suppressions
    ? await client.from('email_suppressions').select('*').limit(500)
    : { data: [] };
  const leadCapturesResult = availability.leadCaptures
    ? await client.from('crm_lead_captures').select('*').limit(500)
    : { data: [] };
  const orders = ordersResult.data || [];
  const revenueAvailable = orders.some((order) => order.amount != null || order.amount_cents != null);
  return {
    mode: 'live',
    available: true,
    availability,
    contacts: (contactsResult.data || []).map((contact) => ({
      ...contact,
      firstName: contact.firstName || contact.first_name,
      marketingConsent: contact.marketingConsent ?? contact.marketing_consent,
      verifiedPurchase: contact.verifiedPurchase ?? contact.verified_purchase,
      academyActivatedAt: contact.academyActivatedAt || contact.academy_activated_at,
      lastActivityAt: contact.lastActivityAt || contact.last_activity_at,
      unsubscribedAt: contact.unsubscribedAt || contact.unsubscribed_at,
      createdAt: contact.createdAt || contact.created_at,
      purchaseHistory: contact.purchaseHistory || [],
    })),
    organizations: organizationsResult.data || [],
    deliveries: deliveriesResult.data || [],
    orders,
    revenueAvailable,
    enrollments: (enrollmentsResult.data || []).map((row) => ({
      ...row,
      contactId: row.contactId || row.contact_id,
      journeyId: row.journeyId || row.journey_id,
      eventKey: row.eventKey || row.event_key,
      scheduledFor: row.scheduledFor || row.scheduled_for,
      createdAt: row.createdAt || row.created_at,
    })),
    queue: (queueResult.data || []).map((row) => ({
      ...row,
      contactId: row.contactId || row.contact_id,
      journeyId: row.journeyId || row.journey_id,
      eventKey: row.eventKey || row.event_key,
      scheduledFor: row.scheduledFor || row.scheduled_for,
      nextAttemptAt: row.nextAttemptAt || row.next_attempt_at,
      lastError: row.lastError || row.last_error,
      createdAt: row.createdAt || row.created_at,
    })),
    suppressions: suppressionsResult.data || [],
    activity: [],
    campaigns: campaignsResult.data || [],
    leadCaptures: leadCapturesResult.data || [],
    journeyStates: {},
    templateOverrides: {},
    limitations: Object.entries(availability).filter(([, ready]) => !ready).map(([name]) => `${name}_unavailable`),
  };
}

function recordLeadCapture(store, input, now = new Date()) {
  const email = String(input.email || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'invalid_email' };
  if (input.adultConfirmed !== true) return { ok: false, error: 'adult_confirmation_required' };
  if (isStudentSchoolEmail(email)) return { ok: false, error: 'student_email_rejected' };
  store.leadCaptures = store.leadCaptures || [];
  const existingCapture = store.leadCaptures.find((row) => String(row.email).toLowerCase() === email && row.journey === String(input.journey || 'newsletter_signup'));
  if (existingCapture) {
    return { ok: true, capture: existingCapture, duplicate: true, sendsEnabled: false };
  }
  const capture = {
    id: `lead-${store.leadCaptures.length + 1}`,
    email,
    firstName: String(input.firstName || '').trim().slice(0, 80) || 'Friend',
    journey: String(input.journey || 'newsletter_signup').slice(0, 80),
    organizationName: String(input.organizationName || '').trim().slice(0, 120) || null,
    campaign: String(input.campaign || input.utmCampaign || '').trim().slice(0, 80) || null,
    source: String(input.source || 'public_lead_capture').slice(0, 80),
    marketingConsent: input.marketingConsent === true,
    adultConfirmed: true,
    createdAt: now.toISOString(),
    subscribed: false,
  };
  store.leadCaptures.unshift(capture);
  if (capture.marketingConsent) {
    const existing = (store.contacts || []).find((contact) => String(contact.email).toLowerCase() === email);
    if (!existing) {
      store.contacts = store.contacts || [];
      store.contacts.push({
        id: `contact-${store.contacts.length + 1}`,
        email,
        firstName: capture.firstName,
        classification: input.classification === 'educator' ? 'educator' : 'potential_customer',
        source: capture.source,
        marketingConsent: true,
        consentDocumentedAt: now.toISOString(),
        consentSource: 'voluntary_lead_capture',
        createdAt: now.toISOString(),
        verifiedPurchase: false,
      });
      capture.subscribed = true;
    }
  }
  return { ok: true, capture, sendsEnabled: false };
}

async function persistLiveSchedulerState(client, store) {
  if (!client || !store) return { ok: false, reason: 'live_store_unavailable' };
  const queueRows = (store.queue || []).filter((job) => job.eventKey).map((job) => ({
    email: job.email,
    journey_id: job.journeyId,
    event_key: job.eventKey,
    classification: job.classification || 'marketing',
    essential: job.essential === true,
    status: job.status,
    attempts: job.attempts || 0,
    scheduled_for: job.scheduledFor || null,
    next_attempt_at: job.nextAttemptAt || null,
    last_error: job.lastError || null,
  }));
  if (queueRows.length) {
    const queued = await client.from('email_queue').upsert(queueRows, { onConflict: 'event_key' });
    if (queued?.error) return { ok: false, reason: 'queue_persist_failed' };
  }
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const enrollmentRows = (store.enrollments || []).filter((row) => row.eventKey && uuid.test(String(row.contactId || ''))).map((row) => ({
    contact_id: row.contactId,
    journey_id: row.journeyId,
    event_key: row.eventKey,
    status: row.status,
    scheduled_for: row.scheduledFor || null,
  }));
  if (enrollmentRows.length) {
    const enrolled = await client.from('automation_enrollments').upsert(enrollmentRows, { onConflict: 'event_key' });
    if (enrolled?.error) return { ok: false, reason: 'enrollment_persist_failed' };
  }
  return { ok: true };
}

function createContactInIsolatedStore(input) {
  const validated = validateContactInput(input);
  if (!validated.ok) return validated;
  const duplicate = findDuplicate(isolatedStore.contacts, validated.contact.email);
  if (duplicate) {
    return { ok: false, error: 'duplicate_contact', duplicateId: duplicate.id };
  }
  const contact = {
    id: `contact-${isolatedStore.contacts.length + 1}`,
    ...validated.contact,
    createdAt: new Date().toISOString(),
    verifiedPurchase: false,
    academyActivatedAt: null,
    lastActivityAt: null,
  };
  isolatedStore.contacts.push(contact);
  isolatedStore.activity.unshift({
    id: `activity-${isolatedStore.activity.length + 1}`,
    type: 'contact_created',
    contactId: contact.id,
    at: contact.createdAt,
    detail: 'Adult contact added in isolated preview.',
  });
  return { ok: true, contact };
}

module.exports = {
  createContactInIsolatedStore,
  getIsolatedStore,
  isolatedPreviewEnabled,
  persistLiveSchedulerState,
  readLiveStore,
  recordLeadCapture,
  resetIsolatedStore,
};
