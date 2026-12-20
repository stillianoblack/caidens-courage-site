const { json, requireAdmin } = require('./_lib/adminAuth');
const { assessProgramTypeTransition, canonicalProgramType } = require('../../src/lib/programTypeTransition');

const NAME_MAX = 80;

function cleanLabel(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method not allowed.' }, 'method-not-allowed');
  }

  const auth = await requireAdmin(event);
  if (auth.response) return auth.response;
  const { correlationId, supabase } = auth.context;

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Invalid request.' }, correlationId);
  }

  const programCode = cleanLabel(body.programCode).toUpperCase();
  const displayName = cleanLabel(body.displayName);
  const groupName = cleanLabel(body.groupName);
  const nextType = canonicalProgramType(body.programType);
  if (!programCode || !displayName || displayName.length > NAME_MAX || groupName.length > NAME_MAX || !nextType) {
    return json(400, { error: 'Enter a program name and a supported program type.' }, correlationId);
  }

  const { data: current, error: lookupError } = await supabase
    .from('pilot_programs')
    .select('id, program_code, program_name, group_name, program_type, account_context, portal_type, pricing_tier, payment_status, facilitator_access_code, family_access_code')
    .eq('program_code', programCode)
    .maybeSingle();
  if (lookupError || !current?.id) {
    return json(lookupError ? 503 : 404, { error: 'Program could not be loaded.' }, correlationId);
  }

  const decision = assessProgramTypeTransition(current.program_type, nextType);
  if (!decision.allowed) {
    return json(400, {
      error: 'That program type change is not available because it changes account authorization.',
      code: decision.reason,
    }, correlationId);
  }
  if (decision.confirmationRequired && body.confirmPortalChange !== true) {
    return json(409, {
      error: 'Confirm this change. It changes the portal used by this program.',
      code: 'portal_confirmation_required',
    }, correlationId);
  }

  const payload = {
    program_name: displayName,
    group_name: groupName,
  };
  if (decision.reason !== 'unchanged') {
    payload.program_type = decision.dbType;
    payload.account_context = decision.accountContext;
    payload.portal_type = decision.portalType;
  }

  const { data: updated, error: updateError } = await supabase
    .from('pilot_programs')
    .update(payload)
    .eq('id', current.id)
    .eq('program_code', current.program_code)
    .select('id, program_code, program_name, group_name, program_type, account_context, portal_type, pricing_tier, payment_status, facilitator_access_code, family_access_code')
    .maybeSingle();
  if (updateError || !updated) {
    return json(503, { error: 'Program could not be updated.' }, correlationId);
  }
  if (
    updated.id !== current.id
    || updated.program_code !== current.program_code
    || updated.pricing_tier !== current.pricing_tier
    || updated.payment_status !== current.payment_status
    || updated.facilitator_access_code !== current.facilitator_access_code
    || updated.family_access_code !== current.family_access_code
  ) {
    return json(500, { error: 'Program identity protection stopped the update.' }, correlationId);
  }

  let auditStatus = 'not_recorded';
  const { error: auditError } = await supabase.from('integration_logs').insert({
    provider: 'academy_admin',
    event_name: 'program_type_updated',
    status: 'success',
    metadata: {
      programCode: current.program_code,
      previousType: current.program_type,
      nextType: updated.program_type,
      actor: 'super_admin',
      timestamp: new Date().toISOString(),
    },
  });
  if (!auditError) auditStatus = 'recorded';

  return json(200, {
    program: {
      id: updated.id,
      programCode: updated.program_code,
      programName: updated.program_name,
      groupName: updated.group_name,
      programType: updated.program_type,
    },
    auditStatus,
  }, correlationId);
};
