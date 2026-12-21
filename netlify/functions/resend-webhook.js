'use strict';

const { getIsolatedStore, isolatedPreviewEnabled } = require('./_lib/crmPhase2Store');
const { rateLimit, verifyResendSignature } = require('./_lib/crmPhase2Security');
const { normalizeEmail } = require('../../src/lib/crmPhase2Engine');
const { suppressContact } = require('../../src/lib/crmPhase3Scheduler');

function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  };
}

function eventType(payload) {
  return String(payload?.type || payload?.event || '').toLowerCase();
}

async function handleResendWebhook(event, deps = {}) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });
  const limited = (deps.rateLimit || rateLimit)(event, 'resend-webhook', 30);
  if (!limited.ok) return json(429, { error: 'rate_limited' });

  const verified = (deps.verify || verifyResendSignature)(event, deps.env || process.env);
  if (!verified.ok) return json(401, { error: verified.error });

  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'invalid_json' });
  }

  const type = eventType(payload);
  const email = normalizeEmail(payload?.data?.email || payload?.data?.to || payload?.email);
  const providerId = payload?.data?.email_id || payload?.data?.id || payload?.id || null;
  const store = deps.store || (isolatedPreviewEnabled(deps.env || process.env) ? getIsolatedStore() : null);

  if (!store) {
    return json(202, {
      accepted: true,
      persisted: false,
      reason: 'delivery_store_unavailable',
      type,
    });
  }

  store.activity = store.activity || [];
  store.deliveries = store.deliveries || [];
  store.suppressions = store.suppressions || [];

  const duplicate = store.deliveries.find((row) => row.providerMessageId && row.providerMessageId === providerId && row.providerEvent === type);
  if (duplicate) {
    return json(200, { accepted: true, duplicate: true, type });
  }

  const delivery = {
    id: `provider-${store.deliveries.length + 1}`,
    email,
    providerMessageId: providerId,
    providerEvent: type,
    status: type.includes('bounce') || type.includes('fail') ? 'Failed' : type.includes('deliver') ? 'Delivered' : 'sent',
    createdAt: new Date().toISOString(),
    classification: 'transactional',
    essential: true,
  };
  store.deliveries.push(delivery);

  if (email && (type.includes('bounce') || type.includes('complaint'))) {
    suppressContact(store, email, type.includes('complaint') ? 'complained' : 'bounced', new Date());
  }

  store.activity.unshift({
    id: `activity-${store.activity.length + 1}`,
    type: 'provider_delivery_event',
    at: delivery.createdAt,
    detail: `${type || 'unknown'} recorded for authenticated provider event.`,
  });

  return json(200, { accepted: true, duplicate: false, type, suppressed: Boolean(email && (type.includes('bounce') || type.includes('complaint'))) });
}

exports.handler = function resendWebhook(event) {
  return handleResendWebhook(event);
};

exports.handleResendWebhook = handleResendWebhook;
