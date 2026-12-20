const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');
const { authorizeFamilyCompatibilitySession } = require('./_lib/familyCompatibilityAuth');
const { authorizeCampProgram } = require('./_lib/campCompatibilityAuth');
const { authorizeStudentPlay } = require('./_lib/academyAccess');

const BUCKET = 'student_gallery';
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function text(value, max = 160) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

async function authorizeActor(event, supabase) {
  const family = await authorizeFamilyCompatibilitySession(event, supabase);
  if (family.program) {
    return {
      actor: 'family',
      program: family.program,
      sessionKind: family.sessionKind,
      claimedStudentIds: family.claimedStudentIds,
    };
  }
  const camp = await authorizeCampProgram(event, supabase);
  if (camp.program) return { actor: 'facilitator', program: camp.program };
  const student = await authorizeStudentPlay(event, supabase);
  if (student.program && student.participant) {
    return { actor: 'student', program: student.program, participant: student.participant };
  }
  return { status: 401, code: 'missing_session' };
}

async function signedItems(supabase, rows) {
  const items = [];
  for (const row of rows || []) {
    let fileUrl = row.file_url || null;
    if (row.file_path) {
      const signed = await supabase.storage.from(BUCKET).createSignedUrl(row.file_path, 60 * 10);
      if (signed?.data?.signedUrl) fileUrl = signed.data.signedUrl;
    }
    items.push({ ...row, file_url: fileUrl });
  }
  return items;
}

async function familyVisibleProgramCodes(supabase, familyProgramCode) {
  const codes = new Set([familyProgramCode]);
  const links = await supabase
    .from('student_family_links')
    .select('camp_program_code')
    .eq('family_program_code', familyProgramCode)
    .eq('parent_claimed', true);
  for (const row of links.data || []) {
    if (row.camp_program_code) codes.add(row.camp_program_code);
  }
  return [...codes];
}

async function facilitatorVisibleProgramCodes(supabase, campProgramCode) {
  const codes = new Set([campProgramCode]);
  const links = await supabase
    .from('student_family_links')
    .select('family_program_code')
    .eq('camp_program_code', campProgramCode)
    .eq('parent_claimed', true);
  for (const row of links.data || []) {
    if (row.family_program_code) codes.add(row.family_program_code);
  }
  return [...codes];
}

async function listCommunityItems(supabase) {
  return supabase
    .from('student_gallery_items')
    .select('*')
    .eq('status', 'approved')
    .eq('visibility', 'community_shared')
    .order('created_at', { ascending: false });
}

exports.handler = async (event) => {
  const id = correlationId(event);
  if (!['GET', 'POST'].includes(event.httpMethod)) return json(405, { success: false, code: 'method_not_allowed' }, id);
  const supabase = getServerSupabase();
  if (!supabase) return json(503, { success: false, code: 'configuration_error' }, id);

  let body = {};
  if (event.httpMethod === 'POST') {
    try { body = JSON.parse(event.body || '{}'); } catch {
      return json(400, { success: false, code: 'invalid_json' }, id);
    }
  }
  const action = text(body.action || new URLSearchParams(event.rawQuery || event.rawQueryString || '').get('action'), 40) || 'list';

  if (action === 'community') {
    const listed = await listCommunityItems(supabase);
    if (listed.error) return json(503, { success: false, code: 'gallery_lookup_failed' }, id);
    return json(200, { success: true, items: await signedItems(supabase, listed.data) }, id);
  }

  const actor = await authorizeActor(event, supabase);
  if (!actor.program) return json(actor.status || 401, { success: false, code: actor.code || 'missing_session' }, id);

  const programCode = actor.program.program_code;

  if (action === 'list') {
    let listed;
    if (actor.actor === 'facilitator') {
      const codes = await facilitatorVisibleProgramCodes(supabase, programCode);
      listed = await supabase
        .from('student_gallery_items')
        .select('*')
        .in('program_code', codes)
        .order('created_at', { ascending: false });
    } else if (actor.actor === 'family') {
      const codes = actor.sessionKind === 'camp_family'
        ? [programCode]
        : await familyVisibleProgramCodes(supabase, programCode);
      listed = await supabase
        .from('student_gallery_items')
        .select('*')
        .in('program_code', codes)
        .order('created_at', { ascending: false });
      if (!listed.error) {
        listed.data = (listed.data || []).filter((row) => (
          row.status === 'approved'
          || row.uploaded_by_role === 'family'
          || row.upload_source === 'family'
        ));
        if (actor.sessionKind === 'camp_family') {
          const claimedIds = Array.isArray(actor.claimedStudentIds) ? actor.claimedStudentIds : [];
          const claimed = claimedIds.length
            ? await supabase.from('participants').select('nickname, first_name').in('id', claimedIds)
            : { data: [] };
          const allowedNames = new Set(
            (claimed.data || []).flatMap((row) => [row.nickname, row.first_name])
              .map((value) => String(value || '').trim().toLowerCase())
              .filter(Boolean),
          );
          listed.data = listed.data.filter((row) => allowedNames.has(String(row.student_nickname || '').trim().toLowerCase()));
        }
      }
    } else {
      listed = await supabase
        .from('student_gallery_items')
        .select('*')
        .eq('program_code', programCode)
        .eq('status', 'approved')
        .order('created_at', { ascending: false });
    }
    if (listed.error) return json(503, { success: false, code: 'gallery_lookup_failed' }, id);
    return json(200, { success: true, items: await signedItems(supabase, listed.data) }, id);
  }

  if (action === 'upload') {
    const contentType = text(body.contentType, 80);
    const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64 : '';
    const title = text(body.title, 120);
    const nickname = text(body.studentNickname, 80);
    if (!ALLOWED_TYPES.has(contentType) || !fileBase64 || !title || !nickname) {
      return json(400, { success: false, code: 'validation_error' }, id);
    }
    const buffer = Buffer.from(fileBase64, 'base64');
    if (!buffer.length || buffer.length > 5 * 1024 * 1024) {
      return json(400, { success: false, code: 'validation_error' }, id);
    }
    const filePath = `${programCode}/${Date.now()}-${nickname.replace(/[^a-zA-Z0-9._-]/g, '-').toLowerCase()}`;
    const uploaded = await supabase.storage.from(BUCKET).upload(filePath, buffer, { contentType, upsert: false });
    if (uploaded.error) return json(503, { success: false, code: 'gallery_upload_failed' }, id);
    const inserted = await supabase.from('student_gallery_items').insert({
      title,
      student_nickname: nickname,
      program_code: programCode,
      group_name: text(body.groupName, 80),
      caption: text(body.caption, 240),
      file_path: filePath,
      file_url: null,
      status: actor.actor === 'facilitator' ? 'approved' : 'pending',
      upload_source: actor.actor === 'facilitator' ? 'dashboard' : actor.actor === 'family' ? 'family' : 'submit',
      visibility: 'program_private',
      uploaded_by_role: actor.actor === 'facilitator' ? 'facilitator' : actor.actor,
      submitter_key: text(body.submitterKey, 120) || null,
    }).select('*').single();
    if (inserted.error) return json(503, { success: false, code: 'gallery_insert_failed' }, id);
    const [item] = await signedItems(supabase, [inserted.data]);
    return json(200, { success: true, item }, id);
  }

  if (action === 'review') {
    if (actor.actor !== 'facilitator') return json(403, { success: false, code: 'gallery_review_denied' }, id);
    const itemId = text(body.id, 80);
    const status = text(body.status, 40);
    if (!itemId || !['approved', 'rejected', 'needs_changes'].includes(status)) {
      return json(400, { success: false, code: 'validation_error' }, id);
    }
    const existing = await supabase.from('student_gallery_items').select('id, program_code').eq('id', itemId).maybeSingle();
    const visibleCodes = await facilitatorVisibleProgramCodes(supabase, programCode);
    if (existing.error || !existing.data || !visibleCodes.includes(existing.data.program_code)) {
      return json(403, { success: false, code: 'gallery_review_denied' }, id);
    }
    const updated = await supabase.from('student_gallery_items').update({
      status,
      facilitator_note: text(body.facilitatorNote, 240) || null,
      reviewed_at: new Date().toISOString(),
      reviewed_by: text(body.reviewedBy, 80) || 'facilitator',
    }).eq('id', itemId).select('*').single();
    if (updated.error) return json(503, { success: false, code: 'gallery_review_failed' }, id);
    const [item] = await signedItems(supabase, [updated.data]);
    return json(200, { success: true, item }, id);
  }

  if (action === 'share') {
    if (actor.actor !== 'facilitator') return json(403, { success: false, code: 'gallery_share_denied' }, id);
    const itemId = text(body.id, 80);
    if (!itemId) return json(400, { success: false, code: 'validation_error' }, id);
    const existing = await supabase.from('student_gallery_items').select('id, program_code, status').eq('id', itemId).maybeSingle();
    const visibleCodes = await facilitatorVisibleProgramCodes(supabase, programCode);
    if (existing.error || !existing.data || !visibleCodes.includes(existing.data.program_code) || existing.data.status !== 'approved') {
      return json(403, { success: false, code: 'gallery_share_denied' }, id);
    }
    const updated = await supabase.from('student_gallery_items').update({
      visibility: 'community_shared',
    }).eq('id', itemId).select('*').single();
    if (updated.error) return json(503, { success: false, code: 'gallery_share_failed' }, id);
    const [item] = await signedItems(supabase, [updated.data]);
    return json(200, { success: true, item }, id);
  }

  return json(400, { success: false, code: 'unknown_action' }, id);
};
