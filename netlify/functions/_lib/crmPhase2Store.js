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
  return store;
}

const isolatedSeedNow = new Date();
let isolatedStore = withPhase4Collections(seedSyntheticStore(isolatedSeedNow), isolatedSeedNow);

function resetIsolatedStore(now) {
  const seedNow = now || new Date();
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
  return {
    mode: 'live',
    available: true,
    availability,
    contacts: contactsResult.data || [],
    organizations: organizationsResult.data || [],
    deliveries: [],
    enrollments: [],
    queue: [],
    suppressions: [],
    activity: [],
    journeyStates: {},
    templateOverrides: {},
    limitations: Object.entries(availability).filter(([, ready]) => !ready).map(([name]) => `${name}_unavailable`),
  };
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
  readLiveStore,
  resetIsolatedStore,
};
