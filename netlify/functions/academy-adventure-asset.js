const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');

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

exports.handler = async (event, _context, deps = {}) => {
  const id = correlationId(event);
  if (event.httpMethod !== 'POST') {
    return json(405, { success: false, code: 'method_not_allowed' }, id);
  }
  const client = deps.client || getServerSupabase();
  if (!client?.storage) return json(503, { success: false, code: 'configuration_error' }, id);
  const requireAdmin = deps.requireAdmin === undefined ? loadRequireAdmin() : deps.requireAdmin;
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

  const signed = await client.storage.from('adventure-assets').createSignedUploadUrl(objectPath);
  if (signed?.error || !signed?.data?.token) {
    return json(503, { success: false, code: 'asset_upload_unavailable' }, id);
  }
  return json(200, {
    success: true,
    bucket: 'adventure-assets',
    path: signed.data.path || objectPath,
    token: signed.data.token,
    signedUrl: signed.data.signedUrl,
  }, id);
};
