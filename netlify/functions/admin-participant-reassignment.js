const { json, requireAdmin } = require('./_lib/adminAuth');
const { writeAdminAudit } = require('./_lib/adminAudit');

const TRACKING_TABLES = [
  'participants',
  'module_results',
  'assessment_results_v2',
  'assessment_results',
  'student_gallery_items',
];

function normalizeCode(value) {
  return String(value || '').trim().toUpperCase();
}

function normalizeText(value) {
  return String(value || '').trim();
}

async function matchParticipants(supabase, input) {
  const oldCode = normalizeCode(input.oldProgramCode);
  const participantId = normalizeText(input.participantId);
  if (participantId) {
    const row = await supabase
      .from('participants')
      .select('id, program_code, role')
      .eq('id', participantId)
      .maybeSingle();
    if (row.error || !row.data || row.data.role !== 'student' || row.data.program_code !== oldCode) {
      return [];
    }
    return [row.data.id];
  }

  let query = supabase.from('participants').select('id').eq('program_code', oldCode).eq('role', 'student');
  const nickname = normalizeText(input.nickname);
  const firstName = normalizeText(input.firstName);
  if (!nickname && !firstName) return [];
  if (nickname) query = query.ilike('nickname', nickname);
  if (firstName) query = query.ilike('first_name', firstName);
  const matched = await query;
  return (matched.data || []).map((row) => row.id).filter(Boolean);
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method not allowed.' }, 'method-not-allowed');
  }
  const auth = await requireAdmin(event);
  if (auth.response) return auth.response;
  const supabase = auth.context.supabase;

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Invalid request.' }, auth.context.correlationId);
  }

  const oldCode = normalizeCode(body.oldProgramCode);
  const newCode = normalizeCode(body.newProgramCode);
  if (!oldCode || !newCode) {
    return json(400, { error: 'Old and new program codes are required.' }, auth.context.correlationId);
  }
  if (oldCode === newCode) {
    return json(400, { error: 'Old and new program codes must be different.' }, auth.context.correlationId);
  }

  const [oldProgram, newProgram] = await Promise.all([
    supabase.from('pilot_programs').select('program_code').eq('program_code', oldCode).maybeSingle(),
    supabase.from('pilot_programs').select('program_code').eq('program_code', newCode).maybeSingle(),
  ]);
  if (!oldProgram.data || !newProgram.data) {
    return json(404, { error: 'Both programs must exist before reassignment.' }, auth.context.correlationId);
  }

  const participantIds = await matchParticipants(supabase, body);
  if (!participantIds.length) {
    return json(200, {
      input: body,
      participantIds: [],
      tables: TRACKING_TABLES.map((table) => ({ table, count: 0 })),
      log: ['matched_participants: 0'],
      error: 'No matching participants found for the provided criteria.',
    }, auth.context.correlationId);
  }

  const tables = [];
  const log = [`matched_participants: ${participantIds.length}`];
  for (const table of TRACKING_TABLES) {
    let count = 0;
    if (table === 'participants') {
      const result = await supabase.from('participants').select('id', { count: 'exact', head: true }).in('id', participantIds).eq('program_code', oldCode);
      count = result.count ?? 0;
    } else if (table === 'assessment_results') {
      const result = await supabase.from('assessment_results').select('id', { count: 'exact', head: true }).eq('program_code', oldCode);
      count = result.error ? 0 : (result.count ?? 0);
    } else {
      const result = await supabase.from(table).select('id', { count: 'exact', head: true }).eq('program_code', oldCode).in('participant_id', participantIds);
      count = result.error ? 0 : (result.count ?? 0);
    }
    tables.push({ table, count });
    log.push(`${table}: ${count} row(s)`);
  }

  if (String(body.action || 'preview') === 'execute') {
    const moved = await supabase
      .from('participants')
      .update({ program_code: newCode })
      .in('id', participantIds)
      .eq('program_code', oldCode)
      .select('id');
    if (moved.error) {
      return json(500, { error: 'Participants could not be reassigned.' }, auth.context.correlationId);
    }
    for (const table of ['module_results', 'assessment_results_v2']) {
      await supabase.from(table).update({ program_code: newCode }).eq('program_code', oldCode).in('participant_id', participantIds);
    }
    await writeAdminAudit(supabase, {
      action: 'admin_participant_reassignment_execute',
      metadata: { oldProgramCode: oldCode, newProgramCode: newCode, count: participantIds.length },
    });
    return json(200, {
      input: body,
      participantIds,
      tables,
      log: [...log, `executed_new_program_code: ${newCode}`],
    }, auth.context.correlationId);
  }

  await writeAdminAudit(supabase, {
    action: 'admin_participant_reassignment_preview',
    metadata: { oldProgramCode: oldCode, newProgramCode: newCode, count: participantIds.length },
  });

  return json(200, {
    input: body,
    participantIds,
    tables,
    log: [...log, `planned_new_program_code: ${newCode}`],
  }, auth.context.correlationId);
};
