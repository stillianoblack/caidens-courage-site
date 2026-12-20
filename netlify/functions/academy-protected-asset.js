const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');
const { validateClientRuntime } = require('./_lib/supabaseRuntime');
const { originIsSameHost, readFacilitatorSession } = require('./_lib/facilitatorSession');

const PROTECTED_BUCKET = 'protected-curriculum';
const SIGNED_TTL_SECONDS = 60;
const SAFE_PATH = /^[A-Za-z0-9][A-Za-z0-9/_-]{0,160}\.(png|jpe?g|webp|gif|pdf)$/;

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

function protectedPathFromStoredUrl(value) {
  const location = kitLocationFromStoredUrl(value);
  return location?.path || null;
}

function kitLocationFromStoredUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (SAFE_PATH.test(raw) && !raw.includes('..')) {
    return {
      bucket: raw.includes('facilitator_kit_pdf') ? 'adventure-assets' : PROTECTED_BUCKET,
      path: raw,
    };
  }
  const buckets = [PROTECTED_BUCKET, 'adventure-assets'];
  for (const bucket of buckets) {
    const markers = [
      `/storage/v1/object/public/${bucket}/`,
      `/storage/v1/object/sign/${bucket}/`,
      `/storage/v1/object/${bucket}/`,
      `/${bucket}/`,
      `${bucket}:`,
    ];
    for (const marker of markers) {
      const idx = raw.indexOf(marker);
      if (idx < 0) continue;
      const path = raw.slice(idx + marker.length).split('?')[0];
      if (!SAFE_PATH.test(path) || path.includes('..')) return null;
      if (bucket === 'adventure-assets' && !path.includes('facilitator_kit_pdf')) return null;
      return { bucket, path };
    }
  }
  return null;
}

exports.PROTECTED_BUCKET = PROTECTED_BUCKET;
exports.protectedPathFromStoredUrl = protectedPathFromStoredUrl;
exports.kitLocationFromStoredUrl = kitLocationFromStoredUrl;

exports.handler = async (event, _context, deps = {}) => {
  const id = correlationId(event);
  if (event.httpMethod !== 'POST') {
    return json(405, { success: false, code: 'method_not_allowed' }, id);
  }
  if (!deps.skipRuntimeCheck && !validateClientRuntime(event)) {
    return json(503, { success: false, code: 'runtime_context_mismatch' }, id);
  }
  if (!deps.skipRuntimeCheck && !originIsSameHost(event)) {
    return json(403, { success: false, code: 'invalid_request_origin' }, id);
  }

  const client = deps.client || getServerSupabase();
  if (!client?.storage) return json(503, { success: false, code: 'configuration_error' }, id);

  let body = null;
  try { body = JSON.parse(event.body || '{}'); } catch {
    return json(400, { success: false, code: 'validation_error' }, id);
  }
  if (body?.action === 'list') {
    return json(403, { success: false, code: 'listing_denied' }, id);
  }

  const requireAdmin = deps.requireAdmin === undefined ? loadRequireAdmin() : deps.requireAdmin;
  const admin = await adminContext(event, client, requireAdmin);
  const facilitator = admin ? null : await readFacilitatorSession(event, client);
  if (!admin && !facilitator?.session) {
    return json(401, { success: false, code: 'facilitator_or_admin_session_required' }, id);
  }

  const weekNumber = Number(body.weekNumber);
  if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 52) {
    return json(400, { success: false, code: 'validation_error' }, id);
  }
  const lookup = await client
    .from('adventures')
    .select('facilitator_kit_pdf_url, status, is_admin_preview')
    .eq('week_number', weekNumber)
    .maybeSingle();
  if (lookup?.error || !lookup?.data) {
    return json(404, { success: false, code: 'kit_unavailable' }, id);
  }
  const location = kitLocationFromStoredUrl(lookup.data.facilitator_kit_pdf_url);
  if (!location) {
    return json(404, { success: false, code: 'kit_unavailable' }, id);
  }
  const requestedPath = protectedPathFromStoredUrl(body.path);
  if (requestedPath && requestedPath !== location.path) {
    return json(403, { success: false, code: 'kit_path_mismatch' }, id);
  }

  const signed = await client.storage.from(location.bucket).createSignedUrl(location.path, SIGNED_TTL_SECONDS);
  if (signed?.error || !signed?.data?.signedUrl) {
    return json(404, { success: false, code: 'kit_unavailable' }, id);
  }

  return json(200, {
    success: true,
    expiresIn: SIGNED_TTL_SECONDS,
    signedUrl: signed.data.signedUrl,
  }, id);
};
