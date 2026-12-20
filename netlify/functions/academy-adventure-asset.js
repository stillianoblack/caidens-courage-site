const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');
const {
  ADVENTURE_BUCKET,
  SIGNED_TTL_SECONDS,
  adventureAssetsPathFromStoredUrl,
  findAdventureAssetReference,
  isKitPath,
  safeObjectPath,
} = require('./_lib/adventureAssetDelivery');

const SAFE_PATH = /^[A-Za-z0-9][A-Za-z0-9/_-]{0,160}\.(png|jpe?g|webp|gif|pdf)$/;
const CONTENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

function loadRequireAdmin() {
  try {
    return require('./_lib/adminAuth').requireAdmin;
  } catch {
    return null;
  }
}

async function adminContext(event, client, requireAdmin) {
  if (!requireAdmin) return null;
  const result = await requireAdmin(event, client);
  if (!result || result.response) return null;
  return result.context || { ok: true };
}

function queryValue(event, key) {
  return event?.queryStringParameters?.[key]
    || new URLSearchParams(event?.rawQuery || event?.rawQueryString || '').get(key)
    || null;
}

async function deliverAdventureAsset(event, client, requireAdmin, id) {
  const requested = queryValue(event, 'path') || queryValue(event, 'url');
  const objectPath = safeObjectPath(requested) || adventureAssetsPathFromStoredUrl(requested);
  if (!objectPath) return json(400, { success: false, code: 'validation_error' }, id);
  if (isKitPath(objectPath)) return json(403, { success: false, code: 'kit_requires_protected_delivery' }, id);

  const reference = await findAdventureAssetReference(client, objectPath);
  if (reference.status !== 200) {
    return json(reference.status, { success: false, code: reference.code }, id);
  }
  if (!reference.published) {
    const admin = await adminContext(event, client, requireAdmin);
    if (!admin) return json(401, { success: false, code: 'admin_session_required' }, id);
  }

  const signed = await client.storage.from(ADVENTURE_BUCKET).createSignedUrl(objectPath, SIGNED_TTL_SECONDS);
  if (signed?.error || !signed?.data?.signedUrl) {
    return json(404, { success: false, code: 'asset_unavailable' }, id);
  }

  if (queryValue(event, 'format') === 'json') {
    return json(200, {
      success: true,
      expiresIn: SIGNED_TTL_SECONDS,
      signedUrl: signed.data.signedUrl,
    }, id);
  }

  return {
    statusCode: 302,
    headers: {
      Location: signed.data.signedUrl,
      'Cache-Control': 'no-store, max-age=0',
      'X-Correlation-Id': id,
    },
    body: '',
  };
}

exports.handler = async (event, _context, deps = {}) => {
  const id = correlationId(event);
  const client = deps.client || getServerSupabase();
  if (!client?.storage) return json(503, { success: false, code: 'configuration_error' }, id);
  const requireAdmin = deps.requireAdmin === undefined ? loadRequireAdmin() : deps.requireAdmin;

  if (event.httpMethod === 'GET') {
    return deliverAdventureAsset(event, client, requireAdmin, id);
  }
  if (event.httpMethod !== 'POST') {
    return json(405, { success: false, code: 'method_not_allowed' }, id);
  }

  const admin = await adminContext(event, client, requireAdmin);
  if (!admin) return json(401, { success: false, code: 'admin_session_required' }, id);

  let body = null;
  try { body = JSON.parse(event.body || '{}'); } catch {
    return json(400, { success: false, code: 'validation_error' }, id);
  }
  const objectPath = String(body.path || '').trim();
  const contentType = String(body.contentType || '').trim().toLowerCase();
  if (!SAFE_PATH.test(objectPath) || objectPath.includes('..') || !CONTENT_TYPES.has(contentType)) {
    return json(400, { success: false, code: 'validation_error' }, id);
  }

  const protectedKit = objectPath.includes('facilitator_kit_pdf') || body.protected === true;
  const bucket = protectedKit ? 'protected-curriculum' : ADVENTURE_BUCKET;
  const signed = await client.storage.from(bucket).createSignedUploadUrl(objectPath);
  if (signed?.error || !signed?.data?.token) {
    return json(503, { success: false, code: 'asset_upload_unavailable' }, id);
  }
  return json(200, {
    success: true,
    bucket,
    path: signed.data.path || objectPath,
    token: signed.data.token,
    signedUrl: signed.data.signedUrl,
    public: false,
  }, id);
};
