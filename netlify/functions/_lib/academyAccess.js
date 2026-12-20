const crypto = require('crypto');
const { authorizeFamilyCompatibilitySession } = require('./familyCompatibilityAuth');
const { authorizeCampProgram } = require('./campCompatibilityAuth');
const {
  gateEnabled,
  isIndependentFamily,
  resolveAcademyAccess,
} = require('./academyMembership');

const STUDENT_COOKIE = 'cc_student_play';
const STUDENT_CONTEXT = 'caidens-courage.student-play-session.v1';
const STUDENT_TTL_MS = 12 * 60 * 60 * 1000;

const PREMIUM_OPERATIONS = Object.freeze([
  'family-child-progress:write',
  'family-child-progress:summary',
  'family-child-session:launch',
  'family-child-session:student-launch',
  'portal-b4-variant',
]);

function lowerHeaders(event) {
  const headers = {};
  for (const [key, value] of Object.entries(event?.headers || {})) {
    headers[String(key).toLowerCase()] = value;
  }
  return headers;
}

function headerPresent(headers, name) {
  return String(headers[name] || '').trim().length > 0;
}

function readCookie(headers, name) {
  const source = Array.isArray(headers.cookie) ? headers.cookie.join('; ') : String(headers.cookie || '');
  for (const part of source.split(';')) {
    const trimmed = part.trim();
    const separator = trimmed.indexOf('=');
    if (separator <= 0 || trimmed.slice(0, separator) !== name) continue;
    try {
      return decodeURIComponent(trimmed.slice(separator + 1));
    } catch {
      return '';
    }
  }
  return '';
}

function studentKey(env = process.env) {
  return String(env.ACADEMY_CLAIM_CODE_KEY || '');
}

function signStudentPlay(participantId, env = process.env, now = new Date()) {
  const secret = studentKey(env);
  const id = String(participantId || '').trim();
  if (!secret || !id) return null;
  const payload = Buffer.from(JSON.stringify({
    pid: id,
    exp: now.getTime() + STUDENT_TTL_MS,
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(`${STUDENT_CONTEXT}.${payload}`).digest('base64url');
  return `${payload}.${signature}`;
}

function studentPlayCookie(token, secure = true) {
  if (!token) return null;
  const parts = [
    `${STUDENT_COOKIE}=${token}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${Math.floor(STUDENT_TTL_MS / 1000)}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function readStudentPlay(event, env = process.env, now = new Date()) {
  const token = readCookie(lowerHeaders(event), STUDENT_COOKIE);
  const secret = studentKey(env);
  if (!token || !secret) return { status: 401, code: 'missing_student_session' };
  const separator = token.lastIndexOf('.');
  if (separator <= 0) return { status: 403, code: 'invalid_student_session' };
  const payload = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const expected = crypto.createHmac('sha256', secret).update(`${STUDENT_CONTEXT}.${payload}`).digest('base64url');
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) {
    return { status: 403, code: 'invalid_student_session' };
  }
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return { status: 403, code: 'invalid_student_session' };
  }
  if (!parsed?.pid || !Number.isFinite(parsed.exp) || now.getTime() > parsed.exp) {
    return { status: 401, code: 'student_session_expired' };
  }
  return { participantId: String(parsed.pid) };
}

function mapEntitlement(row) {
  return {
    kind: row.kind,
    status: row.status,
    endsAt: row.ends_at,
    promiseSource: row.promise_source,
  };
}

async function loadAcademyDecision(client, program, env = process.env, now = new Date()) {
  if (!program?.id || !client) return { unavailable: true };
  const cutoff = env.ACADEMY_MEMBERSHIP_EXISTING_FAMILY_CUTOFF;
  let legacyComplimentary = null;
  if (isIndependentFamily(program.program_type) && cutoff) {
    const created = await client
      .from('pilot_programs')
      .select('created_at')
      .eq('id', program.id)
      .maybeSingle();
    if (created.error) return { unavailable: true };
    if (created.data?.created_at && new Date(created.data.created_at).getTime() < new Date(cutoff).getTime()) {
      legacyComplimentary = { transitionStartedAt: null };
    }
  }
  const entitlements = await client
    .from('academy_entitlements')
    .select('kind, status, ends_at, promise_source')
    .eq('family_program_id', program.id);
  if (entitlements.error) {
    if (!isIndependentFamily(program.program_type)) {
      return resolveAcademyAccess({
        now,
        gateOn: true,
        programType: program.program_type,
        entitlements: [],
        legacyComplimentary,
      });
    }
    return { unavailable: true };
  }
  return resolveAcademyAccess({
    now,
    gateOn: true,
    programType: program.program_type,
    entitlements: (entitlements.data || []).map(mapEntitlement),
    legacyComplimentary,
  });
}

async function enforcePremiumAccess(client, program, env = process.env, now = new Date()) {
  if (!gateEnabled(env)) return null;
  const decision = await loadAcademyDecision(client, program, env, now);
  if (decision.unavailable) {
    return { status: 503, code: 'academy_access_required', progressRetained: true };
  }
  if (decision.allowed) return null;
  return {
    status: 403,
    code: 'academy_access_required',
    reason: decision.reason,
    progressRetained: true,
  };
}

async function authorizeStudentPlay(event, client, env = process.env, now = new Date()) {
  const cookie = readStudentPlay(event, env, now);
  if (!cookie.participantId) return cookie;
  const participantResult = await client
    .from('participants')
    .select('id, role, program_code, first_name, nickname, grade_level, student_pin_enabled')
    .eq('id', cookie.participantId)
    .maybeSingle();
  if (participantResult.error) return { status: 503, code: 'student_lookup_failed' };
  const participant = participantResult.data;
  if (!participant || participant.role !== 'student' || participant.student_pin_enabled === false) {
    return { status: 403, code: 'invalid_student_session' };
  }
  const programResult = await client
    .from('pilot_programs')
    .select('id, program_code, program_name, program_type, group_name, pilot_status, created_at')
    .eq('program_code', participant.program_code)
    .neq('pilot_status', 'archived')
    .maybeSingle();
  if (programResult.error) return { status: 503, code: 'student_program_lookup_failed' };
  if (!programResult.data) return { status: 403, code: 'invalid_student_session' };
  return { program: programResult.data, participant, actor: 'student' };
}

async function authorizeCampAccessCode(event, client) {
  const headers = lowerHeaders(event);
  const programId = String(headers['x-camp-program-id'] || '').trim();
  const programCode = String(headers['x-camp-program-code'] || '').trim();
  const accessCode = String(headers['x-camp-access-code'] || '').trim();
  if (!accessCode) return null;
  if (!programId || !programCode) return { status: 401, code: 'missing_camp_session' };
  const result = await client
    .from('pilot_programs')
    .select('id, program_code, program_name, program_type, group_name, pilot_status')
    .eq('id', programId)
    .eq('program_code', programCode)
    .eq('facilitator_access_code', accessCode)
    .neq('pilot_status', 'archived')
    .maybeSingle();
  if (result?.error) return { status: 503, code: 'camp_program_lookup_failed' };
  if (!result?.data || isIndependentFamily(result.data.program_type)) {
    return { status: 403, code: 'invalid_camp_session' };
  }
  return { program: result.data };
}

async function authorizeAcademyActor(event, client, env = process.env, now = new Date()) {
  const headers = lowerHeaders(event);
  const normalizedEvent = { ...event, headers };
  if (headerPresent(headers, 'x-family-program-code') || headerPresent(headers, 'x-family-access-code')) {
    const family = await authorizeFamilyCompatibilitySession(normalizedEvent, client);
    if (!family.program) return { status: family.status || 401, code: 'membership_unavailable' };
    return {
      program: family.program,
      actor: 'family',
      sessionKind: family.sessionKind,
      parentEmail: family.parentEmail,
      claimedStudentIds: family.claimedStudentIds,
    };
  }
  if (
    headerPresent(headers, 'x-camp-program-id')
    || headerPresent(headers, 'x-camp-program-code')
    || headerPresent(headers, 'x-camp-access-code')
  ) {
    const codedCamp = await authorizeCampAccessCode(normalizedEvent, client);
    const camp = codedCamp || await authorizeCampProgram(normalizedEvent, client);
    if (!camp.program) return { status: camp.status || 401, code: 'membership_unavailable' };
    return { program: camp.program, actor: 'program' };
  }
  if (readCookie(headers, STUDENT_COOKIE)) {
    const student = await authorizeStudentPlay(normalizedEvent, client, env, now);
    if (!student.program) return { status: student.status || 401, code: 'membership_unavailable' };
    return { program: student.program, participant: student.participant, actor: 'student' };
  }
  return { status: 401, code: 'membership_unavailable' };
}

function publicDecision(decision, actor) {
  return {
    enforced: decision.enforced === true,
    allowed: decision.allowed === true,
    reason: decision.reason || 'membership_unavailable',
    expiresAt: decision.expiresAt || null,
    progressRetained: true,
    audience: actor || 'family',
  };
}

module.exports = {
  PREMIUM_OPERATIONS,
  STUDENT_COOKIE,
  signStudentPlay,
  studentPlayCookie,
  readStudentPlay,
  loadAcademyDecision,
  enforcePremiumAccess,
  authorizeStudentPlay,
  authorizeAcademyActor,
  publicDecision,
};
