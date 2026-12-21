'use strict';

const crypto = require('crypto');
const { hasAdminSession, hasInternalSecret } = require('./crmPhase2Security');
const { authorizeFamilyCompatibilitySession, isValidEmail, normalizeEmail, safeText } = require('./familyCompatibilityAuth');
const { readFacilitatorSession } = require('./facilitatorSession');

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left || ''));
  const rightBuffer = Buffer.from(String(right || ''));
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function headerValue(event, name) {
  const headers = event?.headers || {};
  return headers[name] || headers[name.toLowerCase()] || headers[name.toUpperCase()] || '';
}

async function loadProgramByCode(supabase, programCode) {
  if (!supabase || !programCode) return null;
  const { data, error } = await supabase
    .from('pilot_programs')
    .select('id, program_code, program_type, family_access_code, facilitator_access_code, admin_email, pilot_status')
    .eq('program_code', programCode)
    .neq('pilot_status', 'archived')
    .maybeSingle();
  if (error || !data) return null;
  return data;
}

async function recipientLinkedToProgram(supabase, program, recipientEmail) {
  const email = normalizeEmail(recipientEmail);
  if (!program || !isValidEmail(email)) return false;
  if (normalizeEmail(program.admin_email) === email) return true;
  const { data, error } = await supabase
    .from('student_family_links')
    .select('id, parent_email, camp_program_code, family_program_code')
    .or(`camp_program_code.eq.${program.program_code},family_program_code.eq.${program.program_code}`);
  if (error) return false;
  return (data || []).some((row) => normalizeEmail(row.parent_email) === email);
}

async function authorizeJourneyProof(supabase, payload) {
  const programCode = safeText(payload.programCode || payload.relatedProgramId, 80);
  const familyAccessCode = safeText(payload.familyAccessCode, 80);
  const facilitatorAccessCode = safeText(payload.facilitatorAccessCode, 80);
  if (!programCode || (!familyAccessCode && !facilitatorAccessCode)) return null;
  const program = await loadProgramByCode(supabase, programCode);
  if (!program) return null;
  const familyMatch = familyAccessCode && program.family_access_code && safeEqual(familyAccessCode, program.family_access_code);
  const facilitatorMatch = facilitatorAccessCode && program.facilitator_access_code && safeEqual(facilitatorAccessCode, program.facilitator_access_code);
  if (!familyMatch && !facilitatorMatch) return null;
  return {
    actor: facilitatorMatch ? 'facilitator_proof' : 'family_proof',
    program,
    familyMatch: Boolean(familyMatch),
    facilitatorMatch: Boolean(facilitatorMatch),
  };
}

async function authorizePortalEngagement(event, payload, deps = {}) {
  if (hasAdminSession(event) || hasInternalSecret(event, deps.env || process.env)) {
    return { ok: true, actor: 'admin' };
  }

  const supabase = deps.supabase;
  if (!supabase) return { ok: false, error: 'authorization_required' };

  const family = await authorizeFamilyCompatibilitySession(event, supabase);
  if (family?.program) {
    return { ok: true, actor: 'family', program: family.program, parentEmail: family.parentEmail || null };
  }

  const facilitator = await readFacilitatorSession(event, supabase, { touch: false });
  if (facilitator?.program) {
    return { ok: true, actor: 'facilitator', program: facilitator.program };
  }

  const proof = await authorizeJourneyProof(supabase, payload);
  if (proof) return { ok: true, ...proof };

  return { ok: false, error: 'authorization_required' };
}

async function recipientAllowed(auth, payload, supabase) {
  if (!auth?.ok) return false;
  if (auth.actor === 'admin') return true;
  const recipient = normalizeEmail(payload.recipientEmail || payload.parentEmail || payload.facilitatorEmail);
  if (!recipient) return auth.actor === 'family' || auth.actor === 'facilitator';
  if (auth.actor === 'facilitator' || auth.actor === 'facilitator_proof') {
    if (auth.actor === 'facilitator') return true;
    return recipientLinkedToProgram(supabase, auth.program, recipient)
      || normalizeEmail(auth.program?.admin_email) === recipient;
  }
  if (auth.actor === 'family') {
    if (auth.parentEmail && normalizeEmail(auth.parentEmail) === recipient) return true;
    return recipientLinkedToProgram(supabase, auth.program, recipient);
  }
  if (auth.actor === 'family_proof') {
    return recipientLinkedToProgram(supabase, auth.program, recipient);
  }
  return false;
}

module.exports = {
  authorizePortalEngagement,
  headerValue,
  recipientAllowed,
};
