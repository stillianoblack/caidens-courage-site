'use strict';

const { requireAdmin } = require('./_lib/adminAuth');
const {
  JOURNEYS,
  STATUSES,
  TEMPLATES,
  applyTemplateOverrides,
  buildAnalytics,
  contactStatus,
  findDuplicate,
  planJourney,
  renderTemplate,
} = require('../../src/lib/crmPhase2Engine');
const {
  configureAutomation,
  disableJourney,
  enableJourney,
  enqueueEnrollment,
  pauseJourney,
  processDueQueue,
  resumeJourney,
  runScheduledCycle,
  setEmergencyStop,
  suppressContact,
} = require('../../src/lib/crmPhase3Scheduler');
const {
  ACADEMY_AUTOMATIONS,
  ACADEMY_TEMPLATES,
  APPROVED_IMAGES,
  APPROVED_PRODUCT_LINKS,
  cancelCampaign,
  courageChronicleTemplate,
  createCampaign,
  renderCampaign,
  scheduleCampaign,
  schedulerHealth,
} = require('../../src/lib/crmPhase4Engine');
const {
  createContactInIsolatedStore,
  getIsolatedStore,
  isolatedPreviewEnabled,
  readLiveStore,
} = require('./_lib/crmPhase2Store');

const AUTH_CLIENT = Object.freeze({
  from() {
    throw new Error('database_not_permitted');
  },
});

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store, max-age=0' },
    body: JSON.stringify(body),
  };
}

function queryValue(event, key) {
  return event?.queryStringParameters?.[key]
    || new URLSearchParams(event?.rawQuery || '').get(key)
    || null;
}

function parseBody(event) {
  try {
    return event?.body ? JSON.parse(event.body) : {};
  } catch {
    return null;
  }
}

function requestOrigin(event) {
  const host = event?.headers?.host || event?.headers?.Host;
  if (!host) return null;
  const proto = event?.headers?.['x-forwarded-proto'] || 'http';
  return `${proto}://${host}`;
}

async function loadStore(deps, env) {
  if (isolatedPreviewEnabled(env) || deps.forceIsolated === true) {
    return { store: deps.store || getIsolatedStore(), live: false, sendsEnabled: false };
  }
  const client = deps.client;
  if (!client) {
    return {
      store: {
        contacts: [],
        organizations: [],
        deliveries: [],
        enrollments: [],
        queue: [],
        suppressions: [],
        activity: [],
        journeyStates: {},
        templateOverrides: {},
      },
      live: true,
      available: false,
      limitations: ['live_store_unavailable'],
      sendsEnabled: false,
    };
  }
  const liveStore = await readLiveStore(client);
  return { store: liveStore, live: true, available: liveStore.available, limitations: liveStore.limitations, sendsEnabled: false };
}

function publicTemplates(store) {
  return Object.values(TEMPLATES).map((template) => applyTemplateOverrides(template, store.templateOverrides || {}));
}

function publicJourneys(store) {
  const marketing = Object.values(JOURNEYS).map((journey) => ({
    ...journey,
    status: store.automationConfig?.[journey.id]?.status || store.journeyStates?.[journey.id] || 'Active',
    config: store.automationConfig?.[journey.id] || null,
  }));
  const academy = Object.values(ACADEMY_AUTOMATIONS).map((journey) => ({
    ...journey,
    status: store.automationConfig?.[journey.id]?.status || 'Disabled',
    config: store.automationConfig?.[journey.id] || null,
  }));
  return [...marketing, ...academy];
}

async function handleAdminCrm(event, deps = {}) {
  const env = deps.env || process.env;
  const requireAdminFn = deps.requireAdmin || requireAdmin;
  const admin = await requireAdminFn(event, isolatedPreviewEnabled(env) ? AUTH_CLIENT : (deps.client || undefined));
  if (admin?.response) return admin.response;

  const loaded = await loadStore({ ...deps, client: admin?.context?.supabase || deps.client }, env);
  const store = loaded.store;
  const view = queryValue(event, 'view') || 'overview';
  const origin = deps.origin || requestOrigin(event);
  const now = deps.now || new Date();

  if (event.httpMethod === 'GET') {
    if (view === 'overview') {
      return jsonResponse(200, {
        mode: loaded.live ? 'live' : 'synthetic_preview',
        label: loaded.live ? 'LIVE DATA' : 'DEMO',
        sendsEnabled: false,
        kitEnabled: env.KIT_ENABLED === 'true',
        analytics: buildAnalytics(store, { live: loaded.live }),
        limitations: loaded.limitations || (loaded.live ? [] : ['synthetic_adult_accounts_only']),
        journeys: publicJourneys(store),
        statuses: STATUSES,
        queue: store.queue || [],
        scheduler: schedulerHealth(store, now),
        emergencyStop: store.engagementEmergencyStop === true,
      });
    }
    if (view === 'contacts') {
      const contacts = (store.contacts || []).map((contact) => ({
        ...contact,
        status: contactStatus(contact, store.enrollments || []),
      }));
      return jsonResponse(200, { contacts, mode: loaded.live ? 'live' : 'synthetic_preview' });
    }
    if (view === 'organizations') {
      return jsonResponse(200, { organizations: store.organizations || [] });
    }
    if (view === 'automations') {
      return jsonResponse(200, {
        journeys: publicJourneys(store),
        enrollments: store.enrollments || [],
        queue: store.queue || [],
        scheduler: schedulerHealth(store, now),
        emergencyStop: store.engagementEmergencyStop === true,
        sendsEnabled: false,
      });
    }
    if (view === 'campaigns') {
      return jsonResponse(200, {
        campaigns: store.campaigns || [],
        images: APPROVED_IMAGES,
        productLinks: APPROVED_PRODUCT_LINKS,
        newsletter: courageChronicleTemplate(),
        sendsEnabled: false,
      });
    }
    if (view === 'templates') {
      return jsonResponse(200, {
        templates: [
          ...publicTemplates(store).map((template) => renderTemplate(template.id, { firstName: 'Jordan', email: 'adult.preview@example.test' }, {
            templateOverrides: store.templateOverrides,
            origin,
          })),
          courageChronicleTemplate(),
          ...Object.values(ACADEMY_TEMPLATES),
        ],
      });
    }
    if (view === 'activity') {
      return jsonResponse(200, {
        activity: store.activity || [],
        deliveries: store.deliveries || [],
        queue: store.queue || [],
      });
    }
    if (view === 'contact') {
      const email = queryValue(event, 'email');
      const contact = findDuplicate(store.contacts, email);
      if (!contact) return jsonResponse(404, { error: 'contact_not_found' });
      return jsonResponse(200, {
        contact: { ...contact, status: contactStatus(contact, store.enrollments || []) },
        duplicate: false,
        history: (store.activity || []).filter((row) => row.contactId === contact.id),
        purchaseHistory: contact.purchaseHistory || [],
        academyActivation: contact.academyActivatedAt || null,
        suppression: contact.unsubscribedAt ? 'unsubscribed' : (contact.marketingConsent ? null : 'consent_missing'),
      });
    }
    return jsonResponse(400, { error: 'unknown_view' });
  }

  if (event.httpMethod !== 'POST') return jsonResponse(405, { error: 'method_not_allowed' });
  const body = parseBody(event);
  if (!body) return jsonResponse(400, { error: 'invalid_json' });

  if (body.action === 'preview') {
    const contact = findDuplicate(store.contacts, body.email) || body.contact;
    const plan = planJourney({
      journeyId: body.journeyId,
      contact,
      deliveries: store.deliveries || [],
      suppressions: store.suppressions || [],
      now,
      journeyState: store.journeyStates?.[body.journeyId] || 'Active',
      templateOverrides: store.templateOverrides || {},
    });
    return jsonResponse(200, {
      preview: plan.preview || renderTemplate(body.journeyId, contact || {}, {
        templateOverrides: store.templateOverrides,
        origin,
      }),
      plan,
      sendsEnabled: false,
    });
  }

  if (!isolatedPreviewEnabled(env) && deps.forceIsolated !== true) {
    return jsonResponse(403, { error: 'crm_writes_disabled', sendsEnabled: false });
  }

  if (body.action === 'create_contact') {
    const created = (deps.createContact || createContactInIsolatedStore)(body);
    if (!created.ok) return jsonResponse(created.error === 'duplicate_contact' ? 409 : 400, created);
    return jsonResponse(200, { ...created, sendsEnabled: false });
  }

  if (body.action === 'record_consent') {
    const contact = findDuplicate(store.contacts, body.email);
    if (!contact) return jsonResponse(404, { error: 'contact_not_found' });
    contact.marketingConsent = true;
    contact.consentDocumentedAt = now.toISOString();
    contact.consentSource = 'admin_documented';
    store.activity = store.activity || [];
    store.activity.unshift({
      id: `activity-${store.activity.length + 1}`,
      type: 'consent_recorded',
      contactId: contact.id,
      at: contact.consentDocumentedAt,
      detail: 'Documented marketing consent recorded for this adult contact.',
    });
    return jsonResponse(200, { contact, sendsEnabled: false });
  }

  if (body.action === 'unsubscribe_contact') {
    const result = suppressContact(store, body.email, 'unsubscribed', now);
    return jsonResponse(200, { ...result, sendsEnabled: false });
  }

  if (body.action === 'update_template') {
    if (!TEMPLATES[body.templateId]) return jsonResponse(400, { error: 'unknown_template' });
    store.templateOverrides = store.templateOverrides || {};
    store.templateOverrides[body.templateId] = {
      subject: body.subject,
      preheader: body.preheader,
    };
    return jsonResponse(200, {
      template: renderTemplate(body.templateId, { firstName: 'Jordan', email: 'adult.preview@example.test' }, {
        templateOverrides: store.templateOverrides,
        origin,
      }),
      sendsEnabled: false,
    });
  }

  if (['pause_journey', 'resume_journey', 'enable_journey', 'disable_journey'].includes(body.action)) {
    if (!JOURNEYS[body.journeyId] && !ACADEMY_AUTOMATIONS[body.journeyId] && body.journeyId !== 'courage_chronicle') {
      return jsonResponse(400, { error: 'unknown_journey' });
    }
    const handlers = {
      pause_journey: pauseJourney,
      resume_journey: resumeJourney,
      enable_journey: enableJourney,
      disable_journey: disableJourney,
    };
    return jsonResponse(200, { ...handlers[body.action](store, body.journeyId, now), sendsEnabled: false });
  }

  if (body.action === 'configure_automation') {
    if (!JOURNEYS[body.journeyId] && !ACADEMY_AUTOMATIONS[body.journeyId] && body.journeyId !== 'courage_chronicle') {
      return jsonResponse(400, { error: 'unknown_journey' });
    }
    return jsonResponse(200, {
      ...configureAutomation(store, body.journeyId, {
        delayHours: body.delayHours,
        frequency: body.frequency,
        audience: body.audience,
        templateId: body.templateId,
      }, now),
      sendsEnabled: false,
    });
  }

  if (body.action === 'emergency_stop' || body.action === 'clear_emergency_stop') {
    return jsonResponse(200, {
      ...setEmergencyStop(store, body.action === 'emergency_stop', now),
      sendsEnabled: false,
    });
  }

  if (body.action === 'create_campaign') {
    return jsonResponse(200, { ...createCampaign(store, body, now), sendsEnabled: false });
  }

  if (body.action === 'review_campaign') {
    const campaign = (store.campaigns || []).find((row) => row.id === body.campaignId);
    if (!campaign) return jsonResponse(404, { error: 'campaign_not_found' });
    campaign.reviewed = true;
    campaign.subject = body.subject || campaign.subject;
    campaign.preheader = body.preheader || campaign.preheader;
    campaign.imageId = body.imageId || campaign.imageId;
    campaign.productLinkId = body.productLinkId || campaign.productLinkId;
    campaign.discountCode = body.discountCode || campaign.discountCode;
    campaign.body = body.body || campaign.body;
    return jsonResponse(200, { campaign, preview: renderCampaign(campaign, { firstName: 'Jordan' }), sendsEnabled: false });
  }

  if (body.action === 'schedule_campaign') {
    const scheduled = scheduleCampaign(store, body.campaignId, body.scheduledFor, now);
    return jsonResponse(scheduled.ok ? 200 : 409, { ...scheduled, sendsEnabled: false });
  }

  if (body.action === 'cancel_campaign') {
    const cancelled = cancelCampaign(store, body.campaignId);
    return jsonResponse(cancelled.ok ? 200 : 404, { ...cancelled, sendsEnabled: false });
  }

  if (body.action === 'preview_campaign') {
    const campaign = (store.campaigns || []).find((row) => row.id === body.campaignId) || body;
    return jsonResponse(200, { preview: renderCampaign(campaign, { firstName: 'Jordan' }), sendsEnabled: false });
  }

  if (body.action === 'test_campaign') {
    const authorizedInbox = String(env.CRM_AUTHORIZED_TEST_INBOX || '').trim().toLowerCase();
    const requested = String(body.testInbox || '').trim().toLowerCase();
    if (!authorizedInbox || requested !== authorizedInbox) {
      return jsonResponse(403, { error: 'authorized_test_inbox_required', sendsEnabled: false });
    }
    return jsonResponse(200, {
      simulated: true,
      sendsEnabled: false,
      reason: 'live_test_send_requires_separate_approval',
      inbox: authorizedInbox,
    });
  }

  if (body.action === 'run_scheduler') {
    const cycle = runScheduledCycle(store, {
      now,
      env,
      simulate: isolatedPreviewEnabled(env) || deps.forceIsolated === true,
    });
    return jsonResponse(200, { ...cycle, scheduler: schedulerHealth(store, now), sendsEnabled: false });
  }

  if (body.action === 'enroll') {
    const contact = findDuplicate(store.contacts, body.email);
    const enrolled = enqueueEnrollment(store, {
      contact,
      journeyId: body.journeyId,
      now,
    });
    if (!enrolled.ok) {
      return jsonResponse(409, { error: enrolled.plan.reason, plan: enrolled.plan, sendsEnabled: false });
    }
    return jsonResponse(200, { ...enrolled, sendsEnabled: false });
  }

  if (body.action === 'process_queue') {
    const processed = processDueQueue(store, {
      now,
      env,
      simulate: isolatedPreviewEnabled(env) || deps.forceIsolated === true,
      failEmails: body.failEmails || [],
    });
    return jsonResponse(200, { ...processed, sendsEnabled: false });
  }

  return jsonResponse(400, { error: 'unknown_action' });
}

exports.handler = function adminCrm(event) {
  return handleAdminCrm(event);
};

exports.handleAdminCrm = handleAdminCrm;
