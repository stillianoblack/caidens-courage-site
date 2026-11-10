const { getServiceClient, jsonResponse } = require('./_lib/bookstoreDelivery');
const { gateEnabled } = require('./_lib/academyMembership');
const {
  authorizeAcademyActor,
  loadAcademyDecision,
  publicDecision,
} = require('./_lib/academyAccess');

const OPEN = {
  enforced: false,
  allowed: true,
  reason: 'gate_disabled',
  expiresAt: null,
  progressRetained: true,
};

exports.handler = async function academyMembershipStatus(event, _context, deps = {}) {
  if (event.httpMethod !== 'POST') return jsonResponse(405, { error: 'method_not_allowed' });
  const env = deps.env || process.env;
  if (!gateEnabled(env)) return jsonResponse(200, OPEN);

  const client = deps.client || getServiceClient();
  if (!client) {
    return jsonResponse(503, { error: 'membership_unavailable', progressRetained: true });
  }
  const actor = await authorizeAcademyActor(event, client, env, deps.now || new Date());
  if (!actor.program) {
    return jsonResponse(actor.status || 401, { error: 'membership_unavailable', progressRetained: true });
  }
  try {
    const decision = await loadAcademyDecision(client, actor.program, env, deps.now || new Date());
    if (decision.unavailable) {
      return jsonResponse(503, { error: 'membership_unavailable', progressRetained: true });
    }
    return jsonResponse(200, publicDecision(decision, actor.actor));
  } catch {
    return jsonResponse(503, { error: 'membership_unavailable', progressRetained: true });
  }
};
