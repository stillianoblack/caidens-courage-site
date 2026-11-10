const crypto = require('crypto');
const { hashClaimCode } = require('./academyMembership');

const PURCHASE_CODE_CONTEXT = 'caidens-courage.academy-purchase-code.v1';
const { recoveredClaimLocked } = require('./activationPreviewGuard');
const {
  buildAcademyHandoffCookie,
  createHandoffSecret,
} = require('./academyBundleActivation');

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_HOUR = 3;
const RESEND_COOLDOWN_MS = 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const PUBLIC_SEND_MESSAGE = 'If an eligible purchase matches this request, a verification code is emailed to that purchase email.';
const PUBLIC_CODE_FAILURE = 'That code is not valid.';

function unavailable(reason = 'verification_unavailable') {
  const failure = new Error(reason);
  failure.status = 503;
  failure.reason = reason;
  return failure;
}

function generatePurchaseCode() {
  return String(crypto.randomInt(0, 100_000_000)).padStart(8, '0');
}

function hashPurchaseCode(code, env = process.env) {
  const secret = String(env?.ACADEMY_CLAIM_CODE_KEY || '');
  if (!secret) {
    const error = new Error('purchase_code_key_unavailable');
    error.reason = 'purchase_code_key_unavailable';
    throw error;
  }
  const derivedKey = crypto.createHmac('sha256', secret).update(PURCHASE_CODE_CONTEXT).digest();
  return crypto.createHmac('sha256', derivedKey).update(String(code)).digest('hex');
}

function normalizePurchaseCode(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length === 8 ? digits : '';
}

function createMemoryPurchaseStore() {
  const rows = [];
  const emailQueues = new Map();

  function withEmailLock(email, work) {
    const previous = emailQueues.get(email) || Promise.resolve();
    const run = previous.then(() => work(), () => work());
    emailQueues.set(email, run.then(() => undefined, () => undefined));
    return run;
  }

  function issueUnlocked({ claimId, codeHash, email, now }) {
    const recent = rows.filter((row) => (
      row.email === email
      && new Date(row.createdAt).getTime() > now.getTime() - HOUR_MS
    ));
    if (recent.length >= MAX_SENDS_PER_HOUR) return 'resend_limited';
    const latest = rows
      .filter((row) => row.claimId === claimId)
      .reduce((current, row) => (!current || row.createdAt > current.createdAt ? row : current), null);
    if (latest && new Date(latest.createdAt).getTime() > now.getTime() - RESEND_COOLDOWN_MS) {
      return 'resend_limited';
    }
    rows.forEach((row) => {
      if (row.claimId === claimId && !row.consumedAt) row.consumedAt = now.toISOString();
    });
    rows.push({
      id: `purchase-code-${rows.length + 1}`,
      claimId,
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
    issue({ claimId, codeHash, email, now }) {
      return withEmailLock(email, async () => {
        await Promise.resolve();
        return issueUnlocked({ claimId, codeHash, email, now });
      });
    },
    async consume({ claimId, codeHash, now }) {
      const open = rows
        .filter((row) => row.claimId === claimId && !row.consumedAt)
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
      if (!open) {
        const reused = rows.some((row) => row.claimId === claimId && row.codeHash === codeHash && row.consumedAt);
        return { outcome: reused ? 'reused' : 'expired' };
      }
      if (new Date(open.expiresAt).getTime() <= now.getTime()) {
        open.consumedAt = now.toISOString();
        return { outcome: 'expired' };
      }
      if (open.attemptCount >= MAX_ATTEMPTS) {
        open.consumedAt = now.toISOString();
        return { outcome: 'attempts_exhausted' };
      }
      if (open.codeHash !== codeHash) {
        open.attemptCount += 1;
        if (open.attemptCount >= MAX_ATTEMPTS) open.consumedAt = now.toISOString();
        return { outcome: 'incorrect' };
      }
      open.consumedAt = now.toISOString();
      return { outcome: 'verified' };
    },
    async revoke({ claimId, codeHash, now }) {
      const row = rows.find((item) => item.claimId === claimId && item.codeHash === codeHash && !item.consumedAt);
      if (!row) return false;
      row.consumedAt = now.toISOString();
      return true;
    },
  };
}

function createSupabasePurchaseStore(client) {
  return {
    async issue({ claimId, codeHash, now }) {
      const result = await client.rpc('issue_academy_purchase_code', {
        p_claim_id: claimId,
        p_code_hash: codeHash,
        p_now: now.toISOString(),
      });
      if (result.error || typeof result.data !== 'string') throw unavailable();
      return result.data;
    },
    async consume({ claimId, codeHash, now }) {
      const result = await client.rpc('consume_academy_purchase_code', {
        p_claim_id: claimId,
        p_code_hash: codeHash,
        p_now: now.toISOString(),
      });
      if (result.error || !result.data || typeof result.data !== 'object') throw unavailable();
      return { outcome: result.data.outcome };
    },
    async revoke({ claimId, codeHash, now }) {
      const result = await client.rpc('revoke_academy_purchase_code', {
        p_claim_id: claimId,
        p_code_hash: codeHash,
        p_now: now.toISOString(),
      });
      if (result.error) throw unavailable();
      return result.data === true;
    },
  };
}

async function sendPurchaseCode({
  store,
  mailer,
  claim,
  email,
  now = new Date(),
  code = generatePurchaseCode(),
  env = process.env,
} = {}) {
  if (!store || !mailer || !claim?.id || !email) return { outcome: 'unavailable' };
  if (recoveredClaimLocked(claim, env) || claim.activated_at) return { outcome: 'unavailable' };
  let codeHash;
  try {
    codeHash = hashPurchaseCode(code, env);
  } catch {
    return { outcome: 'unavailable' };
  }
  let issued;
  try {
    issued = await store.issue({ claimId: claim.id, codeHash, email, now });
  } catch {
    return { outcome: 'unavailable' };
  }
  if (issued !== 'issued') return { outcome: issued === 'resend_limited' ? 'resend_limited' : 'unavailable' };
  let sent = { success: false };
  try {
    sent = await mailer.send({
      to: email,
      code,
      days: claim.duration_days,
      productTitle: claim.productTitle,
      idempotencyKey: `academy-purchase-code-${claim.id}-${codeHash.slice(0, 12)}`,
    });
  } catch {
    sent = { success: false };
  }
  if (!sent?.success) {
    try {
      await store.revoke({ claimId: claim.id, codeHash, now });
    } catch {
      return { outcome: 'unavailable' };
    }
    return { outcome: 'email_failed' };
  }
  return { outcome: 'sent' };
}

async function confirmPurchaseCode({
  store,
  bundleStore,
  claim,
  code,
  now = new Date(),
  secret = createHandoffSecret(),
  env = process.env,
  secure = true,
} = {}) {
  const normalized = normalizePurchaseCode(code);
  if (!store || !bundleStore || !claim?.id || !normalized) return { outcome: 'invalid' };
  if (recoveredClaimLocked(claim, env) || claim.activated_at) return { outcome: 'invalid' };
  let codeHash;
  try {
    codeHash = hashPurchaseCode(normalized, env);
  } catch {
    return { outcome: 'invalid' };
  }
  let consumed;
  try {
    consumed = await store.consume({
      claimId: claim.id,
      codeHash,
      now,
    });
  } catch {
    return { outcome: 'invalid' };
  }
  if (consumed?.outcome !== 'verified') return { outcome: consumed?.outcome || 'invalid' };
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();
  try {
    await bundleStore.insertActivationToken({
      claimId: claim.id,
      tokenHash: hashClaimCode(secret),
      expiresAt,
    });
  } catch {
    return { outcome: 'invalid' };
  }
  return {
    outcome: 'verified',
    days: Number(claim.duration_days),
    productKey: claim.product_key,
    cookie: buildAcademyHandoffCookie(secret, { secure }),
  };
}

module.exports = {
  CODE_TTL_MS,
  MAX_ATTEMPTS,
  MAX_SENDS_PER_HOUR,
  PUBLIC_CODE_FAILURE,
  PUBLIC_SEND_MESSAGE,
  RESEND_COOLDOWN_MS,
  confirmPurchaseCode,
  createMemoryPurchaseStore,
  createSupabasePurchaseStore,
  generatePurchaseCode,
  hashPurchaseCode,
  normalizePurchaseCode,
  sendPurchaseCode,
};
