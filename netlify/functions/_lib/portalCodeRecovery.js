const crypto = require('crypto');

const RECOVERY_CODE_CONTEXT = 'caidens-courage.portal-code-recovery.v1';
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_HOUR = 3;
const RESEND_COOLDOWN_MS = 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const PUBLIC_REQUEST_MESSAGE = 'If a matching program exists, a verification code is on its way to the administrator email on file. It expires in 10 minutes and works once.';
const PUBLIC_CODE_FAILURE = 'That code is not valid.';

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeProgramName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function generatePortalRecoveryCode() {
  return String(crypto.randomInt(0, 100_000_000)).padStart(8, '0');
}

function normalizePortalRecoveryCode(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length === 8 ? digits : '';
}

function recoveryKey(env = process.env) {
  const secret = String(env?.ACADEMY_CLAIM_CODE_KEY || '');
  if (!secret) {
    const error = new Error('portal_recovery_key_unavailable');
    error.reason = 'portal_recovery_key_unavailable';
    throw error;
  }
  return secret;
}

function hashPortalRecoveryCode(code, env = process.env) {
  const derivedKey = crypto.createHmac('sha256', recoveryKey(env)).update(RECOVERY_CODE_CONTEXT).digest();
  return crypto.createHmac('sha256', derivedKey).update(String(code)).digest('hex');
}

function findEligibleProgram(programs, email, programName) {
  const wantedEmail = normalizeEmail(email);
  const wantedName = normalizeProgramName(programName);
  if (!wantedEmail || !wantedName) return null;
  const matches = (programs || []).filter((program) => (
    normalizeEmail(program.admin_email) === wantedEmail
    && normalizeProgramName(program.program_name) === wantedName
    && program.pilot_status === 'active'
  ));
  if (matches.length !== 1) return null;
  return matches[0];
}

function toActiveProgram(record) {
  return {
    id: record.id,
    programName: record.program_name,
    programCode: record.program_code,
    programType: record.program_type === 'independent_family' ? 'Independent Family' : record.program_type,
    adminFirstName: record.admin_first_name,
    adminEmail: record.admin_email,
    estimatedStudents: record.estimated_students,
    ageRange: record.age_range,
    groupName: record.group_name,
    familyAccessCode: record.family_access_code,
    facilitatorAccessCode: record.facilitator_access_code ?? null,
    pricingTier: record.pricing_tier,
    paymentStatus: record.payment_status,
    pilotStatus: record.pilot_status,
    agreedAt: record.agreed_at ?? '',
    createdAt: record.created_at,
  };
}

function createMemoryPortalRecoveryStore() {
  const rows = [];

  return {
    rows,
    async issue({ programId, codeHash, email, now }) {
      const recent = rows.filter((row) => (
        row.email === email
        && new Date(row.createdAt).getTime() > now.getTime() - HOUR_MS
      ));
      if (recent.length >= MAX_SENDS_PER_HOUR) return 'resend_limited';
      const latest = rows
        .filter((row) => row.programId === programId)
        .reduce((current, row) => (!current || row.createdAt > current.createdAt ? row : current), null);
      if (latest && new Date(latest.createdAt).getTime() > now.getTime() - RESEND_COOLDOWN_MS) {
        return 'resend_limited';
      }
      rows.forEach((row) => {
        if (row.programId === programId && !row.consumedAt) row.consumedAt = now.toISOString();
      });
      rows.push({
        id: `portal-recovery-${rows.length + 1}`,
        programId,
        email,
        codeHash,
        expiresAt: new Date(now.getTime() + CODE_TTL_MS).toISOString(),
        attemptCount: 0,
        consumedAt: null,
        createdAt: now.toISOString(),
      });
      return 'issued';
    },
    async consume({ programId, codeHash, now }) {
      const open = rows
        .filter((row) => row.programId === programId && !row.consumedAt)
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
      if (!open) {
        const reused = rows.some((row) => row.programId === programId && row.codeHash === codeHash && row.consumedAt);
        return { outcome: reused ? 'reused' : 'expired' };
      }
      if (new Date(open.expiresAt).getTime() <= now.getTime() || open.attemptCount >= MAX_ATTEMPTS) {
        open.consumedAt = now.toISOString();
        return { outcome: open.attemptCount >= MAX_ATTEMPTS ? 'attempts_exhausted' : 'expired' };
      }
      if (open.codeHash !== codeHash) {
        open.attemptCount += 1;
        if (open.attemptCount >= MAX_ATTEMPTS) open.consumedAt = now.toISOString();
        return { outcome: 'incorrect' };
      }
      open.consumedAt = now.toISOString();
      return { outcome: 'verified' };
    },
    async revoke({ programId, codeHash, now }) {
      const row = rows.find((item) => item.programId === programId && item.codeHash === codeHash && !item.consumedAt);
      if (!row) return false;
      row.consumedAt = now.toISOString();
      return true;
    },
  };
}

function createSupabasePortalRecoveryStore(client) {
  return {
    async issue({ programId, codeHash, now }) {
      const result = await client.rpc('issue_portal_code_recovery', {
        p_program_id: programId,
        p_code_hash: codeHash,
        p_now: now.toISOString(),
      });
      if (result.error || typeof result.data !== 'string') {
        const failure = new Error('portal_recovery_unavailable');
        failure.reason = 'portal_recovery_unavailable';
        throw failure;
      }
      return result.data;
    },
    async consume({ programId, codeHash, now }) {
      const result = await client.rpc('consume_portal_code_recovery', {
        p_program_id: programId,
        p_code_hash: codeHash,
        p_now: now.toISOString(),
      });
      if (result.error || !result.data || typeof result.data !== 'object') {
        const failure = new Error('portal_recovery_unavailable');
        failure.reason = 'portal_recovery_unavailable';
        throw failure;
      }
      return { outcome: result.data.outcome };
    },
    async revoke({ programId, codeHash, now }) {
      const result = await client.rpc('revoke_portal_code_recovery', {
        p_program_id: programId,
        p_code_hash: codeHash,
        p_now: now.toISOString(),
      });
      if (result.error) {
        const failure = new Error('portal_recovery_unavailable');
        failure.reason = 'portal_recovery_unavailable';
        throw failure;
      }
      return result.data === true;
    },
  };
}

async function requestPortalCodeRecovery({
  store,
  mailer,
  program,
  now = new Date(),
  code = generatePortalRecoveryCode(),
  env = process.env,
} = {}) {
  if (!store || !mailer || !program?.id || !program.admin_email) return { outcome: 'ignored' };
  let codeHash;
  try {
    codeHash = hashPortalRecoveryCode(code, env);
  } catch {
    return { outcome: 'unavailable' };
  }
  let issued;
  try {
    issued = await store.issue({
      programId: program.id,
      codeHash,
      email: normalizeEmail(program.admin_email),
      now,
    });
  } catch {
    return { outcome: 'unavailable' };
  }
  if (issued !== 'issued') return { outcome: issued === 'resend_limited' ? 'resend_limited' : 'unavailable' };
  let sent = { success: false };
  try {
    sent = await mailer.sendVerification({
      to: normalizeEmail(program.admin_email),
      code,
      idempotencyKey: `portal-code-recovery-${program.id}-${codeHash.slice(0, 12)}`,
    });
  } catch {
    sent = { success: false };
  }
  if (!sent?.success) {
    try {
      await store.revoke({ programId: program.id, codeHash, now });
    } catch {
      return { outcome: 'unavailable' };
    }
    return { outcome: 'email_failed' };
  }
  return { outcome: 'sent' };
}

async function confirmPortalCodeRecovery({
  store,
  program,
  code,
  now = new Date(),
  env = process.env,
} = {}) {
  const normalized = normalizePortalRecoveryCode(code);
  if (!store || !program?.id || !normalized) return { outcome: 'incorrect' };
  let codeHash;
  try {
    codeHash = hashPortalRecoveryCode(normalized, env);
  } catch {
    return { outcome: 'unavailable' };
  }
  try {
    return await store.consume({ programId: program.id, codeHash, now });
  } catch {
    return { outcome: 'unavailable' };
  }
}

module.exports = {
  PUBLIC_REQUEST_MESSAGE,
  PUBLIC_CODE_FAILURE,
  confirmPortalCodeRecovery,
  createMemoryPortalRecoveryStore,
  createSupabasePortalRecoveryStore,
  findEligibleProgram,
  generatePortalRecoveryCode,
  hashPortalRecoveryCode,
  normalizeEmail,
  normalizePortalRecoveryCode,
  normalizeProgramName,
  requestPortalCodeRecovery,
  toActiveProgram,
};
