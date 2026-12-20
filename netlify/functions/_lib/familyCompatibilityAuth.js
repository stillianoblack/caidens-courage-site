const { validateClientRuntime } = require('./supabaseRuntime');
const { isIndependentFamily } = require('./academyMembership');

function safeText(value, max = 160) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function normalizeEmail(value) {
  return safeText(value, 320).toLowerCase();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

async function loadFamilyProgram(supabase, programCode, accessCode) {
  const { data, error } = await supabase
    .from('pilot_programs')
    .select('id, program_code, program_name, program_type, family_access_code, admin_email, admin_first_name, group_name')
    .eq('program_code', programCode)
    .eq('family_access_code', accessCode)
    .neq('pilot_status', 'archived')
    .maybeSingle();
  if (error) return { status: 503, code: 'session_lookup_failed' };
  if (!data) return { status: 403, code: 'invalid_session' };
  return { program: data };
}

async function claimedCampFamilyLinks(supabase, campProgramCode, parentEmail) {
  const email = normalizeEmail(parentEmail);
  if (!campProgramCode || !isValidEmail(email)) return { links: [] };
  const { data, error } = await supabase
    .from('student_family_links')
    .select('id, student_id, camp_program_code, family_program_code, parent_email, parent_claimed')
    .eq('camp_program_code', campProgramCode)
    .eq('parent_claimed', true);
  if (error) return { error: 'family_link_lookup_failed' };
  const links = (data || []).filter((row) => normalizeEmail(row.parent_email) === email && row.student_id);
  return { links };
}

async function authorizeFamilyCompatibilitySession(event, supabase) {
  if (!validateClientRuntime(event)) return { status: 503, code: 'runtime_context_mismatch' };
  const programCode = safeText(event.headers?.['x-family-program-code']);
  const accessCode = safeText(event.headers?.['x-family-access-code']);
  if (!programCode || !accessCode) return { status: 401, code: 'missing_session' };

  const loaded = await loadFamilyProgram(supabase, programCode, accessCode);
  if (!loaded.program) return loaded;

  if (isIndependentFamily(loaded.program.program_type)) {
    return { program: loaded.program, sessionKind: 'independent_family' };
  }

  const parentEmail = normalizeEmail(event.headers?.['x-family-parent-email']);
  if (!isValidEmail(parentEmail)) return { status: 403, code: 'invalid_session' };
  const claimed = await claimedCampFamilyLinks(supabase, loaded.program.program_code, parentEmail);
  if (claimed.error) return { status: 503, code: claimed.error };
  if (!claimed.links.length) return { status: 403, code: 'invalid_session' };
  return {
    program: loaded.program,
    sessionKind: 'camp_family',
    parentEmail,
    claimedStudentIds: claimed.links.map((row) => row.student_id),
  };
}

function participantBelongsToFamily(participant, programCode) {
  return participant?.role === 'student' && participant?.program_code === programCode;
}

async function participantAccessibleToFamily(supabase, participant, programCode, auth) {
  if (participant?.role !== 'student' || !participant?.id || !programCode) return false;
  if (auth?.sessionKind === 'camp_family') {
    const claimedIds = Array.isArray(auth.claimedStudentIds) ? auth.claimedStudentIds : [];
    if (claimedIds.includes(participant.id)) return true;
    if (!auth.parentEmail) return false;
    const claimed = await claimedCampFamilyLinks(supabase, programCode, auth.parentEmail);
    return !claimed.error && claimed.links.some((row) => row.student_id === participant.id);
  }
  if (participantBelongsToFamily(participant, programCode)) return true;

  const { data, error } = await supabase
    .from('student_family_links')
    .select('id')
    .eq('student_id', participant.id)
    .eq('family_program_code', programCode)
    .eq('parent_claimed', true)
    .maybeSingle();

  return !error && Boolean(data);
}

module.exports = {
  authorizeFamilyCompatibilitySession,
  claimedCampFamilyLinks,
  participantAccessibleToFamily,
  participantBelongsToFamily,
  isValidEmail,
  normalizeEmail,
  safeText,
};
