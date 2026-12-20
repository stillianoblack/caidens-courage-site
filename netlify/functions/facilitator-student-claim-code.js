const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');
const { validateClientRuntime } = require('./_lib/supabaseRuntime');
const { readFacilitatorSession } = require('./_lib/facilitatorSession');
const { generateFamilyClaimCode } = require('./_lib/studentPinCrypto');
const { newClaimExpiry, safeText } = require('./_lib/familyClaimSecurity');

exports.handler = async (event) => {
  const correlation = correlationId(event);
  if (event.httpMethod !== 'POST') {
    return json(405, { success: false, code: 'method_not_allowed' }, correlation);
  }
  if (!validateClientRuntime(event)) {
    return json(503, { success: false, code: 'runtime_context_mismatch' }, correlation);
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    return json(503, { success: false, code: 'configuration_error' }, correlation);
  }

  let body = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return json(400, { success: false, code: 'invalid_json' }, correlation);
  }

  const session = await readFacilitatorSession(event, supabase);
  if (!session?.program?.program_code) {
    return json(403, { success: false, code: 'facilitator_session_required' }, correlation);
  }

  const participantId = safeText(body.participantId, 80);
  const action = safeText(body.action, 40) || 'reveal';
  if (!participantId) {
    return json(400, { success: false, code: 'validation_error' }, correlation);
  }

  const { data: student, error } = await supabase
    .from('participants')
    .select('id, program_code, role, family_claim_code, family_claim_code_used_at, family_claim_code_revoked_at, family_claim_code_expires_at')
    .eq('id', participantId)
    .eq('program_code', session.program.program_code)
    .eq('role', 'student')
    .maybeSingle();
  if (error) return json(503, { success: false, code: 'lookup_failed' }, correlation);
  if (!student) return json(404, { success: false, code: 'student_not_found' }, correlation);

  if (action === 'revoke') {
    const revoked = await supabase
      .from('participants')
      .update({ family_claim_code_revoked_at: new Date().toISOString() })
      .eq('id', student.id)
      .eq('program_code', session.program.program_code);
    if (revoked.error) return json(503, { success: false, code: 'revoke_failed' }, correlation);
    return json(200, { success: true, revoked: true }, correlation);
  }

  if (action === 'regenerate') {
    if (student.family_claim_code_used_at) {
      return json(403, { success: false, code: 'already_connected' }, correlation);
    }
    const code = generateFamilyClaimCode();
    const now = new Date().toISOString();
    const updated = await supabase
      .from('participants')
      .update({
        family_claim_code: code,
        family_claim_code_created_at: now,
        family_claim_code_expires_at: newClaimExpiry(),
        family_claim_code_revoked_at: null,
        family_claim_code_used_at: null,
      })
      .eq('id', student.id)
      .eq('program_code', session.program.program_code)
      .select('family_claim_code, family_claim_code_expires_at')
      .maybeSingle();
    if (updated.error || !updated.data) {
      return json(503, { success: false, code: 'regenerate_failed' }, correlation);
    }
    return json(200, {
      success: true,
      claimCode: updated.data.family_claim_code,
      expiresAt: updated.data.family_claim_code_expires_at,
    }, correlation);
  }

  if (!student.family_claim_code || student.family_claim_code_revoked_at) {
    const code = generateFamilyClaimCode();
    const now = new Date().toISOString();
    const created = await supabase
      .from('participants')
      .update({
        family_claim_code: code,
        family_claim_code_created_at: now,
        family_claim_code_expires_at: newClaimExpiry(),
        family_claim_code_revoked_at: null,
      })
      .eq('id', student.id)
      .eq('program_code', session.program.program_code)
      .select('family_claim_code, family_claim_code_expires_at')
      .maybeSingle();
    if (created.error || !created.data) {
      return json(503, { success: false, code: 'issue_failed' }, correlation);
    }
    return json(200, {
      success: true,
      claimCode: created.data.family_claim_code,
      expiresAt: created.data.family_claim_code_expires_at,
    }, correlation);
  }

  return json(200, {
    success: true,
    claimCode: student.family_claim_code,
    expiresAt: student.family_claim_code_expires_at,
    used: Boolean(student.family_claim_code_used_at),
  }, correlation);
};
