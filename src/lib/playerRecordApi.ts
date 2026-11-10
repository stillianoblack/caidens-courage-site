import { academyActorHeaders } from './academyActorHeaders';

export type PlayerProgressRecord = {
  id: string | null;
  participant_id: string;
  week_id: string | null;
  mission_id: string | null;
  character_id: string | null;
  mission_title: string | null;
  character_name: string | null;
  coins_earned: number;
  badge_unlocked: string | null;
  reward_item: string | null;
  completed_at: string | null;
};

export type PlayerBadgeRecord = {
  id: string | null;
  participant_id: string;
  week_id: string | null;
  mission_id: string | null;
  badge_name: string | null;
  earned_at: string | null;
};

export type PlayerRecords = {
  progress: PlayerProgressRecord[];
  wallet: { total_coins: number; updated_at: string | null } | null;
  badges: PlayerBadgeRecord[];
};

const EMPTY_RECORDS: PlayerRecords = { progress: [], wallet: null, badges: [] };

export async function readPlayerRecords(participantId: string): Promise<PlayerRecords | null> {
  const response = await fetch(
    `/.netlify/functions/academy-player-records?participantId=${encodeURIComponent(participantId)}`,
    { method: 'GET', credentials: 'include', headers: academyActorHeaders() },
  );
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) return null;
  return {
    progress: Array.isArray(body.progress) ? body.progress : [],
    wallet: body.wallet && typeof body.wallet.total_coins === 'number' ? body.wallet : null,
    badges: Array.isArray(body.badges) ? body.badges : [],
  };
}

export async function readPlayerRecordsOrEmpty(participantId: string): Promise<PlayerRecords> {
  return (await readPlayerRecords(participantId)) ?? EMPTY_RECORDS;
}

async function writePlayerRecord(participantId: string, payload: Record<string, unknown>): Promise<boolean> {
  const response = await fetch('/.netlify/functions/academy-player-records', {
    method: 'POST',
    credentials: 'include',
    headers: { ...academyActorHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ participantId, ...payload }),
  });
  const body = await response.json().catch(() => null);
  return Boolean(response.ok && body?.success);
}

export function savePlayerProgress(
  participantId: string,
  row: {
    week_id: string;
    mission_id: string;
    character_id?: string | null;
    mission_title?: string | null;
    character_name?: string | null;
    coins_earned?: number;
    badge_unlocked?: string | null;
    reward_item?: string | null;
    completed_at?: string;
  },
): Promise<boolean> {
  return writePlayerRecord(participantId, {
    record: 'progress',
    weekId: row.week_id,
    missionId: row.mission_id,
    characterId: row.character_id,
    missionTitle: row.mission_title,
    characterName: row.character_name,
    coinsEarned: row.coins_earned ?? 0,
    badgeUnlocked: row.badge_unlocked,
    rewardItem: row.reward_item,
    completedAt: row.completed_at,
  });
}

export function savePlayerWallet(participantId: string, totalCoins: number): Promise<boolean> {
  return writePlayerRecord(participantId, { record: 'wallet', totalCoins });
}

export function savePlayerBadge(
  participantId: string,
  row: { week_id: string; mission_id: string; badge_name: string; earned_at?: string },
): Promise<boolean> {
  return writePlayerRecord(participantId, {
    record: 'badge',
    weekId: row.week_id,
    missionId: row.mission_id,
    badgeName: row.badge_name,
    earnedAt: row.earned_at,
  });
}
