'use strict';

const { getIsolatedStore, isolatedPreviewEnabled, recordLeadCapture } = require('./_lib/crmPhase2Store');
const { rateLimit } = require('./_lib/crmPhase2Security');

function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  };
}

async function handleLeadCapture(event, deps = {}) {
  const env = deps.env || process.env;
  if (event.httpMethod === 'OPTIONS') return json(204, {});
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });
  const limited = rateLimit(event, 'crm-lead-capture', 8);
  if (!limited.ok) return json(429, { error: 'rate_limited' });

  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'invalid_json' });
  }

  if (!isolatedPreviewEnabled(env) && deps.forceIsolated !== true) {
    return json(503, {
      error: 'lead_capture_unavailable',
      sendsEnabled: false,
      note: 'Public lead capture stays isolated until production tables and consent review are approved.',
    });
  }

  const store = deps.store || getIsolatedStore();
  const recorded = recordLeadCapture(store, payload, deps.now || new Date());
  if (!recorded.ok) return json(400, { ...recorded, sendsEnabled: false });
  return json(200, {
    ok: true,
    subscribed: recorded.capture.subscribed === true,
    marketingConsent: recorded.capture.marketingConsent === true,
    sendsEnabled: false,
  });
}

exports.handler = function crmLeadCapture(event) {
  return handleLeadCapture(event);
};

exports.handleLeadCapture = handleLeadCapture;
