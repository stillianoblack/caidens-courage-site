const crypto = require('crypto');
const { isIndependentFamily } = require('./academyMembership');
const {
  CLAIM_CODE_PATTERN,
  RATE_LIMIT_MESSAGE,
  RECOVERY_MESSAGE,
  RETURNING_MESSAGE,
  TECHNICAL_MESSAGE,
  VERIFICATION_MESSAGE,
  attemptKey,
  confirmVerification,
  consumeInvitation,
  invitationState,
  invitedGuardianEmail,
  issueVerification,
  recordAttempt,
  tooManyFailures,
} = require('./familyClaimSecurity');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function safeText(value, max = 160) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function normalizeEmail(value) {
  return safeText(value, 320).toLowerCase();
}

function normalizeName(value) {
  return safeText(value, 80).toLowerCase();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

function slugifyToken(value) {
  const slug = safeText(value, 80).toUpperCase().replace(/[^A-Z0-9]+/g, '');
  return slug || 'FAMILY';
}

function randomSuffix(length = 4) {
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes)
    .map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length])
    .join('');
}

function suggestedFamilyProgramCode(parentLastName, year = new Date().getFullYear()) {
  return `FAMILY-${slugifyToken(parentLastName)}-${year}`;
}

function namesMatchStudent(student, childFirstName, childNickname) {
  const first = normalizeName(childFirstName);
  const nick = normalizeName(childNickname) || first;
  if (!first) return false;
  const studentFirst = normalizeName(student.first_name);
  const studentNick = normalizeName(student.nickname);
  return (
    studentFirst === first ||
    studentNick === nick ||
    studentFirst === nick ||
    studentNick === first
  );
}

function publicFailure(kind) {
  if (kind === 'technical') {
    return { ok: false, status: 503, code: 'technical', message: TECHNICAL_MESSAGE };
  }
  if (kind === 'returning') {
    return { ok: false, status: 403, code: 'account_recovery_required', message: RETURNING_MESSAGE };
  }
  if (kind === 'verification') {
    return { ok: false, status: 403, code: 'verification_required', message: VERIFICATION_MESSAGE };
  }
  if (kind === 'rate_limited') {
    return { ok: false, status: 429, code: 'rate_limited', message: RATE_LIMIT_MESSAGE };
  }
  return { ok: false, status: 403, code: 'recovery_required', message: RECOVERY_MESSAGE };
}

async function authorizeCampProgramSession(event, supabase) {
  const programCode = safeText(event.headers?.['x-camp-program-code'] || event.headers?.['X-Camp-Program-Code']);
  const accessCode = safeText(event.headers?.['x-camp-access-code'] || event.headers?.['X-Camp-Access-Code']);
  if (!programCode || !accessCode) return { error: publicFailure('recovery') };

  const { data, error } = await supabase
    .from('pilot_programs')
    .select('id, program_code, program_name, program_type, family_access_code, pilot_status')
    .eq('program_code', programCode)
    .eq('family_access_code', accessCode)
    .neq('pilot_status', 'archived')
    .maybeSingle();
  if (error) return { error: publicFailure('technical') };
  if (!data || isIndependentFamily(data.program_type)) return { error: publicFailure('recovery') };
  return { program: data };
}

async function loadProgramByCode(supabase, programCode) {
  const { data, error } = await supabase
    .from('pilot_programs')
    .select('*')
    .eq('program_code', programCode)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

async function loadStudentByClaimCode(supabase, claimCode) {
  const { data, error } = await supabase
    .from('participants')
    .select('id, role, program_code, first_name, nickname, family_claim_code, family_claim_code_used_at, family_claim_code_expires_at, family_claim_code_revoked_at, family_account_id, guardian_email')
    .eq('family_claim_code', claimCode)
    .eq('role', 'student')
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

async function loadCampLink(supabase, studentId, campProgramCode) {
  const { data, error } = await supabase
    .from('student_family_links')
    .select('*')
    .eq('student_id', studentId)
    .eq('camp_program_code', campProgramCode)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

function storedParentEmail(link, student) {
  return normalizeEmail(link?.parent_email) || normalizeEmail(student?.guardian_email);
}

function familyProgramOwnedByEmail(program, email) {
  return Boolean(
    program &&
      isIndependentFamily(program.program_type) &&
      program.pilot_status !== 'archived' &&
      normalizeEmail(program.admin_email) === email,
  );
}

async function loadFamilyByAdminEmail(supabase, email) {
  const { data, error } = await supabase
    .from('pilot_programs')
    .select('*')
    .eq('program_type', 'independent_family')
    .eq('admin_email', email)
    .neq('pilot_status', 'archived')
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

async function resolveOwnedFamilyProgram(supabase, input) {
  if (input.existingFamilyProgramCode) {
    const existingClaimed = await loadProgramByCode(supabase, input.existingFamilyProgramCode);
    if (familyProgramOwnedByEmail(existingClaimed, input.parentEmail)) {
      return { program: existingClaimed, created: false };
    }
    return { error: publicFailure('recovery') };
  }

  const ownedByEmail = await loadFamilyByAdminEmail(supabase, input.parentEmail);
  if (familyProgramOwnedByEmail(ownedByEmail, input.parentEmail)) {
    return { program: ownedByEmail, created: false };
  }

  const baseCode = suggestedFamilyProgramCode(input.parentLastName);
  const existingBase = await loadProgramByCode(supabase, baseCode);
  if (existingBase) {
    if (familyProgramOwnedByEmail(existingBase, input.parentEmail)) {
      return { program: existingBase, created: false };
    }
  }

  let programCode = existingBase ? `${baseCode}-${randomSuffix(4)}` : baseCode;
  for (let attempt = 0; existingBase && attempt < 5; attempt += 1) {
    const collision = await loadProgramByCode(supabase, programCode);
    if (!collision) break;
    if (familyProgramOwnedByEmail(collision, input.parentEmail)) {
      return { program: collision, created: false };
    }
    programCode = `${baseCode}-${randomSuffix(4)}`;
  }
  const programName = `${input.parentLastName} Family`;
  const payload = {
    program_name: programName,
    program_code: programCode,
    program_type: 'independent_family',
    admin_first_name: input.parentFirstName,
    admin_email: input.parentEmail,
    estimated_students: 1,
    estimated_student_count_range: '1 child',
    account_context: 'household',
    portal_type: 'family',
    age_grade_band: 'Mixed Ages',
    age_grade_notes: null,
    feature_flags: {
      can_manage_students: false,
      can_invite_families: true,
      can_view_group_progress: false,
      can_print_modules: true,
      can_upload_homework: false,
      can_manage_certificates: false,
      can_send_notifications: false,
      can_access_facilitator_portal: false,
    },
    age_range: 'Mixed Ages',
    group_name: programName,
    family_access_code: `${programCode}-FAMILY`,
    facilitator_access_code: null,
    pricing_tier: 'independent_family',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_to_terms: true,
    agreed_at: new Date().toISOString(),
  };

  const inserted = await supabase.from('pilot_programs').insert(payload).select('*').single();
  if (!inserted.error && inserted.data) {
    return { program: inserted.data, created: true };
  }
  if (inserted.error?.code === '23505') {
    const raced = await loadProgramByCode(supabase, programCode);
    if (familyProgramOwnedByEmail(raced, input.parentEmail)) {
      return { program: raced, created: false };
    }
    const owned = await loadFamilyByAdminEmail(supabase, input.parentEmail);
    if (familyProgramOwnedByEmail(owned, input.parentEmail)) {
      return { program: owned, created: false };
    }
    return { error: publicFailure('recovery') };
  }
  throw inserted.error || new Error('family_program_insert_failed');
}

async function claimExistingLink(supabase, link, familyProgram, input) {
  const claimedAt = new Date().toISOString();
  const payload = {
    family_program_code: familyProgram.program_code,
    parent_email: input.parentEmail,
    parent_first_name: input.parentFirstName,
    parent_last_name: input.parentLastName,
    relationship: input.parentRole || 'Parent',
    parent_claimed: true,
    claimed_at: claimedAt,
  };

  const updated = await supabase
    .from('student_family_links')
    .update(payload)
    .eq('id', link.id)
    .eq('student_id', link.student_id)
    .eq('camp_program_code', link.camp_program_code)
    .eq('parent_claimed', false)
    .select('*')
    .maybeSingle();
  if (updated.error) throw updated.error;
  return updated.data || null;
}

async function insertClaimedLink(supabase, student, campProgramCode, familyProgram, input) {
  const payload = {
    student_id: student.id,
    camp_program_code: campProgramCode,
    family_program_code: familyProgram.program_code,
    parent_email: input.parentEmail,
    parent_first_name: input.parentFirstName,
    parent_last_name: input.parentLastName,
    relationship: input.parentRole || 'Parent',
    parent_claimed: true,
    claimed_at: new Date().toISOString(),
  };
  const inserted = await supabase.from('student_family_links').insert(payload).select('*').single();
  if (!inserted.error && inserted.data) return { link: inserted.data, created: true };
  if (inserted.error?.code === '23505') return { conflict: true };
  throw inserted.error || new Error('family_link_insert_failed');
}

async function markParticipantClaimed(supabase, student, familyProgram, input) {
  const { error } = await supabase
    .from('participants')
    .update({
      parent_connection_status: 'connected',
      guardian_email: input.parentEmail,
      family_account_id: familyProgram.id ?? null,
      family_claim_code_used_at: new Date().toISOString(),
    })
    .eq('id', student.id)
    .eq('program_code', student.program_code)
    .eq('role', 'student');
  if (error) throw error;
}

function successResult(familyProgram, student, extras = {}) {
  return {
    ok: true,
    status: 200,
    reused: Boolean(extras.reused),
    createdLink: Boolean(extras.createdLink),
    program: familyProgram,
    studentId: student.id,
    childDisplayName: safeText(student.nickname) || safeText(student.first_name) || 'Child',
    childFirstName: safeText(student.first_name) || safeText(student.nickname) || 'Child',
  };
}

async function revalidateAfterConflict(supabase, student, campProgram, input) {
  const link = await loadCampLink(supabase, student.id, campProgram.program_code);
  if (!link) return publicFailure('technical');
  return finalizeAuthorizedClaim(supabase, { student, campProgram, link, input, afterConflict: true });
}

async function finalizeAuthorizedClaim(supabase, { student, campProgram, link, input, afterConflict }) {
  const email = input.parentEmail;
  const storedEmail = storedParentEmail(link, student);

  if (link?.parent_claimed) {
    return publicFailure('returning');
  }

  if (storedEmail && storedEmail !== email) return publicFailure('recovery');

  if (link?.family_program_code) {
    const pendingProgram = await loadProgramByCode(supabase, link.family_program_code);
    if (pendingProgram && !familyProgramOwnedByEmail(pendingProgram, email)) {
      return publicFailure('recovery');
    }
  }

  const family = await resolveOwnedFamilyProgram(supabase, {
    parentEmail: email,
    parentFirstName: input.parentFirstName,
    parentLastName: input.parentLastName,
    existingFamilyProgramCode: safeText(link?.family_program_code) || null,
  });
  if (family.error) return family.error;

  if (!link) {
    const inserted = await insertClaimedLink(supabase, student, campProgram.program_code, family.program, input);
    if (inserted.conflict) {
      if (afterConflict) return publicFailure('technical');
      return revalidateAfterConflict(supabase, student, campProgram, input);
    }
    await markParticipantClaimed(supabase, student, family.program, input);
    return successResult(family.program, student, { createdLink: true });
  }

  const claimed = await claimExistingLink(supabase, link, family.program, input);
  if (!claimed) {
    if (afterConflict) return publicFailure('recovery');
    return revalidateAfterConflict(supabase, student, campProgram, input);
  }

  await markParticipantClaimed(supabase, student, family.program, input);
  return successResult(family.program, student, { createdLink: false });
}

async function claimAdultCampFamily(supabase, campProgram, body, extras = {}) {
  const claimCode = safeText(body?.claimCode, 40).toUpperCase();
  const parentFirstName = safeText(body?.parentFirstName, 80);
  const parentLastName = safeText(body?.parentLastName, 80);
  const parentEmail = normalizeEmail(body?.parentEmail);
  const parentRole = safeText(body?.parentRole, 40) || 'Parent';
  const childFirstName = safeText(body?.childFirstName, 80);
  const childNickname = safeText(body?.childNickname, 80);
  const verificationCode = safeText(body?.verificationCode, 16);
  const action = safeText(body?.action, 40) || (verificationCode ? 'complete_claim' : 'request_verification');
  const key = extras.attemptKey || attemptKey(extras.event || {}, claimCode);

  if (await tooManyFailures(supabase, key)) {
    return publicFailure('rate_limited');
  }

  if (!CLAIM_CODE_PATTERN.test(claimCode) || !parentFirstName || !parentLastName || !isValidEmail(parentEmail) || !childFirstName) {
    await recordAttempt(supabase, key, false);
    return publicFailure('recovery');
  }

  const student = await loadStudentByClaimCode(supabase, claimCode);
  if (!student || student.program_code !== campProgram.program_code) {
    await recordAttempt(supabase, key, false);
    return publicFailure('recovery');
  }
  if (!namesMatchStudent(student, childFirstName, childNickname)) {
    await recordAttempt(supabase, key, false);
    return publicFailure('recovery');
  }

  const state = invitationState(student);
  if (state === 'consumed') {
    await recordAttempt(supabase, key, false);
    return publicFailure('returning');
  }
  if (state !== 'active') {
    await recordAttempt(supabase, key, false);
    return publicFailure('recovery');
  }

  const link = await loadCampLink(supabase, student.id, campProgram.program_code);
  if (link?.parent_claimed) {
    await recordAttempt(supabase, key, false);
    return publicFailure('returning');
  }

  const invitedEmail = invitedGuardianEmail(link, student);
  if (!invitedEmail) {
    await recordAttempt(supabase, key, false);
    return publicFailure('recovery');
  }
  if (invitedEmail !== parentEmail) {
    await recordAttempt(supabase, key, false);
    return publicFailure('recovery');
  }

  if (action !== 'complete_claim') {
    await issueVerification(supabase, student, invitedEmail);
    return {
      ok: false,
      status: 403,
      code: 'verification_required',
      message: VERIFICATION_MESSAGE,
    };
  }

  const verified = await confirmVerification(supabase, student, invitedEmail, verificationCode);
  if (!verified) {
    await recordAttempt(supabase, key, false);
    return publicFailure('verification');
  }

  const consumed = await consumeInvitation(supabase, student, claimCode);
  if (!consumed) {
    await recordAttempt(supabase, key, false);
    return publicFailure('returning');
  }

  const result = await finalizeAuthorizedClaim(supabase, {
    student: { ...student, family_claim_code_used_at: new Date().toISOString() },
    campProgram,
    link,
    input: { parentFirstName, parentLastName, parentEmail, parentRole },
  });
  if (!result.ok) {
    const latestLink = await loadCampLink(supabase, student.id, campProgram.program_code);
    if (!latestLink?.parent_claimed) {
      await supabase
        .from('participants')
        .update({ family_claim_code_used_at: null })
        .eq('id', student.id)
        .eq('family_claim_code', claimCode);
    }
  }
  await recordAttempt(supabase, key, Boolean(result.ok));
  return result;
}

module.exports = {
  CLAIM_CODE_PATTERN,
  RECOVERY_MESSAGE,
  RETURNING_MESSAGE,
  TECHNICAL_MESSAGE,
  VERIFICATION_MESSAGE,
  authorizeCampProgramSession,
  claimAdultCampFamily,
  namesMatchStudent,
  publicFailure,
  suggestedFamilyProgramCode,
};
