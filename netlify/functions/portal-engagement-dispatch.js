'use strict';

const { getProductionSupabase } = require('./_lib/supabaseRuntime');
const { rateLimit } = require('./_lib/crmPhase2Security');
const { authorizePortalEngagement, recipientAllowed } = require('./_lib/portalEngagementAuth');
const { handler: sendWelcomeEmail } = require('./send-welcome-email');
const { handler: syncKitEvent } = require('./sync-kit-event');

function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  };
}

function internalHeaders(event, env) {
  return {
    ...(event.headers || {}),
    'x-internal-email-secret': String(env.INTERNAL_EMAIL_SECRET || '').trim(),
    'content-type': 'application/json',
  };
}

function sanitizeWelcomePayload(payload) {
  const {
    subject,
    body,
    html,
    ...safe
  } = payload || {};
  return safe;
}

async function handlePortalEngagementDispatch(event, deps = {}) {
  const env = deps.env || process.env;
  if (event.httpMethod !== 'POST') return json(405, { success: false, error: 'method_not_allowed' });

  const limited = (deps.rateLimit || rateLimit)(event, 'portal-engagement-dispatch', 12);
  if (!limited.ok) return json(429, { success: false, error: 'rate_limited' });

  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { success: false, error: 'invalid_json' });
  }

  const action = String(payload.action || payload.emailType || '').trim();
  const supabase = Object.prototype.hasOwnProperty.call(deps, 'supabase') ? deps.supabase : getProductionSupabase();
  const auth = await (deps.authorize || authorizePortalEngagement)(event, payload, { supabase, env });
  if (!auth.ok) return json(401, { success: false, error: 'authorization_required' });

  const allowed = await (deps.recipientAllowed || recipientAllowed)(auth, payload, supabase);
  if (!allowed) return json(403, { success: false, error: 'recipient_not_authorized' });

  if (!String(env.INTERNAL_EMAIL_SECRET || '').trim()) {
    return json(503, { success: false, error: 'internal_dispatch_not_configured' });
  }

  if (action === 'kit' || payload.eventName) {
    if (payload.marketingConsent !== true) {
      return json(200, {
        success: true,
        status: 'skipped',
        reason: 'marketing_consent_required',
        kitEnabled: env.KIT_ENABLED === 'true',
      });
    }
    const kitHandler = deps.syncKitEvent || syncKitEvent;
    return kitHandler({
      httpMethod: 'POST',
      headers: internalHeaders(event, env),
      body: JSON.stringify({
        eventName: payload.eventName,
        participantId: payload.participantId,
        parentEmail: payload.parentEmail,
        facilitatorEmail: payload.facilitatorEmail,
        tags: payload.tags,
        metadata: payload.metadata,
        marketingConsent: true,
        childAccount: payload.childAccount,
        recipientRole: payload.recipientRole,
      }),
    });
  }

  const emailType = payload.emailType === 'program_code_changed' ? 'program_code_changed' : 'welcome';
  if (emailType === 'program_code_changed' && auth.actor !== 'admin') {
    return json(403, { success: false, error: 'admin_required' });
  }

  const welcomeHandler = deps.sendWelcomeEmail || sendWelcomeEmail;
  return welcomeHandler({
    httpMethod: 'POST',
    headers: internalHeaders(event, env),
    body: JSON.stringify({
      ...sanitizeWelcomePayload(payload),
      emailType,
    }),
  });
}

exports.handler = function portalEngagementDispatch(event) {
  return handlePortalEngagementDispatch(event);
};

exports.handlePortalEngagementDispatch = handlePortalEngagementDispatch;
