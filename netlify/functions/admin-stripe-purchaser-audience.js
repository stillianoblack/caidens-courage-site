const { requireAdmin } = require('./_lib/adminAuth');
const { assertSessionPath, collectApprovedSessions, reviewHistoricalAudience } = require('./_lib/historicalAudience');

const READ_ONLY_CLIENT = Object.freeze({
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

function serverRole(env = process.env) {
  const email = String(env.ADMIN_EMAIL || '').trim();
  const passcode = String(env.ADMIN_PASSCODE || '').trim();
  return email && passcode ? 'super_admin' : null;
}

async function handleAudience(event, deps = {}) {
  if (event?.httpMethod !== 'GET') return jsonResponse(405, { error: 'method_not_allowed' });
  const requireAdminFn = deps.requireAdmin || requireAdmin;
  const admin = await requireAdminFn(event, READ_ONLY_CLIENT);
  if (admin?.response) return admin.response;
  const role = typeof deps.resolveServerRole === 'function'
    ? deps.resolveServerRole()
    : serverRole(deps.env || process.env);
  if (role !== 'super_admin') return jsonResponse(403, { error: 'insufficient_role' });

  const requested = event?.queryStringParameters?.paymentLinkId || event?.queryStringParameters?.payment_link;
  if (requested) return jsonResponse(400, { error: 'unknown_payment_link' });

  const secretKey = deps.secretKey || (deps.env || process.env).STRIPE_SECRET_KEY;
  if (!deps.collected && !deps.read && !String(secretKey || '').startsWith('sk_live_')) {
    return jsonResponse(409, { error: 'live_key_required' });
  }

  const read = deps.read || (async (path) => {
    assertSessionPath(path);
    const response = await (deps.fetchImpl || fetch)(`https://api.stripe.com/v1/${path}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error('stripe_read_failed');
      error.statusCode = response.status;
      throw error;
    }
    return payload;
  });

  let collected;
  try {
    collected = deps.collected || await collectApprovedSessions(read);
  } catch (error) {
    return jsonResponse(error.statusCode || 502, { error: 'audience_unavailable' });
  }

  const families = deps.families || { loaded: false, rows: [] };
  const preferences = deps.preferences || { loaded: false, rows: [] };
  const review = reviewHistoricalAudience({
    sessions: collected.sessions,
    families: families.rows,
    familiesLoaded: families.loaded === true,
    preferences: preferences.rows,
    preferencesLoaded: preferences.loaded === true,
    complete: collected.complete === true,
  });
  const body = JSON.stringify(review);
  if (/@|sk_live_|sk_test_|whsec_/.test(body)) return jsonResponse(500, { error: 'response_rejected' });
  return jsonResponse(200, review);
}

exports.handler = function adminStripePurchaserAudience(event) {
  return handleAudience(event);
};

exports.handleAudience = handleAudience;
