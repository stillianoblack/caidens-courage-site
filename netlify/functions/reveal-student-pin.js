const { getServiceSupabase } = require('./_lib/pushSender');
const { isMissingRevealColumnError } = require('./_lib/studentPinPersistence');
const { authorizeStudentPinAccess } = require('./_lib/studentPinAuth');
const { authorizeFamilyCompatibilitySession } = require('./_lib/familyCompatibilityAuth');
const { authorizeCampProgram } = require('./_lib/campCompatibilityAuth');
const { validateClientRuntime } = require('./_lib/supabaseRuntime');
const { originIsSameHost } = require('./_lib/facilitatorSession');

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonResponse(body, status = 200) {
  return {
    statusCode: status,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }
  if (!validateClientRuntime(event)) {
    return jsonResponse({ error: 'Runtime context mismatch.' }, 503);
  }
  if (!originIsSameHost(event)) {
    return jsonResponse({ error: 'Invalid request origin.' }, 403);
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return jsonResponse({ error: 'Invalid request.' }, 400);
  }

  const participantId = String(body.participantId || '').trim();
  const requestedProgramCode = String(body.programCode || '').trim();
  if (!UUID_RE.test(participantId)) {
    console.warn('[REVEAL_STUDENT_PIN]', { reason: 'missing_participant_id', participantId });
    return jsonResponse({ error: 'Missing participant or program.' }, 400);
  }

  const supabase = getServiceSupabase();
  if (!supabase) {
    return jsonResponse({ error: 'Service unavailable.' }, 503);
  }

  const familySession = await authorizeFamilyCompatibilitySession(event, supabase);
  const campSession = familySession.program ? { program: null } : await authorizeCampProgram(event, supabase);
  if (!familySession.program && !campSession.program) {
    return jsonResponse({ error: 'You do not have access to this student PIN.' }, 401);
  }

  const { data: participantMeta, error: metaError } = await supabase
    .from('participants')
    .select('id, program_code, role, guardian_email')
    .eq('id', participantId)
    .eq('role', 'student')
    .maybeSingle();

  if (metaError || !participantMeta) {
    return jsonResponse({ error: 'Student not found.' }, 404);
  }

  const programCode = String(participantMeta.program_code || requestedProgramCode || '').trim();
  if (!programCode) {
    return jsonResponse({ error: 'Missing participant or program.' }, 400);
  }

  const authorization = await authorizeStudentPinAccess(event, supabase, participantMeta);
  if (!authorization.actor) {
    return jsonResponse({ error: 'You do not have access to this student PIN.' }, authorization.status || 403);
  }

  let { data, error } = await supabase
    .from('participants')
    .select('id, student_pin_reveal_value, student_pin_hash, student_pin_enabled')
    .eq('id', participantId)
    .eq('program_code', programCode)
    .eq('role', 'student')
    .maybeSingle();

  if (error && isMissingRevealColumnError(error.message)) {
    const fallback = await supabase
      .from('participants')
      .select('id, student_pin_hash, student_pin_enabled')
      .eq('id', participantId)
      .eq('program_code', programCode)
      .eq('role', 'student')
      .maybeSingle();

    if (fallback.error || !fallback.data) {
      return jsonResponse({ error: 'Student not found.' }, 404);
    }

    if (fallback.data.student_pin_enabled === false || !fallback.data.student_pin_hash) {
      return jsonResponse({ error: 'This student does not have an active PIN.' }, 404);
    }

    return jsonResponse(
      {
        error: 'PIN needs refresh. Generate a new PIN to restore reveal and copy.',
        needsRefresh: true,
      },
      409,
    );
  }

  if (error || !data) {
    return jsonResponse({ error: 'Student not found.' }, 404);
  }

  if (data.student_pin_enabled === false || !data.student_pin_hash) {
    return jsonResponse({ error: 'This student does not have an active PIN.' }, 404);
  }

  const pin = String(data.student_pin_reveal_value || '').trim();
  if (!pin) {
    return jsonResponse(
      {
        error: 'PIN needs refresh. Ask your facilitator to reset this student\'s PIN.',
        needsRefresh: true,
      },
      409,
    );
  }

  console.info('[SECURITY_AUDIT]', {
    event: 'pin_revealed',
    participantId,
    programCode,
    actorRole: authorization.actor,
  });

  return jsonResponse({
    success: true,
    participantId,
    programCode,
    pin,
  });
};
