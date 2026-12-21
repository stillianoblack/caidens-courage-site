'use strict';

const { requireAdmin } = require('./_lib/adminAuth');
const {
  JOURNEYS,
  STATUSES,
  TEMPLATES,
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
  APPROVED_PRODUCT_LINKS,
  cancelCampaign,
  courageChronicleTemplate,
  createCampaign,
  renderAcademyTemplate,
  renderCampaign,
  scheduleCampaign,
  schedulerHealth,
} = require('../../src/lib/crmPhase4Engine');
const {
  assembleAssistedEdition,
  createNewsletterEdition,
  defaultNewsletterConfig,
  duplicateNewsletterEdition,
  emptyManualEdition,
  generateAutomaticNewsletter,
  setNewsletterPublishingMode,
  updateNewsletterEdition,
} = require('../../src/lib/crmNewsletterEngine');
const {
  liveDiscoveryEnabled,
  moderateNewsletterSubmission,
  recordCommunityOpportunity,
  recordNewsletterSubmission,
  reviewCommunityOpportunity,
} = require('../../src/lib/crmCommunityDiscovery');
const {
  addProspect,
  advancePipeline,
  approveOutreach,
  cancelOutreach,
  generateWeeklyReport,
  prepareOutreach,
  publicGrowthSnapshot,
  recordResponse,
  runGrowthDiscovery,
  scheduleFollowUp,
  unsubscribeProspect,
} = require('../../src/lib/crmGrowthEngine');
const {
  approvedCampaignImages,
  listPublicAssets,
  publicAsset,
} = require('../../src/lib/crmEmailMedia');
const {
  archiveEmailMedia,
  ensureEmailMediaLibrary,
  replaceEmailMedia,
  updateEmailMedia,
  uploadEmailMedia,
} = require('./_lib/crmEmailMediaStore');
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

function renderAdminTemplate(templateId, store, origin) {
  const contact = { firstName: 'Jordan', email: 'adult.preview@example.test' };
  if (TEMPLATES[templateId]) {
    return renderTemplate(templateId, contact, {
      templateOverrides: store.templateOverrides,
      mediaLibrary: store.emailMedia,
      origin,
    });
  }
  if (ACADEMY_TEMPLATES[templateId]) {
    return renderAcademyTemplate(templateId, contact, {
      templateOverrides: store.templateOverrides,
      mediaLibrary: store.emailMedia,
      origin,
    });
  }
  if (templateId === 'courage_chronicle') {
    return courageChronicleTemplate({}, {
      mediaLibrary: store.emailMedia,
      origin,
      templateOverrides: store.templateOverrides,
    });
  }
  return null;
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
  if (!loaded.live || isolatedPreviewEnabled(env) || deps.forceIsolated === true) {
    await ensureEmailMediaLibrary(store, { env, now });
  }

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
    if (view === 'growth') {
      if (loaded.live && !isolatedPreviewEnabled(env) && deps.forceIsolated !== true) {
        return jsonResponse(200, {
          config: { nationwide: true, liveDiscovery: false, liveOutreach: false, internationalEnabled: false },
          prospects: [],
          outreach: [],
          analytics: {},
          report: null,
          limitations: ['growth_tables_unavailable'],
          sendsEnabled: false,
          liveOutreach: false,
        });
      }
      return jsonResponse(200, publicGrowthSnapshot(store, now));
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
        images: approvedCampaignImages(store.emailMedia, origin),
        media: listPublicAssets(store.emailMedia, origin, { includeArchived: true }),
        productLinks: APPROVED_PRODUCT_LINKS,
        newsletter: courageChronicleTemplate({}, { mediaLibrary: store.emailMedia, origin }),
        newsletterConfig: store.newsletterConfig || defaultNewsletterConfig(),
        communityOpportunities: store.communityOpportunities || [],
        newsletterSubmissions: store.newsletterSubmissions || [],
        communityDiscoveryLive: liveDiscoveryEnabled(env),
        campaignReporting: (store.campaigns || []).map((campaign) => ({
          id: campaign.id,
          name: campaign.name,
          status: campaign.status,
          reviewed: campaign.reviewed === true,
          plannedSendAt: campaign.plannedSendAt || campaign.scheduledFor || null,
          delivered: (store.deliveries || []).filter((row) => String(row.eventKey || '').includes(campaign.id) && ['Delivered', 'delivered', 'sent'].includes(row.status)).length,
          queued: (store.queue || []).filter((job) => job.journeyId === campaign.id).length,
        })),
        leadCaptures: store.leadCaptures || [],
        sendsEnabled: false,
      });
    }
    if (view === 'templates') {
      return jsonResponse(200, {
        templates: [
          ...Object.keys(TEMPLATES).map((templateId) => renderAdminTemplate(templateId, store, origin)),
          renderAdminTemplate('courage_chronicle', store, origin),
          ...Object.keys(ACADEMY_TEMPLATES).map((templateId) => renderAdminTemplate(templateId, store, origin)),
        ],
        media: listPublicAssets(store.emailMedia, origin, { includeArchived: true }),
      });
    }
    if (view === 'media') {
      return jsonResponse(200, {
        assets: listPublicAssets(store.emailMedia, origin, { includeArchived: true }),
        seededFrom: 'BookPreview_CaidenVale',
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
      mediaLibrary: store.emailMedia,
      origin,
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

  if (body.action === 'update_community_preferences') {
    const contact = findDuplicate(store.contacts, body.email);
    if (!contact) return jsonResponse(404, { error: 'contact_not_found' });
    if (contact.isChild) return jsonResponse(400, { error: 'child_contact_rejected', sendsEnabled: false });
    const zipCode = String(body.zipCode || '').replace(/\D/g, '').slice(0, 5);
    contact.zipCode = zipCode;
    contact.communityRecommendationsOptIn = body.communityRecommendationsOptIn === true && zipCode.length === 5;
    contact.communityPreferencesUpdatedAt = now.toISOString();
    return jsonResponse(200, { contact, sendsEnabled: false });
  }

  if (body.action === 'record_community_opportunity') {
    const recorded = recordCommunityOpportunity(store, body, now);
    return jsonResponse(recorded.ok ? 200 : 400, { ...recorded, sendsEnabled: false });
  }

  if (body.action === 'review_community_opportunity') {
    const reviewed = reviewCommunityOpportunity(store, body.opportunityId, body.decision, now);
    return jsonResponse(reviewed.ok ? 200 : 400, { ...reviewed, sendsEnabled: false });
  }

  if (body.action === 'record_newsletter_submission') {
    const recorded = recordNewsletterSubmission(store, body, now);
    return jsonResponse(recorded.ok ? 200 : 400, { ...recorded, sendsEnabled: false });
  }

  if (body.action === 'moderate_newsletter_submission') {
    const moderated = moderateNewsletterSubmission(store, body.submissionId, body.decision, now);
    return jsonResponse(moderated.ok ? 200 : 400, { ...moderated, sendsEnabled: false });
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
    if (!TEMPLATES[body.templateId] && !ACADEMY_TEMPLATES[body.templateId] && body.templateId !== 'courage_chronicle') {
      return jsonResponse(400, { error: 'unknown_template' });
    }
    store.templateOverrides = store.templateOverrides || {};
    store.templateOverrides[body.templateId] = {
      subject: body.subject,
      preheader: body.preheader,
      imageBlocks: Array.isArray(body.imageBlocks) ? body.imageBlocks : store.templateOverrides[body.templateId]?.imageBlocks,
    };
    return jsonResponse(200, {
      template: renderAdminTemplate(body.templateId, store, origin),
      sendsEnabled: false,
    });
  }

  if (body.action === 'upload_media') {
    const uploaded = await uploadEmailMedia(store.emailMedia, body, { env, now });
    if (!uploaded.ok) return jsonResponse(400, { ...uploaded, sendsEnabled: false });
    return jsonResponse(200, { asset: publicAsset(uploaded.asset, origin), sendsEnabled: false });
  }

  if (body.action === 'update_media') {
    const updated = updateEmailMedia(store.emailMedia, body.assetId, body, now);
    if (!updated.ok) return jsonResponse(404, { ...updated, sendsEnabled: false });
    return jsonResponse(200, { asset: publicAsset(updated.asset, origin), sendsEnabled: false });
  }

  if (body.action === 'archive_media' || body.action === 'restore_media') {
    const archived = archiveEmailMedia(store.emailMedia, body.assetId, body.action === 'archive_media', now);
    if (!archived.ok) return jsonResponse(404, { ...archived, sendsEnabled: false });
    return jsonResponse(200, { asset: publicAsset(archived.asset, origin), sendsEnabled: false });
  }

  if (body.action === 'replace_media') {
    const replaced = await replaceEmailMedia(store.emailMedia, body.assetId, body, { env, now });
    if (!replaced.ok) return jsonResponse(replaced.error === 'asset_not_found' ? 404 : 400, { ...replaced, sendsEnabled: false });
    return jsonResponse(200, {
      asset: publicAsset(replaced.asset, origin),
      previousVersion: replaced.previousVersion,
      previousUrl: `/.netlify/functions/email-media-asset?assetId=${encodeURIComponent(body.assetId)}&version=${replaced.previousVersion}`,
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
    if (body.kind === 'newsletter' || body.creationMode) {
      return jsonResponse(200, { ...createNewsletterEdition(store, body, now), sendsEnabled: false });
    }
    return jsonResponse(200, { ...createCampaign(store, body, now), sendsEnabled: false });
  }

  if (body.action === 'prepare_newsletter') {
    const mode = body.creationMode || 'manual';
    const draft = mode === 'assisted'
      ? { ok: true, campaign: assembleAssistedEdition(now, store.emailMedia, origin) }
      : mode === 'automatic'
        ? generateAutomaticNewsletter(store, now)
        : { ok: true, campaign: emptyManualEdition(now) };
    return jsonResponse(200, { ...draft, sendsEnabled: false });
  }

  if (body.action === 'generate_newsletter') {
    return jsonResponse(200, { ...generateAutomaticNewsletter(store, now), sendsEnabled: false });
  }

  if (body.action === 'set_newsletter_publishing') {
    return jsonResponse(200, {
      newsletterConfig: setNewsletterPublishingMode(store, body.publishingMode === true),
      sendsEnabled: false,
    });
  }

  if (body.action === 'update_campaign') {
    const updated = updateNewsletterEdition(store, body.campaignId, body, now);
    if (!updated.ok) return jsonResponse(404, { ...updated, sendsEnabled: false });
    return jsonResponse(200, {
      ...updated,
      preview: renderCampaign(updated.campaign, { firstName: 'Jordan' }, { mediaLibrary: store.emailMedia, origin, store, now }),
      sendsEnabled: false,
    });
  }

  if (body.action === 'duplicate_campaign') {
    const duplicated = duplicateNewsletterEdition(store, body.campaignId, now);
    return jsonResponse(duplicated.ok ? 200 : 404, { ...duplicated, sendsEnabled: false });
  }

  if (body.action === 'review_campaign') {
    const campaign = (store.campaigns || []).find((row) => row.id === body.campaignId);
    if (!campaign) return jsonResponse(404, { error: 'campaign_not_found' });
    campaign.reviewed = true;
    campaign.subject = body.subject || campaign.subject;
    campaign.preheader = body.preheader || campaign.preheader;
    campaign.imageId = body.imageId || campaign.imageId;
    campaign.imageBlocks = Array.isArray(body.imageBlocks) ? body.imageBlocks : campaign.imageBlocks;
    campaign.imageAlign = body.imageAlign || campaign.imageAlign;
    campaign.imageHref = body.imageHref || campaign.imageHref;
    campaign.imageAlt = body.imageAlt || campaign.imageAlt;
    campaign.imageWidth = body.imageWidth || campaign.imageWidth;
    campaign.productLinkId = body.productLinkId || campaign.productLinkId;
    campaign.discountCode = body.discountCode || campaign.discountCode;
    campaign.body = body.body || campaign.body;
    campaign.headline = body.headline || campaign.headline;
    campaign.editionTitle = body.editionTitle || campaign.editionTitle;
    campaign.holidayNotice = body.holidayNotice || campaign.holidayNotice;
    campaign.discountNote = body.discountNote || campaign.discountNote;
    if (Array.isArray(body.contentBlocks)) campaign.contentBlocks = body.contentBlocks;
    if (Array.isArray(body.ctas)) campaign.ctas = body.ctas;
    campaign.allowLocalizedRecommendations = campaign.includeLocalizedRecommendations === true;
    campaign.requiresEditorialReview = false;
    const preview = renderCampaign(campaign, { firstName: 'Jordan' }, { mediaLibrary: store.emailMedia, origin, store, now });
    campaign.imageBlocks = preview.imageBlocks;
    return jsonResponse(200, { campaign, preview, sendsEnabled: false });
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
    const stored = (store.campaigns || []).find((row) => row.id === (body.campaignId || body.id));
    const campaign = stored ? { ...stored, ...body, id: stored.id, kind: stored.kind || body.kind } : body;
    const previewContact = body.previewEmail
      ? ((store.contacts || []).find((row) => row.email === body.previewEmail) || { firstName: 'Jordan' })
      : { firstName: 'Jordan' };
    return jsonResponse(200, { preview: renderCampaign(campaign, previewContact, { mediaLibrary: store.emailMedia, origin, store, now }), sendsEnabled: false });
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

  if (body.action === 'run_growth_discovery') {
    return jsonResponse(200, { ...runGrowthDiscovery(store, now, { state: body.state }), sendsEnabled: false });
  }

  if (body.action === 'add_prospect') {
    const added = addProspect(store, body.prospect || body, now);
    if (!added.ok) return jsonResponse(400, { ...added, sendsEnabled: false });
    return jsonResponse(200, { ...added, sendsEnabled: false });
  }

  if (body.action === 'advance_pipeline') {
    const advanced = advancePipeline(store, body.prospectId, body.status, now);
    if (!advanced.ok) return jsonResponse(400, { ...advanced, sendsEnabled: false });
    return jsonResponse(200, { ...advanced, sendsEnabled: false });
  }

  if (body.action === 'prepare_outreach') {
    const prepared = prepareOutreach(store, body.prospectId, now);
    if (!prepared.ok) return jsonResponse(400, { ...prepared, sendsEnabled: false });
    return jsonResponse(200, { ...prepared, sendsEnabled: false });
  }

  if (body.action === 'approve_outreach') {
    const approved = approveOutreach(store, body.prospectId, now);
    if (!approved.ok) return jsonResponse(400, { ...approved, sendsEnabled: false });
    return jsonResponse(200, { ...approved, sendsEnabled: false });
  }

  if (body.action === 'cancel_outreach') {
    const cancelled = cancelOutreach(store, body.prospectId, now);
    if (!cancelled.ok) return jsonResponse(400, { ...cancelled, sendsEnabled: false });
    return jsonResponse(200, { ...cancelled, sendsEnabled: false });
  }

  if (body.action === 'schedule_follow_up') {
    const scheduled = scheduleFollowUp(store, body.prospectId, body.followUpAt, now);
    if (!scheduled.ok) return jsonResponse(400, { ...scheduled, sendsEnabled: false });
    return jsonResponse(200, { ...scheduled, sendsEnabled: false });
  }

  if (body.action === 'record_outreach_response') {
    const recorded = recordResponse(store, body.prospectId, now);
    if (!recorded.ok) return jsonResponse(400, { ...recorded, sendsEnabled: false });
    return jsonResponse(200, { ...recorded, sendsEnabled: false });
  }

  if (body.action === 'unsubscribe_prospect') {
    const unsubscribed = unsubscribeProspect(store, body.prospectId, now);
    if (!unsubscribed.ok) return jsonResponse(400, { ...unsubscribed, sendsEnabled: false });
    return jsonResponse(200, { ...unsubscribed, sendsEnabled: false });
  }

  if (body.action === 'generate_growth_report') {
    return jsonResponse(200, { report: generateWeeklyReport(store, now), sendsEnabled: false });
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
