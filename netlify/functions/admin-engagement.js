const { requireAdmin, getServerSupabase } = require('./_lib/adminAuth');
const { buildEngagementPreview, engagementReport } = require('./_lib/engagementReadonly');
const { readEngagementSnapshot } = require('../../src/lib/engagementSnapshot');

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

function publicDemo(preview) {
  return {
    source: 'synthetic_preview',
    mode: 'demo',
    label: 'DEMO',
    sendsEnabled: false,
    approvalsEnabled: false,
    grantPremium: false,
    reviews: (preview.reviews || []).map((item) => ({
      journey: item.journey,
      recipient: item.recipient,
      templateId: item.templateId || null,
      reason: item.reason || null,
      send: false,
      grantPremium: false,
    })),
    templates: (preview.templates || []).map((template) => ({
      id: template.id,
      version: template.version,
      classification: template.classification,
      subject: template.subject,
      text: template.text,
    })),
  };
}

async function handleEngagement(event, deps = {}) {
  const requireAdminFn = deps.requireAdmin || requireAdmin;
  const admin = await requireAdminFn(event, AUTH_CLIENT);
  if (admin?.response) return admin.response;
  if (event?.httpMethod === 'POST') {
    return jsonResponse(405, { error: 'sends_disabled', approved: false, grantPremium: false });
  }
  if (event?.httpMethod !== 'GET') return jsonResponse(405, { error: 'method_not_allowed' });
  if (queryValue(event, 'source') === 'live') {
    const client = deps.client || getServerSupabase();
    if (!client || client === AUTH_CLIENT) return jsonResponse(503, { error: 'snapshot_unavailable' });
    const snapshot = await (deps.readSnapshot || readEngagementSnapshot)(client);
    const report = engagementReport(snapshot, deps.env || process.env, deps.now || new Date());
    return jsonResponse(200, {
      source: 'live',
      mode: 'live',
      label: 'LIVE DATA',
      ...report,
    });
  }
  return jsonResponse(200, publicDemo((deps.buildPreview || buildEngagementPreview)()));
}

exports.handler = function adminEngagement(event) {
  return handleEngagement(event);
};

exports.handleEngagement = handleEngagement;
