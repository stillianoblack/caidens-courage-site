const crypto = require('crypto');

const RECOVERY_CODE_CONTEXT = 'caidens-courage.family-access-recovery.v1';
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_HOUR = 3;
const RESEND_COOLDOWN_MS = 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const PUBLIC_REQUEST_MESSAGE = 'If a family account matches, a verification code is on its way to that email. It expires in 10 minutes and works once.';
const PUBLIC_CODE_FAILURE = 'That code is not valid.';
const PUBLIC_VERIFIED = 'Your family email is verified. Continue to activate the Academy access included with your purchase. The next email is the purchase code.';
const PUBLIC_DELIVERY_FAILURE = 'We could not send that email. Try again in a moment.';
const SESSION_SCOPE = 'family-recovery-activation';
const SESSION_CONTEXT = 'caidens-courage.family-recovery-session.v1';
const SESSION_TTL_MS = 30 * 60 * 1000;
const SESSION_COOKIE = 'cc_family_recovery';

function normalizeEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  return email || '';
}

function normalizeFamilyName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function isIndependentFamily(programType) {
  const normalized = String(programType || '').trim().toLowerCase().replace(/\s+/g, '_');
  return normalized === 'independent_family';
}

function generateFamilyRecoveryCode() {
  return String(crypto.randomInt(0, 100_000_000)).padStart(8, '0');
}

function normalizeFamilyRecoveryCode(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length === 8 ? digits : '';
}

function hashFamilyRecoveryCode(code, env = process.env) {
  const secret = String(env?.ACADEMY_CLAIM_CODE_KEY || '');
  if (!secret) {
    const error = new Error('family_recovery_key_unavailable');
    error.reason = 'family_recovery_key_unavailable';
    throw error;
  }
  const derivedKey = crypto.createHmac('sha256', secret).update(RECOVERY_CODE_CONTEXT).digest();
  return crypto.createHmac('sha256', derivedKey).update(String(code)).digest('hex');
}

function findEligibleAccount(programs, email, familyName) {
  const wantedEmail = normalizeEmail(email);
  const wantedName = normalizeFamilyName(familyName);
  if (!wantedEmail || !wantedName) return null;
  const matches = (programs || []).filter((program) => (
    normalizeEmail(program.admin_email) === wantedEmail
    && normalizeFamilyName(program.program_name) === wantedName
    && isIndependentFamily(program.program_type)
    && program.pilot_status === 'active'
    && String(program.family_access_code || '').trim()
  ));
  if (matches.length !== 1) return null;
  const program = matches[0];
  return {
    id: program.id,
    email: normalizeEmail(program.admin_email),
    familyAccessCode: String(program.family_access_code).trim(),
  };
}

function signInUrlFor(origin) {
  return `${origin}/portal?audience=parents&return=academy-claim`;
}

function recoveryKey(env = process.env) {
  const secret = String(env?.ACADEMY_CLAIM_CODE_KEY || '');
  if (!secret) {
    const error = new Error('family_recovery_key_unavailable');
    error.reason = 'family_recovery_key_unavailable';
    throw error;
  }
  return secret;
}

function bindFamilyRecoveryEmail(email, env = process.env) {
  return crypto
    .createHmac('sha256', recoveryKey(env))
    .update(`${SESSION_CONTEXT}|email|${normalizeEmail(email)}`)
    .digest('hex');
}

function createFamilyRecoverySession({ account, now = new Date(), env = process.env } = {}) {
  const programId = String(account?.id || '').trim();
  const email = normalizeEmail(account?.email);
  if (!programId || !email) {
    const error = new Error('family_recovery_session_unavailable');
    error.reason = 'family_recovery_session_unavailable';
    throw error;
  }
  const payload = {
    programId,
    emailBinding: bindFamilyRecoveryEmail(email, env),
    scope: SESSION_SCOPE,
    exp: now.getTime() + SESSION_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', recoveryKey(env))
    .update(`${SESSION_CONTEXT}.${body}`)
    .digest('base64url');
  return `${body}.${signature}`;
}

function buildFamilyRecoveryCookie(token, { secure = true } = {}) {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function readCookieValue(cookieHeader, name) {
  const source = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : String(cookieHeader || '');
  for (const part of source.split(';')) {
    const trimmed = part.trim();
    const separator = trimmed.indexOf('=');
    if (separator <= 0) continue;
    if (trimmed.slice(0, separator) !== name) continue;
    try {
      return decodeURIComponent(trimmed.slice(separator + 1));
    } catch {
      return '';
    }
  }
  return '';
}

function readFamilyRecoveryCookie(eventOrHeader) {
  if (typeof eventOrHeader === 'string' || Array.isArray(eventOrHeader)) {
    return readCookieValue(eventOrHeader, SESSION_COOKIE);
  }
  const headers = eventOrHeader?.headers || {};
  return readCookieValue(headers.cookie || headers.Cookie || '', SESSION_COOKIE);
}

function signaturesMatch(left, right) {
  const actual = Buffer.from(String(left || ''));
  const expected = Buffer.from(String(right || ''));
  return actual.length === expected.length && actual.length > 0 && crypto.timingSafeEqual(actual, expected);
}

function readFamilyRecoverySession(token, env = process.env, now = new Date()) {
  const [body, signature] = String(token || '').split('.');
  if (!body || !signature || String(token).split('.').length !== 2) return null;
  let expected = '';
  try {
    expected = crypto
      .createHmac('sha256', recoveryKey(env))
      .update(`${SESSION_CONTEXT}.${body}`)
      .digest('base64url');
  } catch {
    return null;
  }
  if (!signaturesMatch(signature, expected)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || payload.scope !== SESSION_SCOPE || !payload.programId || !payload.emailBinding) return null;
  const expiresAt = Number(payload.exp);
  if (!Number.isFinite(expiresAt)) return null;
  if (expiresAt - now.getTime() > SESSION_TTL_MS + 60 * 1000) return null;
  if (expiresAt <= now.getTime()) return { expired: true };
  return {
    programId: String(payload.programId),
    emailBinding: String(payload.emailBinding),
    scope: SESSION_SCOPE,
    exp: expiresAt,
  };
}

function createRequestLimiter({ limit = 8, windowMs = 10 * 60 * 1000 } = {}) {
  const hits = new Map();
  return {
    allow(key, now) {
      const recent = (hits.get(key) || []).filter((time) => time > now - windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.set(key, recent);
      return true;
    },
  };
}

function createMemoryFamilyRecoveryStore() {
  const rows = [];
  const emailQueues = new Map();

  function withEmailLock(email, work) {
    const previous = emailQueues.get(email) || Promise.resolve();
    const run = previous.then(() => work(), () => work());
    emailQueues.set(email, run.then(() => undefined, () => undefined));
    return run;
  }

  function issueUnlocked({ programId, codeHash, email, now }) {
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
      id: `family-recovery-${rows.length + 1}`,
      programId,
      email,
      codeHash,
      expiresAt: new Date(now.getTime() + CODE_TTL_MS).toISOString(),
      attemptCount: 0,
      consumedAt: null,
      createdAt: now.toISOString(),
    });
    return 'issued';
  }

  return {
    rows,
    issue({ programId, codeHash, email, now }) {
      return withEmailLock(email, async () => {
        await Promise.resolve();
        return issueUnlocked({ programId, codeHash, email, now });
      });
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
    async release({ programId, codeHash, now }) {
      const row = rows
        .filter((item) => (
          item.programId === programId
          && item.codeHash === codeHash
          && item.consumedAt
          && new Date(item.expiresAt).getTime() > now.getTime()
          && item.attemptCount < MAX_ATTEMPTS
        ))
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
      if (!row) return false;
      row.consumedAt = null;
      return true;
    },
  };
}

function createSupabaseFamilyRecoveryStore(client) {
  return {
    async issue({ programId, codeHash, now }) {
      const result = await client.rpc('issue_family_access_recovery', {
        p_program_id: programId,
        p_code_hash: codeHash,
        p_now: now.toISOString(),
      });
      if (result.error || typeof result.data !== 'string') {
        const failure = new Error('family_recovery_unavailable');
        failure.reason = 'family_recovery_unavailable';
        throw failure;
      }
      return result.data;
    },
    async consume({ programId, codeHash, now }) {
      const result = await client.rpc('consume_family_access_recovery', {
        p_program_id: programId,
        p_code_hash: codeHash,
        p_now: now.toISOString(),
      });
      if (result.error || !result.data || typeof result.data !== 'object') {
        const failure = new Error('family_recovery_unavailable');
        failure.reason = 'family_recovery_unavailable';
        throw failure;
      }
      return { outcome: result.data.outcome };
    },
    async revoke({ programId, codeHash, now }) {
      const result = await client.rpc('revoke_family_access_recovery', {
        p_program_id: programId,
        p_code_hash: codeHash,
        p_now: now.toISOString(),
      });
      if (result.error) {
        const failure = new Error('family_recovery_unavailable');
        failure.reason = 'family_recovery_unavailable';
        throw failure;
      }
      return result.data === true;
    },
    async release({ programId, codeHash, now }) {
      const result = await client.rpc('release_family_access_recovery', {
        p_program_id: programId,
        p_code_hash: codeHash,
        p_now: now.toISOString(),
      });
      if (result.error) {
        const failure = new Error('family_recovery_unavailable');
        failure.reason = 'family_recovery_unavailable';
        throw failure;
      }
      return result.data === true;
    },
  };
}

const AGE_RANGES = new Set(['Ages 5–7', 'Ages 8–10', 'Ages 11–13', 'Mixed Ages']);

function familyPortalContinuation(program, session, env = process.env) {
  if (!session || session.expired || !program) return { outcome: 'absent' };
  if (String(program.id || '') !== session.programId) return { outcome: 'absent' };
  if (!isIndependentFamily(program.program_type) || program.pilot_status !== 'active') {
    return { outcome: 'absent' };
  }
  const email = normalizeEmail(program.admin_email);
  const familyAccessCode = String(program.family_access_code || '').trim();
  let binding = '';
  try {
    binding = email ? bindFamilyRecoveryEmail(email, env) : '';
  } catch {
    return { outcome: 'absent' };
  }
  if (!email || !familyAccessCode || binding !== session.emailBinding) return { outcome: 'absent' };
  const ageRange = AGE_RANGES.has(program.age_range) ? program.age_range : 'Mixed Ages';
  return {
    outcome: 'verified',
    role: 'family',
    program: {
      id: String(program.id),
      programName: String(program.program_name || '').trim(),
      programCode: String(program.program_code || '').trim(),
      programType: 'Independent Family',
      adminFirstName: String(program.admin_first_name || '').trim(),
      adminEmail: email,
      estimatedStudents: Number(program.estimated_students || 0),
      ageRange,
      groupName: String(program.group_name || program.program_name || '').trim(),
      familyAccessCode,
      facilitatorAccessCode: null,
      pricingTier: 'independent_family',
      paymentStatus: program.payment_status === 'paid' || program.payment_status === 'waived'
        ? program.payment_status
        : 'pending',
      pilotStatus: 'active',
      agreedAt: String(program.agreed_at || ''),
    },
  };
}

async function requestFamilyAccess({
  store,
  mailer,
  account,
  now = new Date(),
  code = generateFamilyRecoveryCode(),
  env = process.env,
} = {}) {
  if (!store || !mailer || !account?.id || !account.email) return { outcome: 'ignored' };
  let codeHash;
  try {
    codeHash = hashFamilyRecoveryCode(code, env);
  } catch {
    return { outcome: 'unavailable' };
  }
  let issued;
  try {
    issued = await store.issue({
      programId: account.id,
      codeHash,
      email: account.email,
      now,
    });
  } catch {
    return { outcome: 'unavailable' };
  }
  if (issued !== 'issued') return { outcome: issued === 'resend_limited' ? 'resend_limited' : 'unavailable' };
  let sent = { success: false };
  try {
    sent = await mailer.sendVerification({
      to: account.email,
      code,
      idempotencyKey: `family-access-code-${account.id}-${codeHash.slice(0, 12)}`,
    });
  } catch {
    sent = { success: false };
  }
  if (!sent?.success) {
    try {
      await store.revoke({ programId: account.id, codeHash, now });
    } catch {
      return { outcome: 'unavailable' };
    }
    return { outcome: 'email_failed' };
  }
  return { outcome: 'sent' };
}

async function confirmFamilyAccess({
  store,
  account,
  code,
  now = new Date(),
  env = process.env,
  secure = true,
  sessionFactory = createFamilyRecoverySession,
} = {}) {
  const normalized = normalizeFamilyRecoveryCode(code);
  if (!store || !account?.id || !account.email || !normalized) return { outcome: 'invalid' };
  let codeHash;
  try {
    codeHash = hashFamilyRecoveryCode(normalized, env);
  } catch {
    return { outcome: 'invalid' };
  }
  let consumed;
  try {
    consumed = await store.consume({ programId: account.id, codeHash, now });
  } catch {
    return { outcome: 'invalid' };
  }
  if (consumed?.outcome !== 'verified') return { outcome: consumed?.outcome || 'invalid' };
  let token = '';
  try {
    token = sessionFactory({ account, now, env });
  } catch {
    token = '';
  }
  if (!token || token.includes(account.familyAccessCode || '') || token.includes(normalized)) {
    try {
      await store.release({ programId: account.id, codeHash, now });
    } catch {
      return { outcome: 'email_failed' };
    }
    return { outcome: 'email_failed' };
  }
  return {
    outcome: 'verified',
    cookie: buildFamilyRecoveryCookie(token, { secure }),
  };
}

module.exports = {
  PUBLIC_CODE_FAILURE,
  PUBLIC_DELIVERY_FAILURE,
  PUBLIC_REQUEST_MESSAGE,
  PUBLIC_VERIFIED,
  SESSION_COOKIE,
  SESSION_SCOPE,
  bindFamilyRecoveryEmail,
  buildFamilyRecoveryCookie,
  confirmFamilyAccess,
  createFamilyRecoverySession,
  createMemoryFamilyRecoveryStore,
  createRequestLimiter,
  createSupabaseFamilyRecoveryStore,
  familyPortalContinuation,
  findEligibleAccount,
  generateFamilyRecoveryCode,
  hashFamilyRecoveryCode,
  normalizeEmail,
  normalizeFamilyName,
  normalizeFamilyRecoveryCode,
  readFamilyRecoveryCookie,
  readFamilyRecoverySession,
  requestFamilyAccess,
  signInUrlFor,
};
