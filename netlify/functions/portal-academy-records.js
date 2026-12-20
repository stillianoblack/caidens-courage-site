const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');
const {
  authorizeFamilyCompatibilitySession,
  participantAccessibleToFamily,
} = require('./_lib/familyCompatibilityAuth');
const { authorizeCampProgram } = require('./_lib/campCompatibilityAuth');
const { authorizeStudentPlay } = require('./_lib/academyAccess');

const PUBLIC_PARTICIPANT_COLUMNS = [
  'id',
  'nickname',
  'first_name',
  'last_name',
  'role',
  'program_code',
  'program_name',
  'group_name',
  'created_at',
  'grade_level',
  'grade_band',
  'allow_stretch_level',
  'b4_variant_key',
  'b4_variant_selected_at',
  'parent_connection_status',
  'adult_role',
  'email',
];

const SECRET_COLUMNS = new Set([
  'family_claim_code',
  'family_claim_code_created_at',
  'family_claim_code_used_at',
  'family_claim_code_expires_at',
  'family_claim_code_revoked_at',
  'guardian_email',
  'guardian_phone',
  'student_pin_hash',
  'student_pin_fingerprint',
  'student_pin_reveal_value',
  'student_pin_last_rotated_at',
]);

function text(value, max = 160) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function publicParticipant(row) {
  const result = {};
  for (const column of PUBLIC_PARTICIPANT_COLUMNS) {
    if (row && Object.prototype.hasOwnProperty.call(row, column)) result[column] = row[column];
  }
  return result;
}

function publicLink(row, includeContact) {
  return {
    id: row.id,
    student_id: row.student_id,
    camp_program_code: row.camp_program_code,
    family_program_code: row.family_program_code,
    parent_first_name: row.parent_first_name || null,
    parent_last_name: row.parent_last_name || null,
    relationship: row.relationship || null,
    parent_claimed: row.parent_claimed === true,
    claimed_at: row.claimed_at || null,
    created_at: row.created_at,
    parent_email: includeContact ? row.parent_email || null : null,
    parent_phone: includeContact ? row.parent_phone || null : null,
  };
}

async function authorizeActor(event, supabase) {
  const family = await authorizeFamilyCompatibilitySession(event, supabase);
  if (family.program) {
    return {
      actor: 'family',
      program: family.program,
      sessionKind: family.sessionKind,
      parentEmail: family.parentEmail,
      claimedStudentIds: family.claimedStudentIds,
    };
  }
  const camp = await authorizeCampProgram(event, supabase);
  if (camp.program) return { actor: 'facilitator', program: camp.program };
  const student = await authorizeStudentPlay(event, supabase);
  if (student.program && student.participant) {
    return { actor: 'student', program: student.program, participant: student.participant };
  }
  return { status: student.status || camp.status || family.status || 401, code: student.code || camp.code || family.code || 'missing_session' };
}

async function participantOwned(supabase, actor, participantId) {
  const { data, error } = await supabase
    .from('participants')
    .select(PUBLIC_PARTICIPANT_COLUMNS.join(', '))
    .eq('id', participantId)
    .maybeSingle();
  if (error) return { error: 'participant_lookup_failed' };
  if (!data) return { denied: true };
  if (actor.actor === 'student') return data.id === actor.participant.id ? { participant: data } : { denied: true };
  if (actor.actor === 'facilitator') {
    return data.program_code === actor.program.program_code ? { participant: data } : { denied: true };
  }
  if (actor.sessionKind !== 'camp_family' && data.program_code === actor.program.program_code) {
    return { participant: data };
  }
  const allowed = await participantAccessibleToFamily(supabase, data, actor.program.program_code, actor);
  return allowed ? { participant: data } : { denied: true };
}

async function listParticipants(supabase, actor) {
  if (actor.actor === 'student') return { participants: [publicParticipant(actor.participant)] };
  if (actor.actor === 'facilitator') {
    const { data, error } = await supabase
      .from('participants')
      .select(PUBLIC_PARTICIPANT_COLUMNS.join(', '))
      .eq('program_code', actor.program.program_code)
      .eq('role', 'student')
      .order('created_at', { ascending: true });
    if (error) return { error: 'participant_lookup_failed' };
    return { participants: (data || []).map(publicParticipant) };
  }
  if (actor.sessionKind === 'camp_family') {
    const ids = Array.isArray(actor.claimedStudentIds) ? actor.claimedStudentIds.filter(Boolean) : [];
    if (!ids.length) return { participants: [] };
    const linkedResult = await supabase
      .from('participants')
      .select(PUBLIC_PARTICIPANT_COLUMNS.join(', '))
      .in('id', ids)
      .eq('role', 'student');
    if (linkedResult.error) return { error: 'participant_lookup_failed' };
    return { participants: (linkedResult.data || []).map(publicParticipant) };
  }
  const links = await supabase
    .from('student_family_links')
    .select('student_id')
    .eq('family_program_code', actor.program.program_code)
    .eq('parent_claimed', true);
  if (links.error) return { error: 'family_link_lookup_failed' };
  const ids = (links.data || []).map((row) => row.student_id).filter(Boolean);
  const direct = await supabase
    .from('participants')
    .select(PUBLIC_PARTICIPANT_COLUMNS.join(', '))
    .eq('program_code', actor.program.program_code)
    .eq('role', 'student');
  if (direct.error) return { error: 'participant_lookup_failed' };
  let linked = [];
  if (ids.length) {
    const linkedResult = await supabase
      .from('participants')
      .select(PUBLIC_PARTICIPANT_COLUMNS.join(', '))
      .in('id', ids)
      .eq('role', 'student');
    if (linkedResult.error) return { error: 'participant_lookup_failed' };
    linked = linkedResult.data || [];
  }
  const byId = new Map();
  for (const row of [...(direct.data || []), ...linked]) byId.set(row.id, publicParticipant(row));
  return { participants: Array.from(byId.values()) };
}

async function listLinks(supabase, actor) {
  if (actor.actor === 'student') return { denied: true };
  const includeContact = actor.actor === 'facilitator' || actor.actor === 'family';
  let query = supabase.from('student_family_links').select('*').order('created_at', { ascending: true });
  if (actor.actor === 'facilitator') {
    query = query.eq('camp_program_code', actor.program.program_code);
  } else if (actor.sessionKind === 'camp_family') {
    query = query.eq('camp_program_code', actor.program.program_code).eq('parent_claimed', true);
  } else {
    query = query.eq('family_program_code', actor.program.program_code).eq('parent_claimed', true);
  }
  const { data, error } = await query;
  if (error) return { error: 'family_link_lookup_failed' };
  const rows = actor.sessionKind === 'camp_family'
    ? (data || []).filter((row) => (actor.claimedStudentIds || []).includes(row.student_id))
    : (data || []);
  return { links: rows.map((row) => publicLink(row, includeContact)) };
}

function writableParticipantPayload(input, programCode) {
  const payload = { program_code: programCode };
  for (const column of ['nickname', 'first_name', 'last_name', 'role', 'program_name', 'group_name', 'grade_level', 'grade_band', 'allow_stretch_level', 'adult_role', 'email', 'organization', 'child_age_range', 'email_opt_in']) {
    if (input[column] !== undefined && !SECRET_COLUMNS.has(column)) payload[column] = input[column];
  }
  if (!['student', 'adult', 'parent', 'facilitator'].includes(payload.role)) delete payload.role;
  return payload;
}

async function upsertParticipant(supabase, actor, body) {
  const requestedProgram = text(body.programCode || body.program_code, 120);
  if (requestedProgram && requestedProgram !== actor.program.program_code && actor.actor !== 'facilitator') {
    return { status: 403, code: 'program_mismatch' };
  }
  const programCode = actor.actor === 'facilitator' ? actor.program.program_code : actor.program.program_code;
  const participantId = text(body.participantId || body.id, 80);
  const payload = writableParticipantPayload(body, programCode);
  if (actor.actor === 'student') {
    if (!participantId || participantId !== actor.participant.id) {
      return { status: 403, code: 'participant_write_denied' };
    }
    const gradePayload = {};
    for (const column of ['grade_level', 'grade_band', 'allow_stretch_level']) {
      if (body[column] !== undefined) gradePayload[column] = body[column];
    }
    const { data, error } = await supabase.from('participants').update(gradePayload).eq('id', participantId).select('id').maybeSingle();
    if (error) return { status: 503, code: 'participant_update_failed' };
    return { status: 200, participantId: data?.id || participantId };
  }
  if (actor.actor === 'family' && payload.role && payload.role !== 'adult' && payload.role !== 'parent') {
    return { status: 403, code: 'participant_write_denied' };
  }
  if (participantId) {
    const owned = await participantOwned(supabase, actor, participantId);
    if (owned.error) return { status: 503, code: owned.error };
    if (!owned.participant) return { status: 403, code: 'participant_access_denied' };
    const { data, error } = await supabase.from('participants').update(payload).eq('id', participantId).select('id').maybeSingle();
    if (error) return { status: 503, code: 'participant_update_failed' };
    return { status: 200, participantId: data?.id || participantId };
  }
  if (!payload.role) payload.role = actor.actor === 'family' ? 'adult' : 'student';
  if (actor.actor === 'family') {
    const sessionEmail = String(actor.program.admin_email || '').trim().toLowerCase();
    const requestedEmail = String(payload.email || '').trim().toLowerCase();
    if (!sessionEmail || !requestedEmail || requestedEmail !== sessionEmail) {
      return { status: 403, code: 'email_not_session_owner' };
    }
  }
  const { data, error } = await supabase.from('participants').insert(payload).select('id').single();
  if (error) return { status: 503, code: 'participant_insert_failed' };
  return { status: 200, participantId: data.id };
}

async function saveAssessment(supabase, actor, body) {
  const participantId = text(body.participantId, 80);
  let owned = participantId ? await participantOwned(supabase, actor, participantId) : { participant: null };
  if (owned.error) return { status: 503, code: owned.error };
  if (participantId && !owned.participant) return { status: 403, code: 'participant_access_denied' };
  if (!owned.participant && actor.actor === 'family' && body.role === 'adult') {
    const created = await upsertParticipant(supabase, actor, {
      role: 'adult',
      first_name: body.firstName,
      email: body.email,
      adult_role: body.adultRole,
    });
    if (created.status !== 200) return created;
    owned = { participant: { id: created.participantId, program_code: actor.program.program_code, role: 'adult' } };
  }
  if (!owned.participant) return { status: 403, code: 'participant_required' };
  const programCode = owned.participant.program_code;
  const assessment = body.assessment && typeof body.assessment === 'object' ? body.assessment : {};
  const feelingsScore = Number(assessment.feelings_score ?? assessment.feelingsScore ?? assessment.confidence_score ?? assessment.confidenceScore);
  const readingScore = Number(assessment.reading_score ?? assessment.readingScore);
  const focusScore = Number(assessment.focus_moves_score ?? assessment.focusMovesScore ?? assessment.focus_score ?? assessment.focusScore);
  const computedTotal = [feelingsScore, readingScore, focusScore].every(Number.isFinite)
    ? feelingsScore + readingScore + focusScore
    : Number(assessment.total_score ?? assessment.totalScore);
  const legacy = {
    student_id: owned.participant.id,
    role: owned.participant.role || body.role || 'adult',
    program_code: programCode,
    assessment_type: text(assessment.assessment_type || assessment.assessmentType, 80),
    first_name: text(assessment.first_name || body.firstName, 80) || null,
    email: text(assessment.email || body.email, 320) || null,
    nickname: text(assessment.nickname, 80) || null,
    feelings_score: Number.isFinite(feelingsScore) ? feelingsScore : null,
    reading_score: Number.isFinite(readingScore) ? readingScore : null,
    focus_moves_score: Number.isFinite(focusScore) ? focusScore : null,
    total_score: computedTotal,
    total_questions: Number(assessment.total_questions ?? assessment.totalQuestions ?? assessment.max_score ?? assessment.maxScore) || null,
    understanding_score: Number(assessment.understanding_score ?? assessment.understandingScore) || null,
    support_score: Number(assessment.support_score ?? assessment.supportScore) || null,
    completed_at: text(assessment.completed_at || assessment.completedAt, 40) || new Date().toISOString(),
  };
  if (!legacy.assessment_type || !Number.isFinite(legacy.total_score)) {
    return { status: 400, code: 'validation_error' };
  }
  // Append-only: retakes insert a new historical row and never update prior results.
  const legacyInsert = await supabase.from('assessment_results').insert(legacy).select('id').single();
  const v2Insert = await supabase.from('assessment_results_v2').insert({
    participant_id: owned.participant.id,
    role: legacy.role,
    program_code: programCode,
    assessment_type: legacy.assessment_type,
    reading_score: legacy.reading_score,
    focus_score: legacy.focus_moves_score,
    confidence_score: legacy.feelings_score,
    understanding_score: legacy.understanding_score,
    support_score: legacy.support_score,
    total_score: legacy.total_score,
    max_score: Number(assessment.max_score ?? assessment.maxScore) || legacy.total_questions,
    percent_score: Number(assessment.percent_score ?? assessment.percentScore) || null,
    answers_json: assessment.answers_json || assessment.answersJson || null,
    completed_at: legacy.completed_at,
  }).select('id').maybeSingle();
  if (legacyInsert.error && v2Insert.error) return { status: 503, code: 'assessment_save_failed' };
  return {
    status: 200,
    participantId: owned.participant.id,
    legacyId: legacyInsert.data?.id || null,
    v2Id: v2Insert.data?.id || null,
    v2Saved: !v2Insert.error,
  };
}

async function listAssessments(supabase, actor) {
  const roster = await listParticipants(supabase, actor);
  if (roster.error) return roster;
  const ids = (roster.participants || []).map((row) => row.id).filter(Boolean);
  if (actor.actor === 'family') {
    const adults = await supabase
      .from('participants')
      .select('id')
      .eq('program_code', actor.program.program_code)
      .in('role', ['adult', 'parent']);
    if (!adults.error) {
      for (const row of adults.data || []) ids.push(row.id);
    }
  }
  if (!ids.length) return { results: [], legacy: [] };
  const v2 = await supabase
    .from('assessment_results_v2')
    .select('*')
    .in('participant_id', ids)
    .order('completed_at', { ascending: false });
  const legacy = await supabase
    .from('assessment_results')
    .select('*')
    .in('student_id', ids)
    .order('completed_at', { ascending: false });
  if (v2.error && legacy.error) return { error: 'assessment_lookup_failed' };
  return { results: v2.data || [], legacy: legacy.data || [] };
}

exports.handler = async (event) => {
  const id = correlationId(event);
  if (!['GET', 'POST'].includes(event.httpMethod)) return json(405, { success: false, code: 'method_not_allowed' }, id);
  const supabase = getServerSupabase();
  if (!supabase) return json(503, { success: false, code: 'configuration_error' }, id);
  const actor = await authorizeActor(event, supabase);
  if (!actor.program) return json(actor.status || 401, { success: false, code: actor.code || 'missing_session' }, id);

  let body = {};
  if (event.httpMethod === 'POST') {
    try { body = JSON.parse(event.body || '{}'); } catch { return json(400, { success: false, code: 'invalid_json' }, id); }
  }
  const action = text(body.action || new URLSearchParams(event.rawQuery || '').get('action'), 40) || 'roster';

  if (action === 'roster') {
    const result = await listParticipants(supabase, actor);
    if (result.error) return json(503, { success: false, code: result.error }, id);
    return json(200, { success: true, participants: result.participants }, id);
  }
  if (action === 'links') {
    const result = await listLinks(supabase, actor);
    if (result.denied) return json(403, { success: false, code: 'family_link_denied' }, id);
    if (result.error) return json(503, { success: false, code: result.error }, id);
    return json(200, { success: true, links: result.links }, id);
  }
  if (action === 'participants_by_ids') {
    const ids = Array.isArray(body.participantIds) ? body.participantIds.map((value) => text(value, 80)).filter(Boolean).slice(0, 100) : [];
    const participants = [];
    for (const participantId of ids) {
      const owned = await participantOwned(supabase, actor, participantId);
      if (owned.participant) participants.push(publicParticipant(owned.participant));
    }
    return json(200, { success: true, participants }, id);
  }
  if (action === 'upsert_participant') {
    const result = await upsertParticipant(supabase, actor, body);
    return json(result.status, { success: result.status === 200, code: result.code, participantId: result.participantId }, id);
  }
  if (action === 'save_assessment') {
    const result = await saveAssessment(supabase, actor, body);
    return json(result.status, { success: result.status === 200, ...result }, id);
  }
  if (action === 'list_assessments') {
    const result = await listAssessments(supabase, actor);
    if (result.error) return json(503, { success: false, code: result.error }, id);
    return json(200, { success: true, results: result.results, legacy: result.legacy }, id);
  }
  if (action === 'access_fields') {
    const ids = Array.isArray(body.participantIds) ? body.participantIds.map((value) => text(value, 80)).filter(Boolean).slice(0, 100) : [];
    const accessFields = [];
    for (const participantId of ids) {
      const owned = await participantOwned(supabase, actor, participantId);
      if (!owned.participant) continue;
      const secret = await supabase
        .from('participants')
        .select('id, student_pin_enabled, parent_connection_status, student_pin_hash, student_pin_fingerprint, student_pin_last_rotated_at')
        .eq('id', participantId)
        .maybeSingle();
      if (secret.error || !secret.data) continue;
      accessFields.push({
        id: secret.data.id,
        student_pin_enabled: secret.data.student_pin_enabled !== false,
        parent_connection_status: secret.data.parent_connection_status || 'unclaimed',
        hasPin: Boolean(secret.data.student_pin_hash || secret.data.student_pin_fingerprint),
        pinLastRotatedAt: secret.data.student_pin_last_rotated_at || null,
      });
    }
    return json(200, { success: true, accessFields }, id);
  }
  if (action === 'save_module_result') {
    const participantId = text(body.participantId, 80);
    const owned = participantId ? await participantOwned(supabase, actor, participantId) : { participant: null };
    if (owned.error) return json(503, { success: false, code: owned.error }, id);
    if (!owned.participant) return json(403, { success: false, code: 'participant_access_denied' }, id);
    const moduleId = text(body.moduleId || body.module_id, 120);
    const moduleTitle = text(body.moduleTitle || body.module_title, 200);
    const character = text(body.character, 80);
    const score = Number(body.score);
    const maxScore = Number(body.maxScore ?? body.max_score);
    if (!moduleId || !moduleTitle || !character || !Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore < 1) {
      return json(400, { success: false, code: 'validation_error' }, id);
    }
    const inserted = await supabase.from('module_results').insert({
      participant_id: owned.participant.id,
      role: owned.participant.role || 'student',
      program_code: owned.participant.program_code,
      group_name: owned.participant.group_name || null,
      module_id: moduleId,
      module_title: moduleTitle,
      character,
      skill_area: text(body.skillArea || body.skill_area, 120) || null,
      score,
      max_score: maxScore,
      percent_score: Math.round((score / maxScore) * 10000) / 100,
      time_spent_seconds: Number.isFinite(Number(body.timeSpentSeconds ?? body.time_spent_seconds))
        ? Number(body.timeSpentSeconds ?? body.time_spent_seconds)
        : null,
      attempt_number: Number(body.attemptNumber ?? body.attempt_number) || 1,
      answers_json: body.answersJson || body.answers_json || { participant_id: owned.participant.id },
      completed_at: text(body.completedAt || body.completed_at, 40) || new Date().toISOString(),
    }).select('id').single();
    if (inserted.error || !inserted.data?.id) return json(503, { success: false, code: 'module_result_save_failed' }, id);
    return json(200, { success: true, recordId: inserted.data.id }, id);
  }
  if (action === 'list_module_results') {
    const roster = await listParticipants(supabase, actor);
    if (roster.error) return json(503, { success: false, code: roster.error }, id);
    const ids = (roster.participants || []).map((row) => row.id).filter(Boolean);
    if (!ids.length) return json(200, { success: true, results: [] }, id);
    const listed = await supabase
      .from('module_results')
      .select('*')
      .in('participant_id', ids)
      .order('completed_at', { ascending: false });
    if (listed.error) return json(503, { success: false, code: 'module_result_lookup_failed' }, id);
    return json(200, { success: true, results: listed.data || [] }, id);
  }
  if (action === 'save_question_attempts') {
    const participantId = text(body.participantId, 80);
    const owned = participantId ? await participantOwned(supabase, actor, participantId) : { participant: null };
    if (owned.error) return json(503, { success: false, code: owned.error }, id);
    if (!owned.participant) return json(403, { success: false, code: 'participant_access_denied' }, id);
    const rows = Array.isArray(body.attempts) ? body.attempts.slice(0, 50) : [];
    if (!rows.length) return json(200, { success: true, count: 0 }, id);
    const insertRows = rows.map((attempt) => ({
      participant_id: owned.participant.id,
      program_code: owned.participant.program_code,
      week_number: Number.isInteger(attempt.week_number) ? attempt.week_number : null,
      mission_id: text(attempt.mission_id, 120),
      character: text(attempt.character, 80) || null,
      question_id: text(attempt.question_id, 160),
      grade_level: text(attempt.grade_level, 40) || null,
      grade_band: text(attempt.grade_band, 40) || null,
      content_version: text(attempt.content_version, 80) || null,
      selected_answer: text(attempt.selected_answer, 500) || null,
      correct_answer: text(attempt.correct_answer, 500) || null,
      first_selected_answer: text(attempt.first_selected_answer, 500) || null,
      is_correct_first_try: attempt.is_correct_first_try === true,
      is_correct_final: attempt.is_correct_final === true,
      attempt_count: Number(attempt.attempt_count) || 1,
      used_hint: attempt.used_hint === true,
      attempt_type: text(attempt.attempt_type, 40) || 'initial',
      attempt_scope: text(attempt.attempt_scope, 40) || null,
      is_replay: attempt.is_replay === true,
      completed_at: text(attempt.completed_at, 40) || new Date().toISOString(),
      module_id: text(attempt.module_id, 120) || null,
    }));
    if (insertRows.some((row) => !row.mission_id || !row.question_id)) {
      return json(400, { success: false, code: 'validation_error' }, id);
    }
    const inserted = await supabase.from('question_attempts').insert(insertRows);
    if (inserted.error) return json(503, { success: false, code: 'attempt_save_failed' }, id);
    return json(200, { success: true, count: insertRows.length }, id);
  }
  if (action === 'adults') {
    if (actor.actor === 'student') return json(403, { success: false, code: 'participant_access_denied' }, id);
    const { data, error } = await supabase
      .from('participants')
      .select(PUBLIC_PARTICIPANT_COLUMNS.join(', '))
      .eq('program_code', actor.program.program_code)
      .in('role', ['adult', 'parent', 'facilitator']);
    if (error) return json(503, { success: false, code: 'participant_lookup_failed' }, id);
    return json(200, { success: true, participants: (data || []).map(publicParticipant) }, id);
  }
  return json(400, { success: false, code: 'unknown_action' }, id);
};
