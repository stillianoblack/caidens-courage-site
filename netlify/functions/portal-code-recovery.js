const crypto = require('crypto');
const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');
const { validateClientRuntime } = require('./_lib/supabaseRuntime');
const { originIsSameHost } = require('./_lib/facilitatorSession');
const { sendResendEmail } = require('./_lib/emailProvider');
const {
  PUBLIC_CODE_FAILURE,
  PUBLIC_REQUEST_MESSAGE,
  confirmPortalCodeRecovery,
  createSupabasePortalRecoveryStore,
  findEligibleProgram,
  normalizeEmail,
  normalizeProgramName,
  requestPortalCodeRecovery,
  toActiveProgram,
} = require('./_lib/portalCodeRecovery');

function text(value, max = 160) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function accepted(id) {
  return json(200, {
    success: true,
    status: 'accepted',
    message: PUBLIC_REQUEST_MESSAGE,
  }, id);
}

function codeFailure(id) {
  return json(200, {
    success: true,
    status: 'invalid',
    message: PUBLIC_CODE_FAILURE,
    match: null,
  }, id);
}

async function loadPrograms(client, email) {
  const result = await client
    .from('pilot_programs')
    .select('id, program_name, program_code, program_type, admin_first_name, admin_email, estimated_students, age_range, group_name, family_access_code, facilitator_access_code, pricing_tier, payment_status, pilot_status, agreed_at, created_at')
    .eq('admin_email', email)
    .eq('pilot_status', 'active');
  if (result.error) return null;
  return result.data || [];
}

function isolatedMailer(client, env) {
  return {
    sendVerification: async (payload) => {
      if (env.LOCAL_SUPABASE_ISOLATED === 'true' && client) {
        const sink = await client.from('family_claim_email_sink').insert({
          recipient_hash: crypto.createHash('sha256').update(String(payload.to || '')).digest('hex'),
          verification_code: payload.code,
        });
        return { success: !sink.error };
      }
      if (typeof sendResendEmail !== 'function') return { success: false };
      return sendResendEmail({
        to: payload.to,
        subject: 'Your program verification code',
        text: [
          'Your program verification code',
          '',
          String(payload.code || ''),
          '',
          'Enter this code on the program recovery form. It expires in 10 minutes and works once. This email does not include access codes.',
        ].join('\n'),
        html: `<p>Your program verification code</p><p><strong>${String(payload.code || '')}</strong></p><p>Enter this code on the program recovery form. It expires in 10 minutes and works once. This email does not include access codes.</p>`,
        idempotencyKey: payload.idempotencyKey,
      });
    },
  };
}

async function handlePortalCodeRecovery(event, deps = {}) {
  const id = correlationId(event);
  if (event.httpMethod !== 'POST') return json(405, { success: false, code: 'method_not_allowed' }, id);
  if (!validateClientRuntime(event) && !deps.skipRuntimeCheck) {
    return json(503, { success: false, code: 'runtime_context_mismatch' }, id);
  }
  if (!originIsSameHost(event) && !deps.skipOriginCheck) {
    return json(403, { success: false, code: 'invalid_request_origin' }, id);
  }

  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch {
    return json(400, { success: false, code: 'invalid_json' }, id);
  }

  const action = body.action === 'confirm' ? 'confirm' : 'request';
  const email = normalizeEmail(text(body.adminEmail, 320));
  const programName = normalizeProgramName(text(body.programName, 160));
  if (!email || !programName) {
    return action === 'confirm' ? codeFailure(id) : accepted(id);
  }

  const env = deps.env || process.env;
  const now = deps.now || new Date();
  const client = deps.client || (deps.programs ? null : getServerSupabase());
  const programs = deps.programs || (client ? await loadPrograms(client, email) : null);
  if (!programs) return action === 'confirm' ? codeFailure(id) : accepted(id);

  const program = findEligibleProgram(programs, email, programName);
  const store = deps.store || (client ? createSupabasePortalRecoveryStore(client) : null);
  const mailer = deps.mailer || isolatedMailer(client, env);

  if (action === 'request') {
    if (program && store) {
      await requestPortalCodeRecovery({
        store,
        mailer,
        program,
        now,
        code: deps.code,
        env,
      });
    }
    return accepted(id);
  }

  if (!program || !store) return codeFailure(id);
  const confirmed = await confirmPortalCodeRecovery({
    store,
    program,
    code: body.code,
    now,
    env,
  });
  if (confirmed.outcome !== 'verified') return codeFailure(id);

  return json(200, {
    success: true,
    status: 'verified',
    match: {
      program_name: program.program_name,
      program: toActiveProgram(program),
    },
  }, id);
}

exports.handler = async (event) => handlePortalCodeRecovery(event);
exports.handlePortalCodeRecovery = handlePortalCodeRecovery;
exports.PUBLIC_REQUEST_MESSAGE = PUBLIC_REQUEST_MESSAGE;
exports.PUBLIC_CODE_FAILURE = PUBLIC_CODE_FAILURE;
