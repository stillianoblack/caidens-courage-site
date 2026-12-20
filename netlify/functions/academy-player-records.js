const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');
const { authorizeAcademyActor, enforcePremiumAccess } = require('./_lib/academyAccess');
const { participantAccessibleToFamily } = require('./_lib/familyCompatibilityAuth');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function text(value, max) {
  const trimmed = String(value || '').trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

function publicProgress(row) {
  return {
    id: row.id || null,
    participant_id: row.participant_id,
    week_id: row.week_id || null,
    mission_id: row.mission_id || null,
    character_id: row.character_id || null,
    mission_title: row.mission_title || null,
    character_name: row.character_name || null,
    coins_earned: Number(row.coins_earned || 0),
    badge_unlocked: row.badge_unlocked || null,
    reward_item: row.reward_item || null,
    completed_at: row.completed_at || null,
  };
}

function publicBadge(row) {
  return {
    id: row.id || null,
    participant_id: row.participant_id,
    week_id: row.week_id || null,
    mission_id: row.mission_id || null,
    badge_name: row.badge_name || null,
    earned_at: row.earned_at || null,
  };
}

async function participantOwnedBy(client, actor, participantId) {
  if (actor.actor === 'student') return actor.participant?.id === participantId;
  const result = await client
    .from('participants')
    .select('id, role, program_code')
    .eq('id', participantId)
    .maybeSingle();
  if (result?.error) return { error: 'participant_lookup_failed' };
  const participant = result?.data;
  if (actor.actor === 'family') {
    return participantAccessibleToFamily(client, participant, actor.program.program_code, actor);
  }
  return Boolean(
    participant
    && participant.role === 'student'
    && participant.program_code === actor.program.program_code,
  );
}

async function readRecords(client, participantId) {
  const progress = await client.from('player_progress').select('*').eq('participant_id', participantId);
  const wallet = await client.from('player_wallets').select('participant_id, total_coins, updated_at').eq('participant_id', participantId).maybeSingle();
  const badges = await client.from('player_badges').select('*').eq('participant_id', participantId);
  if (progress?.error || wallet?.error || badges?.error) return { error: 'player_record_lookup_failed' };
  return {
    progress: (Array.isArray(progress?.data) ? progress.data : [])
      .filter((row) => row.participant_id === participantId)
      .map(publicProgress),
    wallet: wallet?.data && wallet.data.participant_id === participantId
      ? { total_coins: Number(wallet.data.total_coins || 0), updated_at: wallet.data.updated_at || null }
      : null,
    badges: (Array.isArray(badges?.data) ? badges.data : [])
      .filter((row) => row.participant_id === participantId)
      .map(publicBadge),
  };
}

async function writeRecord(client, participantId, body) {
  const record = body.record;
  if (record === 'progress') {
    const missionId = text(body.missionId, 160);
    const weekId = text(body.weekId, 40);
    if (!missionId || !weekId) return { status: 400, code: 'validation_error' };
    const characterId = text(body.characterId, 80);
    const missionTitle = text(body.missionTitle, 200);
    const characterName = text(body.characterName, 80);
    if (!characterId || !missionTitle || !characterName) {
      return { status: 400, code: 'progress_identity_required' };
    }
    const coins = Number(body.coinsEarned ?? 0);
    if (!Number.isInteger(coins) || coins < 0 || coins > 100000) return { status: 400, code: 'validation_error' };
    const written = await client.from('player_progress').upsert({
      participant_id: participantId,
      week_id: weekId,
      mission_id: missionId,
      character_id: characterId,
      mission_title: missionTitle,
      character_name: characterName,
      coins_earned: coins,
      badge_unlocked: text(body.badgeUnlocked, 160),
      reward_item: text(body.rewardItem, 160),
      completed_at: text(body.completedAt, 40) || new Date().toISOString(),
    }, { onConflict: 'participant_id,mission_id', ignoreDuplicates: true });
    if (written?.error) return { status: 503, code: 'progress_write_failed' };
    return { status: 200 };
  }
  if (record === 'wallet') {
    const totalCoins = Number(body.totalCoins);
    if (!Number.isInteger(totalCoins) || totalCoins < 0 || totalCoins > 1000000) {
      return { status: 400, code: 'validation_error' };
    }
    const written = await client.from('player_wallets').upsert({
      participant_id: participantId,
      total_coins: totalCoins,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'participant_id' });
    if (written?.error) return { status: 503, code: 'wallet_write_failed' };
    return { status: 200 };
  }
  if (record === 'badge') {
    const missionId = text(body.missionId, 160);
    const weekId = text(body.weekId, 40);
    const badgeName = text(body.badgeName, 160);
    if (!missionId || !weekId || !badgeName) return { status: 400, code: 'validation_error' };
    const written = await client.from('player_badges').upsert({
      participant_id: participantId,
      week_id: weekId,
      mission_id: missionId,
      badge_name: badgeName,
      earned_at: text(body.earnedAt, 40) || new Date().toISOString(),
    }, { onConflict: 'participant_id,badge_name', ignoreDuplicates: true });
    if (written?.error) return { status: 503, code: 'badge_write_failed' };
    return { status: 200 };
  }
  return { status: 400, code: 'validation_error' };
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
  const participantId = String(event.httpMethod === 'POST' ? body.participantId : params.get('participantId') || '').trim();
  if (!UUID.test(participantId) || body.programCode) {
    return json(400, { success: false, code: 'validation_error', progressRetained: true }, id);
  }
  const owned = await participantOwnedBy(client, actor, participantId);
  if (owned?.error) return json(503, { success: false, code: owned.error, progressRetained: true }, id);
  if (owned !== true) return json(403, { success: false, code: 'player_record_denied', progressRetained: true }, id);

  if (event.httpMethod === 'GET') {
    const records = await readRecords(client, participantId);
    if (records.error) return json(503, { success: false, code: records.error, progressRetained: true }, id);
    return json(200, { success: true, progressRetained: true, ...records }, id);
  }

  const premium = await enforcePremiumAccess(client, actor.program, env, now);
  if (premium) return json(premium.status, { success: false, code: premium.code, progressRetained: true }, id);
  const written = await writeRecord(client, participantId, body);
  if (written.status !== 200) return json(written.status, { success: false, code: written.code, progressRetained: true }, id);
  return json(200, { success: true, progressRetained: true }, id);
};
