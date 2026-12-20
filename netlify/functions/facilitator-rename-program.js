const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');
const { authorizeCampProgram } = require('./_lib/campCompatibilityAuth');
const { authorizeFamilyCompatibilitySession } = require('./_lib/familyCompatibilityAuth');
const { requireAdmin } = require('./_lib/adminAuth');

function text(value, max = 160) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

exports.handler = async (event) => {
  const id = correlationId(event);
  if (event.httpMethod !== 'POST') return json(405, { success: false, code: 'method_not_allowed' }, id);
  const supabase = getServerSupabase();
  if (!supabase) return json(503, { success: false, code: 'configuration_error' }, id);

  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch {
    return json(400, { success: false, code: 'invalid_json' }, id);
  }

  const oldCode = text(body.oldProgramCode, 80).toUpperCase();
  const newCode = text(body.newProgramCode, 80).toUpperCase();
  if (!oldCode || !newCode) return json(400, { success: false, code: 'validation_error' }, id);

  const camp = await authorizeCampProgram(event, supabase);
  let authorized = Boolean(camp.program && camp.program.program_code === oldCode);
  if (!authorized) {
    const family = await authorizeFamilyCompatibilitySession(event, supabase);
    const familyDisplayOnly = Boolean(
      family.program
      && family.program.program_code === oldCode
      && oldCode === newCode
      && !text(body.familyAccessCode, 80)
      && !text(body.facilitatorAccessCode, 80),
    );
    authorized = familyDisplayOnly;
  }
  if (!authorized) {
    const admin = await requireAdmin(event, supabase);
    authorized = Boolean(admin && !admin.response);
  }
  if (!authorized) return json(403, { success: false, code: 'rename_denied' }, id);

  const { data, error } = await supabase.rpc('rename_pilot_program_transaction', {
    old_program_code_input: oldCode,
    new_program_code_input: newCode,
    new_program_name_input: text(body.programName, 160) || null,
    new_group_name_input: body.groupName === undefined ? null : text(body.groupName, 160),
    new_family_access_code_input: text(body.familyAccessCode, 80) || null,
    new_facilitator_access_code_input: text(body.facilitatorAccessCode, 80) || null,
  });
  if (error) return json(503, { success: false, code: 'rename_failed', message: error.message }, id);
  return json(200, { success: true, report: data }, id);
};
