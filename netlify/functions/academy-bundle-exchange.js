const { jsonResponse } = require('./_lib/bookstoreDelivery');
const { createActivationServiceClient } = require('./_lib/activationPreviewGuard');
const { createSupabaseBundleStore } = require('./_lib/academyBundleStore');
const {
  cookieHeaderFrom,
  publicActivationBody,
  readAcademyHandoff,
  readBundleHandoff,
} = require('./_lib/academyBundleActivation');
const { readFamilyRecoveryCookie, readFamilyRecoverySession } = require('./_lib/familyAccessRecovery');

function responseFor(result, familyVerified = false) {
  const body = publicActivationBody(result);
  body.familyVerified = familyVerified === true;
  const response = jsonResponse(result?.status || 503, body);
  if (result?.cookie) {
    response.headers['Set-Cookie'] = result.cookie;
  }
  return response;
}

function familyVerifiedFrom(event, deps) {
  const now = deps.now || new Date();
  const session = readFamilyRecoverySession(
    deps.recoveryToken || readFamilyRecoveryCookie(cookieHeaderFrom(event)),
    deps.env,
    now,
  );
  return Boolean(session && !session.expired);
}

async function handleBundleExchange(event, deps = {}) {
  if (event.httpMethod !== 'POST') return jsonResponse(405, { error: 'method_not_allowed' });
  try {
    if (event.body) JSON.parse(event.body);
  } catch {
    return jsonResponse(400, { error: 'invalid_json' });
  }

  const familyVerified = familyVerifiedFrom(event, deps);
  const client = deps.store ? null : createActivationServiceClient(deps.env);
  const store = deps.store || (client ? createSupabaseBundleStore(client) : null);
  if (!store) return jsonResponse(503, { error: 'claim_not_configured', granted: false, familyVerified });

  try {
    const result = await readBundleHandoff({
      store,
      handoffSecret: readAcademyHandoff(cookieHeaderFrom(event)),
      now: deps.now,
    });
    return responseFor(result, familyVerified);
  } catch (error) {
    return jsonResponse(error.status || 503, {
      error: error.reason || 'claim_unavailable',
      granted: false,
      familyVerified,
    });
  }
}

exports.handleBundleExchange = handleBundleExchange;
exports.handler = function academyBundleExchange(event) {
  return handleBundleExchange(event);
};
