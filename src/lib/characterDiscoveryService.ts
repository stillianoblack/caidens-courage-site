import {
  allCharacterDiscoveryDefinitions,
  discoveryRewardKey,
  parseDiscoveryIdFromRewardKey,
  resolveCharacterDiscoveryById,
  resolveCharacterDiscoveryForMission,
  type CharacterDiscoveryDefinition,
} from '../data/characterDiscoveryDefinitions';
import { readPlayerRecords } from './playerRecordApi';
import { listRewardClaims, writeRewardClaim } from './rewardClaimApi';
import { isSupabaseConfigured, supabase } from './supabaseClient';

export type EarnedCharacterDiscovery = {
  id: string;
  definition: CharacterDiscoveryDefinition;
  earnedAt: string | null;
};

export type CharacterDiscoveryCatalogEntry = {
  definition: CharacterDiscoveryDefinition;
  earned: boolean;
  earnedAt: string | null;
};

async function fetchDiscoveryClaimRows(
  participantId: string,
): Promise<Array<{ reward_key: string; claimed_at: string | null }>> {
  const rows = await listRewardClaims(participantId);
  return rows
    .map((row) => ({
      reward_key: row.reward_key.trim(),
      claimed_at: row.claimed_at,
    }))
    .filter((row) => row.reward_key.startsWith('discovery:'));
}

async function fetchDiscoveryProgressRows(
  participantId: string,
): Promise<Array<{ mission_id: string; completed_at: string | null }>> {
  if (!isSupabaseConfigured() || !supabase) return [];

  const records = await readPlayerRecords(participantId);
  if (!records) throw new Error('player_record_unavailable');

  return records.progress
    .map((row) => ({
      mission_id: row.mission_id?.trim() ?? '',
      completed_at: row.completed_at,
    }))
    .filter((row) => row.mission_id);
}

export function earnedDiscoveriesFromProgressRows(
  rows: Array<{ mission_id: string; completed_at: string | null }>,
  seen: Set<string> = new Set(),
): EarnedCharacterDiscovery[] {
  const earned: EarnedCharacterDiscovery[] = [];
  for (const row of rows) {
    const definition = resolveCharacterDiscoveryForMission(row.mission_id);
    if (!definition || seen.has(definition.id)) continue;
    seen.add(definition.id);
    earned.push({
      id: definition.id,
      definition,
      earnedAt: row.completed_at,
    });
  }
  return earned;
}

export async function getEarnedCharacterDiscoveries(
  childId: string,
): Promise<EarnedCharacterDiscovery[]> {
  const participantId = childId.trim();
  if (!participantId) return [];

  try {
    const [rows, progressRows] = await Promise.all([
      fetchDiscoveryClaimRows(participantId),
      fetchDiscoveryProgressRows(participantId),
    ]);
    const earned: EarnedCharacterDiscovery[] = [];
    const seen = new Set<string>();

    for (const row of rows) {
      if (!row.claimed_at) continue;
      const discoveryId = parseDiscoveryIdFromRewardKey(row.reward_key);
      if (!discoveryId || seen.has(discoveryId)) continue;
      const definition = resolveCharacterDiscoveryById(discoveryId);
      if (!definition) continue;
      seen.add(discoveryId);
      earned.push({
        id: discoveryId,
        definition,
        earnedAt: row.claimed_at,
      });
    }

    earned.push(...earnedDiscoveriesFromProgressRows(progressRows, seen));

    return earned.sort((left, right) => left.definition.name.localeCompare(right.definition.name));
  } catch (err) {
    console.warn('[DISCOVERY] Failed to load earned discoveries', err);
    return [];
  }
}

export function buildCharacterDiscoveryCatalog(
  earnedDiscoveries: readonly EarnedCharacterDiscovery[],
): CharacterDiscoveryCatalogEntry[] {
  const earnedById = new Map(earnedDiscoveries.map((entry) => [entry.id, entry]));

  return allCharacterDiscoveryDefinitions().map((definition) => {
    const earned = earnedById.get(definition.id);
    return {
      definition,
      earned: Boolean(earned),
      earnedAt: earned?.earnedAt ?? null,
    };
  });
}

export async function awardCharacterDiscovery(
  participantId: string,
  missionId: string,
): Promise<CharacterDiscoveryDefinition | null> {
  const discovery = resolveCharacterDiscoveryForMission(missionId);
  if (!discovery || !isSupabaseConfigured() || !supabase) return discovery;

  const saved = await writeRewardClaim(participantId, discoveryRewardKey(discovery.id), discovery.name);
  if (!saved) console.warn('[DISCOVERY] Failed to award discovery');

  return discovery;
}

export { resolveCharacterDiscoveryForMission, resolveCharacterDiscoveryById };
