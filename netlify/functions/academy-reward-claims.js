const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');
const { authorizeAcademyActor, enforcePremiumAccess } = require('./_lib/academyAccess');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function publicClaim(row) {
  return {
    reward_key: String(row.reward_key || ''),
    reward_name: row.reward_name ? String(row.reward_name) : null,
    claimed_at: row.claimed_at ? String(row.claimed_at) : null,
  };
}

async function participantOwnedBy(client, actor, participantId) {
  if (actor.actor === 'student') {
    return actor.participant?.id === participantId;
  }
  const result = await client
    .from('participants')
    .select('id, role, program_code')
    .eq('id', participantId)
    .maybeSingle();
  if (result?.error) return { error: 'participant_lookup_failed' };
  const participant = result?.data;
  return Boolean(
    participant
    && participant.role === 'student'
    && participant.program_code === actor.program.program_code,
  );
}

exports.handler = async (event, _context, deps = {}) => {
  const id = correlationId(event);
  if (!['GET', 'POST'].includes(event.httpMethod)) {
    return json(405, { success: false, code: 'method_not_allowed' }, id);
  }
  const client = deps.client || getServerSupabase();
  if (!client) return json(503, { success: false, code: 'configuration_error', progressRetained: true }, id);
  const env = deps.env || process.env;
  const now = deps.now || new Date();
  const actor = await authorizeAcademyActor(event, client, env, now);
  if (!actor.program) {
    return json(actor.status || 401, { success: false, code: 'membership_unavailable', progressRetained: true }, id);
  }

  const params = new URLSearchParams(event.rawQuery || event.rawQueryString || '');
  let body = {};
  if (event.httpMethod === 'POST') {
    try { body = JSON.parse(event.body || '{}'); } catch {
      return json(400, { success: false, code: 'validation_error', progressRetained: true }, id);
    }
  }
  const participantId = String(
    event.httpMethod === 'POST' ? body.participantId : params.get('participantId') || '',
  ).trim();
  if (!UUID.test(participantId)) {
    return json(400, { success: false, code: 'validation_error', progressRetained: true }, id);
  }
  const owned = await participantOwnedBy(client, actor, participantId);
  if (owned?.error) return json(503, { success: false, code: owned.error, progressRetained: true }, id);
  if (owned !== true) {
    return json(403, { success: false, code: 'reward_access_denied', progressRetained: true }, id);
  }

  if (event.httpMethod === 'GET') {
    const result = await client.from('player_reward_claims').select('reward_key, reward_name, claimed_at').eq('participant_id', participantId);
    if (result?.error) return json(503, { success: false, code: 'reward_lookup_failed', progressRetained: true }, id);
    const claims = (Array.isArray(result?.data) ? result.data : [])
      .filter((row) => String(row.participant_id || participantId) === participantId)
      .map(publicClaim);
    return json(200, { success: true, claims, progressRetained: true }, id);
  }

  const premium = await enforcePremiumAccess(client, actor.program, env, now);
  if (premium) {
    return json(premium.status, { success: false, code: premium.code, progressRetained: true }, id);
  }
  const rewardKey = String(body.rewardKey || '').trim().slice(0, 160);
  const rewardName = String(body.rewardName || '').trim().slice(0, 200);
  if (!rewardKey || !rewardName) {
    return json(400, { success: false, code: 'validation_error', progressRetained: true }, id);
  }
  const written = await client.from('player_reward_claims').upsert({
    participant_id: participantId,
    reward_key: rewardKey,
    reward_name: rewardName,
    claimed_at: new Date().toISOString(),
  }, { onConflict: 'participant_id,reward_key', ignoreDuplicates: true });
  if (written?.error) return json(503, { success: false, code: 'reward_claim_failed', progressRetained: true }, id);
  return json(200, { success: true, progressRetained: true }, id);
};
