const { applyUnsubscribe } = require('./_lib/engagementPreferences');
const { getServiceClient } = require('./_lib/bookstoreDelivery');

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, max-age=0',
      'X-Robots-Tag': 'noindex',
    },
    body: JSON.stringify(body),
  };
}

function tokenFrom(event) {
  const query = event?.queryStringParameters?.token
    || new URLSearchParams(event?.rawQuery || '').get('token');
  if (query) return query;
  try {
    return JSON.parse(event?.body || '{}').token || null;
  } catch {
    return null;
  }
}

async function handleUnsubscribe(event, deps = {}) {
  if (!['GET', 'POST'].includes(event?.httpMethod)) return jsonResponse(405, { error: 'method_not_allowed' });
  const secret = (deps.env || process.env).ENGAGEMENT_UNSUBSCRIBE_SECRET;
  if (!secret) return jsonResponse(503, { error: 'unsubscribe_not_configured' });
  const client = deps.client || getServiceClient();
  if (!client) return jsonResponse(503, { error: 'unsubscribe_not_configured' });
  const result = await applyUnsubscribe(client, tokenFrom(event), secret, deps.now || new Date());
  if (!result.updated) return jsonResponse(400, { error: result.reason === 'token_expired' ? 'token_expired' : 'token_invalid' });
  return jsonResponse(200, { unsubscribed: true, idempotent: result.idempotent === true });
}

exports.handler = function engagementUnsubscribe(event) {
  return handleUnsubscribe(event);
};

exports.handleUnsubscribe = handleUnsubscribe;
