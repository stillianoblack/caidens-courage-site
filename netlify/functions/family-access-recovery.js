const crypto = require('crypto');
const { jsonResponse } = require('./_lib/bookstoreDelivery');
const { createActivationServiceClient } = require('./_lib/activationPreviewGuard');
const {
  PUBLIC_CODE_FAILURE,
  PUBLIC_DELIVERY_FAILURE,
  PUBLIC_REQUEST_MESSAGE,
  PUBLIC_VERIFIED,
  confirmFamilyAccess,
  createRequestLimiter,
  createSupabaseFamilyRecoveryStore,
  familyPortalContinuation,
  findEligibleAccount,
  normalizeEmail,
  normalizeFamilyName,
  readFamilyRecoveryCookie,
  readFamilyRecoverySession,
  requestFamilyAccess,
} = require('./_lib/familyAccessRecovery');
const { sendFamilyAccessVerificationEmail } = require('./_lib/emailProvider');

const defaultLimiter = createRequestLimiter();

function clientAddress(event = {}) {
  const headers = event.headers || {};
  const value = headers['x-nf-client-connection-ip']
    || headers['x-forwarded-for']
    || headers['X-Forwarded-For']
    || '';
  return String(value).split(',')[0].trim() || 'unknown';
}

function acknowledged() {
  return jsonResponse(200, { message: PUBLIC_REQUEST_MESSAGE, status: 'accepted' });
}

function codeFailure() {
  return jsonResponse(200, { message: PUBLIC_CODE_FAILURE, status: 'invalid' });
}

function deliveryFailure() {
  return jsonResponse(200, { message: PUBLIC_DELIVERY_FAILURE, status: 'delivery_failed' });
}

async function loadProgramById(client, id) {
  const result = await client
    .from('pilot_programs')
    .select('id, program_name, program_code, program_type, admin_first_name, admin_email, estimated_students, age_range, group_name, family_access_code, payment_status, pilot_status, agreed_at')
    .eq('id', id)
    .maybeSingle();
  if (result.error) return undefined;
  return result.data || null;
}

async function loadPrograms(client, email) {
  const literalEmail = email.replace(/[\\%_]/g, (character) => `\\${character}`);
  const result = await client
    .from('pilot_programs')
    .select('id, program_name, program_type, admin_email, family_access_code, pilot_status')
    .ilike('admin_email', literalEmail)
    .eq('pilot_status', 'active');
  if (result.error) return null;
  return result.data || [];
}

function limitKey(email, event) {
  return crypto.createHash('sha256').update(`${email}|${clientAddress(event)}`).digest('hex');
}

async function handleFamilyAccessRecovery(event, deps = {}) {
  if (event.httpMethod !== 'POST') return jsonResponse(405, { error: 'method_not_allowed' });
  let body = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return jsonResponse(400, { error: 'invalid_json' });
  }

  const action = body.action === 'confirm'
    ? 'confirm'
    : body.action === 'session'
      ? 'session'
      : body.action === 'continue'
        ? 'continue'
        : 'request';
  const now = deps.now || new Date();
  const env = deps.env || process.env;
  if (action === 'session' || action === 'continue') {
    const session = readFamilyRecoverySession(readFamilyRecoveryCookie(event), env, now);
    if (!session || session.expired) return jsonResponse(200, { status: 'absent' });
    if (action === 'session') {
      return jsonResponse(200, { status: 'verified', message: PUBLIC_VERIFIED });
    }
    const client = deps.client || (deps.accounts ? null : createActivationServiceClient(env));
    const program = deps.accounts
      ? (deps.accounts || []).find((item) => item.id === session.programId) || null
      : client
        ? await loadProgramById(client, session.programId)
        : null;
    if (program === undefined) return jsonResponse(200, { status: 'absent' });
    const continuation = familyPortalContinuation(program, session, env);
    if (continuation.outcome !== 'verified' || continuation.role !== 'family') {
      return jsonResponse(200, { status: 'absent' });
    }
    return jsonResponse(200, {
      status: 'verified',
      role: 'family',
      program: continuation.program,
    });
  }

  const email = normalizeEmail(body.email);
  const familyName = normalizeFamilyName(body.familyName);
  if (!email || !email.includes('@') || !familyName) return jsonResponse(400, { error: 'invalid_request' });

  const limiter = deps.limiter || defaultLimiter;
  if (!limiter.allow(limitKey(email, event), now.getTime())) {
    return action === 'confirm' ? codeFailure() : acknowledged();
  }

  const client = deps.client || (deps.accounts ? null : createActivationServiceClient(env));
  const programs = deps.accounts
    ? deps.accounts
    : client
      ? await loadPrograms(client, email)
      : null;
  if (!programs) return action === 'confirm' ? codeFailure() : acknowledged();

  const account = findEligibleAccount(programs, email, familyName);
  const store = deps.store || (client ? createSupabaseFamilyRecoveryStore(client) : null);
  if (!store) return action === 'confirm' ? codeFailure() : acknowledged();
  const mailer = deps.mailer || {
    sendVerification: async (payload) => {
      if (env.LOCAL_SUPABASE_ISOLATED === 'true' && client) {
        const sink = await client.from('family_claim_email_sink').insert({
          recipient_hash: crypto.createHash('sha256').update(String(payload.to || '')).digest('hex'),
          verification_code: payload.code,
        });
        return { success: !sink.error };
      }
      return sendFamilyAccessVerificationEmail(payload);
    },
  };

  if (action === 'request') {
    const requested = await requestFamilyAccess({
      store,
      mailer,
      account,
      now,
      code: deps.code,
      env,
    });
    if (requested.outcome === 'email_failed') return deliveryFailure();
    return acknowledged();
  }

  const confirmed = await confirmFamilyAccess({
    store,
    account,
    code: body.code,
    now,
    env,
    secure: deps.secure !== false,
    sessionFactory: deps.sessionFactory,
  });
  if (confirmed.outcome === 'verified' && confirmed.cookie) {
    const response = jsonResponse(200, { message: PUBLIC_VERIFIED, status: 'verified' });
    response.headers['Set-Cookie'] = confirmed.cookie;
    return response;
  }
  if (confirmed.outcome === 'email_failed') return deliveryFailure();
  return codeFailure();
}

exports.handler = function familyAccessRecovery(event) {
  return handleFamilyAccessRecovery(event);
};
exports.handleFamilyAccessRecovery = handleFamilyAccessRecovery;
exports.PUBLIC_REQUEST_MESSAGE = PUBLIC_REQUEST_MESSAGE;
exports.PUBLIC_CODE_FAILURE = PUBLIC_CODE_FAILURE;
exports.PUBLIC_VERIFIED = PUBLIC_VERIFIED;
exports.PUBLIC_DELIVERY_FAILURE = PUBLIC_DELIVERY_FAILURE;
