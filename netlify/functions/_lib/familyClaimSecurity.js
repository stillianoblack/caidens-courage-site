const crypto = require('crypto');

const CLAIM_CODE_PATTERN = /^CLAIM-[A-Z0-9]{4,5}-[A-Z0-9]{4,5}$/;
const CLAIM_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const VERIFICATION_TTL_MS = 10 * 60 * 1000;
const MAX_VERIFICATION_ATTEMPTS = 5;
const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const VERIFICATION_CONTEXT = 'caidens-courage.family-claim-verification.v1';

const RECOVERY_MESSAGE =
  "We couldn't securely connect your family account. Please contact your program facilitator for help.";
const RETURNING_MESSAGE =
  'This invitation has already been used. Recover your existing family account to continue.';
const VERIFICATION_MESSAGE =
  'Enter the verification code sent to the invited guardian email.';
const RATE_LIMIT_MESSAGE =
  'Too many unsuccessful attempts. Please wait and try again, or contact your program facilitator.';
const TECHNICAL_MESSAGE =
  "We couldn't complete your registration right now. Please try again later.";

function safeText(value, max = 160) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function normalizeEmail(value) {
  return safeText(value, 320).toLowerCase();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

function localIsolated(env = process.env) {
  return env.LOCAL_SUPABASE_ISOLATED === 'true';
}

function claimSecret(env = process.env) {
  const secret = String(env.FAMILY_CLAIM_CODE_KEY || env.ACADEMY_CLAIM_CODE_KEY || '').trim();
  if (secret) return secret;
  if (localIsolated(env)) return 'local-isolated-family-claim-key';
  return '';
}

function hashValue(value, env = process.env) {
  const secret = claimSecret(env);
  if (!secret) {
    const error = new Error('family_claim_key_unavailable');
    error.reason = 'family_claim_key_unavailable';
    throw error;
  }
  const derived = crypto.createHmac('sha256', secret).update(VERIFICATION_CONTEXT).digest();
  return crypto.createHmac('sha256', derived).update(String(value)).digest('hex');
}

function generateVerificationCode() {
  return String(crypto.randomInt(0, 100_000_000)).padStart(8, '0');
}

function normalizeVerificationCode(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length === 8 ? digits : '';
}

function newClaimExpiry(now = new Date()) {
  return new Date(now.getTime() + CLAIM_TTL_MS).toISOString();
}

function clientAddress(event = {}) {
  const headers = event.headers || {};
  const value = headers['x-nf-client-connection-ip']
    || headers['x-forwarded-for']
    || headers['X-Forwarded-For']
    || '';
  return String(value).split(',')[0].trim() || 'unknown';
}

function attemptKey(event, claimCode) {
  return hashValue(`${clientAddress(event)}|${safeText(claimCode, 40).toUpperCase()}`);
}

function invitationState(student, now = new Date()) {
  if (!student?.family_claim_code) return 'missing';
  if (student.family_claim_code_revoked_at) return 'revoked';
  if (student.family_claim_code_used_at) return 'consumed';
  if (student.family_claim_code_expires_at && new Date(student.family_claim_code_expires_at) <= now) {
    return 'expired';
  }
  return 'active';
}

function invitedGuardianEmail(link, student) {
  return normalizeEmail(link?.parent_email) || normalizeEmail(student?.guardian_email);
}

async function recordAttempt(supabase, key, succeeded) {
  const { error } = await supabase.from('family_claim_attempts').insert({
    attempt_key: key,
    succeeded: Boolean(succeeded),
  });
  if (error) throw error;
}

async function tooManyFailures(supabase, key, now = new Date()) {
  const since = new Date(now.getTime() - ATTEMPT_WINDOW_MS).toISOString();
  const { data, error } = await supabase
    .from('family_claim_attempts')
    .select('id')
    .eq('attempt_key', key)
    .eq('succeeded', false)
    .gte('created_at', since);
  if (error) throw error;
  return (data || []).length >= MAX_FAILED_ATTEMPTS;
}

async function issueVerification(supabase, student, email, env = process.env) {
  const code = generateVerificationCode();
  const now = new Date();
  const { error: consumeError } = await supabase
    .from('family_claim_verifications')
    .update({ consumed_at: now.toISOString() })
    .eq('participant_id', student.id)
    .is('consumed_at', null);
  if (consumeError) throw consumeError;

  const { error } = await supabase.from('family_claim_verifications').insert({
    participant_id: student.id,
    email_hash: hashValue(normalizeEmail(email), env),
    code_hash: hashValue(code, env),
    expires_at: new Date(now.getTime() + VERIFICATION_TTL_MS).toISOString(),
  });
  if (error) throw error;

  if (localIsolated(env)) {
    const sink = await supabase.from('family_claim_email_sink').insert({
      participant_id: student.id,
      recipient_hash: hashValue(normalizeEmail(email), env),
      verification_code: code,
    });
    if (sink.error) throw sink.error;
    return { delivered: true, sink: true };
  }

  const { sendFamilyAccessVerificationEmail } = require('./emailProvider');
  const sent = await sendFamilyAccessVerificationEmail({
    to: email,
    code,
    idempotencyKey: `family-claim:${student.id}:${now.toISOString()}`,
  });
  return { delivered: Boolean(sent?.success), sink: false };
}

async function confirmVerification(supabase, student, email, verificationCode, env = process.env) {
  const code = normalizeVerificationCode(verificationCode);
  if (!code) return false;

  const { data, error } = await supabase
    .from('family_claim_verifications')
    .select('id, email_hash, code_hash, expires_at, attempt_count, consumed_at')
    .eq('participant_id', student.id)
    .is('consumed_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return false;
  if (data.attempt_count >= MAX_VERIFICATION_ATTEMPTS) return false;
  if (new Date(data.expires_at) <= new Date()) return false;

  const emailMatches = data.email_hash === hashValue(normalizeEmail(email), env);
  const codeMatches = data.code_hash === hashValue(code, env);
  if (!emailMatches || !codeMatches) {
    await supabase
      .from('family_claim_verifications')
      .update({ attempt_count: data.attempt_count + 1 })
      .eq('id', data.id);
    return false;
  }

  const consumed = await supabase
    .from('family_claim_verifications')
    .update({ consumed_at: new Date().toISOString() })
    .eq('id', data.id)
    .is('consumed_at', null)
    .select('id')
    .maybeSingle();
  if (consumed.error) throw consumed.error;
  return Boolean(consumed.data?.id);
}

async function consumeInvitation(supabase, student, claimCode) {
  const rpc = await supabase.rpc('consume_family_claim_invitation', {
    p_participant_id: student.id,
    p_claim_code: claimCode,
    p_now: new Date().toISOString(),
  });
  if (!rpc.error) return Boolean(rpc.data);

  const fallback = await supabase
    .from('participants')
    .update({ family_claim_code_used_at: new Date().toISOString() })
    .eq('id', student.id)
    .eq('family_claim_code', claimCode)
    .is('family_claim_code_used_at', null)
    .is('family_claim_code_revoked_at', null)
    .or(`family_claim_code_expires_at.is.null,family_claim_code_expires_at.gt.${new Date().toISOString()}`)
    .select('id')
    .maybeSingle();
  if (fallback.error) throw fallback.error;
  return Boolean(fallback.data?.id);
}

module.exports = {
  ATTEMPT_WINDOW_MS,
  CLAIM_CODE_PATTERN,
  CLAIM_TTL_MS,
  RATE_LIMIT_MESSAGE,
  RECOVERY_MESSAGE,
  RETURNING_MESSAGE,
  TECHNICAL_MESSAGE,
  VERIFICATION_MESSAGE,
  attemptKey,
  claimSecret,
  confirmVerification,
  consumeInvitation,
  generateVerificationCode,
  hashValue,
  invitationState,
  invitedGuardianEmail,
  isValidEmail,
  issueVerification,
  localIsolated,
  newClaimExpiry,
  normalizeEmail,
  normalizeVerificationCode,
  recordAttempt,
  safeText,
  tooManyFailures,
};
