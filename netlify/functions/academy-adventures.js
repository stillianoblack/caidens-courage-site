const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');
const { authorizeAcademyActor, enforcePremiumAccess } = require('./_lib/academyAccess');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES = new Set(['draft', 'scheduled', 'active', 'archived']);
const PUBLISHED = new Set(['active', 'scheduled']);
const MODULE_FIELDS = [
  'title',
  'subtitle',
  'description',
  'week_number',
  'month_number',
  'adventure_month_id',
  'status',
  'cta_text',
  'comic_thumbnail_url',
  'thumbnail_image_url',
  'thumbnail_url',
  'map_background_url',
  'background_image_url',
  'hero_image_url',
  'reward_value',
  'unlock_date',
  'sort_order',
  'preview_activities',
  'hotspots',
  'weekly_reward_name',
  'weekly_reward_type',
  'weekly_reward_svg_url',
  'weekly_reward_image_url',
  'weekly_reward_description',
  'weekly_reward_rarity',
  'weekly_reward_coin_value',
  'coloring_page_pdf_url',
  'weekly_module_pdf_url',
  'comic_pdf_url',
  'certificate_pdf_or_image_url',
  'facilitator_kit_pdf_url',
  'is_live',
  'is_admin_preview',
  'is_featured',
];

function loadRequireAdmin() {
  try {
    return require('./_lib/adminAuth').requireAdmin;
  } catch {
    return null;
  }
}

function modulePayload(input, { requireTitle = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (JSON.stringify(input).length > 500000) return null;
  const payload = {};
  for (const key of MODULE_FIELDS) {
    if (input[key] !== undefined) payload[key] = input[key];
  }
  if (requireTitle && !String(payload.title || '').trim()) return null;
  if (payload.status != null && !STATUSES.has(payload.status)) return null;
  if (
    payload.week_number != null
    && (!Number.isInteger(payload.week_number) || payload.week_number < 1 || payload.week_number > 52)
  ) {
    return null;
  }
  if (payload.hotspots != null && !Array.isArray(payload.hotspots)) return null;
  if (payload.preview_activities != null && !Array.isArray(payload.preview_activities)) return null;
  payload.updated_at = new Date().toISOString();
  return payload;
}

function sortAdventures(rows) {
  return [...rows].sort((left, right) => {
    const sortDelta = Number(left.sort_order || 0) - Number(right.sort_order || 0);
    if (sortDelta !== 0) return sortDelta;
    return Number(left.week_number || 0) - Number(right.week_number || 0);
  });
}

function publicAdventure(row, { includeFacilitatorKit }) {
  if (includeFacilitatorKit) return row;
  const { facilitator_kit_pdf_url: _kit, ...rest } = row;
  return rest;
}

async function readAdventures(client, { publishedOnly, includeFacilitatorKit = false }) {
  const result = await client.from('adventures').select('*');
  if (result?.error) return { status: 503, code: 'adventure_lookup_failed' };
  const rows = Array.isArray(result?.data) ? result.data : [];
  const visible = publishedOnly
    ? rows.filter((row) => PUBLISHED.has(row.status) && row.is_admin_preview !== true)
    : rows;
  return {
    modules: sortAdventures(visible).map((row) => publicAdventure(row, { includeFacilitatorKit })),
  };
}

async function adminContext(event, client, requireAdmin) {
  if (!requireAdmin) return null;
  const result = await requireAdmin(event, client);
  if (!result || result.response) return null;
  return result.context || { ok: true };
}

async function adminWrite(client, body) {
  const action = body?.action;
  if (action === 'clearFeatured') {
    const cleared = await client.from('adventures').update({
      is_featured: false,
      updated_at: new Date().toISOString(),
    }).eq('is_featured', true);
    if (cleared?.error) return { status: 503, code: 'adventure_update_failed' };
    return { status: 200, body: { success: true } };
  }
  if (action === 'create') {
    const payload = modulePayload(body.module, { requireTitle: true });
    if (!payload) return { status: 400, code: 'validation_error' };
    const inserted = await client.from('adventures').insert(payload).select('*').maybeSingle();
    if (inserted?.error || !inserted?.data) return { status: 503, code: 'adventure_create_failed' };
    return { status: 200, body: { success: true, module: inserted.data } };
  }
  if (action === 'update') {
    const id = String(body.id || '').trim();
    const payload = modulePayload(body.module);
    if (!UUID.test(id) || !payload) return { status: 400, code: 'validation_error' };
    const updated = await client.from('adventures').update(payload).eq('id', id).select('*').maybeSingle();
    if (updated?.error || !updated?.data) return { status: 503, code: 'adventure_update_failed' };
    return { status: 200, body: { success: true, module: updated.data } };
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
      return json(premium.status, {
        success: false,
        code: premium.code,
        progressRetained: true,
      }, id);
    }
    const publishedOnly = !(scope === 'all' && actor.actor === 'program');
    const read = await readAdventures(client, {
      publishedOnly,
      includeFacilitatorKit: actor.actor === 'program',
    });
    if (!read.modules) return json(read.status, { success: false, code: read.code, progressRetained: true }, id);
    return json(200, { success: true, modules: read.modules }, id);
  }

  if (scope === 'all') {
    const admin = await adminContext(event, client, requireAdmin);
    if (admin) {
      const read = await readAdventures(client, { publishedOnly: false, includeFacilitatorKit: true });
      if (!read.modules) return json(read.status, { success: false, code: read.code }, id);
      return json(200, { success: true, modules: read.modules }, id);
    }
  }

  return json(401, { success: false, code: 'membership_unavailable', progressRetained: true }, id);
};
