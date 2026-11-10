const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');
const { authorizeAcademyActor, enforcePremiumAccess } = require('./_lib/academyAccess');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MONTH_FIELDS = [
  'month_number',
  'month_title',
  'month_subtitle',
  'month_description',
  'month_hero_image_url',
  'certificate_title',
  'certificate_reward_name',
  'certificate_required_weeks',
  'certificate_asset_url',
  'certificate_asset_type',
  'is_published',
  'release_mode',
  'release_interval_days',
  'release_start_at',
  'sort_order',
];

function loadRequireAdmin() {
  try {
    return require('./_lib/adminAuth').requireAdmin;
  } catch {
    return null;
  }
}

function monthPayload(input, { requireTitle = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const payload = {};
  for (const key of MONTH_FIELDS) {
    if (input[key] !== undefined) payload[key] = input[key];
  }
  if (requireTitle && !String(payload.month_title || '').trim()) return null;
  if (
    payload.month_number != null
    && (!Number.isInteger(payload.month_number) || payload.month_number < 1 || payload.month_number > 12)
  ) {
    return null;
  }
  payload.updated_at = new Date().toISOString();
  return payload;
}

async function adminContext(event, client, requireAdmin) {
  if (!requireAdmin) return null;
  const result = await requireAdmin(event, client);
  if (!result || result.response) return null;
  return result.context || { ok: true };
}

async function readMonths(client, { publishedOnly }) {
  const result = await client.from('adventure_months').select('*');
  if (result?.error) return { status: 503, code: 'month_lookup_failed' };
  const rows = Array.isArray(result?.data) ? result.data : [];
  const visible = publishedOnly ? rows.filter((row) => row.is_published === true) : rows;
  visible.sort((left, right) => Number(left.sort_order || 0) - Number(right.sort_order || 0));
  return { months: visible };
}

async function adminWrite(client, body) {
  if (body?.action === 'create') {
    const payload = monthPayload(body.month, { requireTitle: true });
    if (!payload) return { status: 400, code: 'validation_error' };
    payload.created_at = payload.updated_at;
    const inserted = await client.from('adventure_months').insert(payload).select('*').maybeSingle();
    if (inserted?.error || !inserted?.data) return { status: 503, code: 'month_create_failed' };
    return { status: 200, body: { success: true, month: inserted.data } };
  }
  if (body?.action === 'update') {
    const id = String(body.id || '').trim();
    const payload = monthPayload(body.month);
    if (!UUID.test(id) || !payload) return { status: 400, code: 'validation_error' };
    const updated = await client.from('adventure_months').update(payload).eq('id', id).select('*').maybeSingle();
    if (updated?.error || !updated?.data) return { status: 503, code: 'month_update_failed' };
    return { status: 200, body: { success: true, month: updated.data } };
  }
  return { status: 400, code: 'validation_error' };
}

exports.handler = async (event, _context, deps = {}) => {
  const id = correlationId(event);
  if (!['GET', 'POST'].includes(event.httpMethod)) {
    return json(405, { success: false, code: 'method_not_allowed' }, id);
  }
  const client = deps.client || getServerSupabase();
  if (!client) return json(503, { success: false, code: 'configuration_error', progressRetained: true }, id);
  const env = deps.env || process.env;
  const now = deps.now || new Date();
  const requireAdmin = deps.requireAdmin === undefined ? loadRequireAdmin() : deps.requireAdmin;

  if (event.httpMethod === 'POST') {
    let body = null;
    try { body = JSON.parse(event.body || '{}'); } catch {
      return json(400, { success: false, code: 'validation_error' }, id);
    }
    const admin = await adminContext(event, client, requireAdmin);
    if (!admin) return json(401, { success: false, code: 'admin_session_required' }, id);
    const written = await adminWrite(client, body);
    if (written.status !== 200) return json(written.status, { success: false, code: written.code }, id);
    return json(200, written.body, id);
  }

  const actor = await authorizeAcademyActor(event, client, env, now);
  const params = new URLSearchParams(event.rawQuery || event.rawQueryString || '');
  const scope = params.get('scope') === 'all' ? 'all' : 'family';
  if (actor.program) {
    const premium = await enforcePremiumAccess(client, actor.program, env, now);
    if (premium) {
      return json(premium.status, { success: false, code: premium.code, progressRetained: true }, id);
    }
    const publishedOnly = !(scope === 'all' && actor.actor === 'program');
    const read = await readMonths(client, { publishedOnly });
    if (!read.months) return json(read.status, { success: false, code: read.code, progressRetained: true }, id);
    return json(200, { success: true, months: read.months }, id);
  }

  if (scope === 'all') {
    const admin = await adminContext(event, client, requireAdmin);
    if (admin) {
      const read = await readMonths(client, { publishedOnly: false });
      if (!read.months) return json(read.status, { success: false, code: read.code }, id);
      return json(200, { success: true, months: read.months }, id);
    }
  }

  return json(401, { success: false, code: 'membership_unavailable', progressRetained: true }, id);
};
