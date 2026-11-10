import { readPlayerRecords, savePlayerBadge, savePlayerProgress, savePlayerWallet } from './playerRecordApi';
import { listRewardClaims, writeRewardClaim } from './rewardClaimApi';
import { supabase, isSupabaseConfigured } from './supabaseClient';

export type RewardClaimKind = 'coins' | 'chest' | 'badge' | 'item';

export type RewardClaimInput = {
  participantId: string;
  rewardKey: string;
  rewardName: string;
  rewardKind: RewardClaimKind;
  coinsAwarded?: number;
  badgeName?: string;
  itemName?: string;
  weekId?: string;
  imageSrc?: string | null;
  characterId?: string;
  characterName?: string;
  missionTitle?: string;
};

export type RewardClaimResult = {
  ok: boolean;
  alreadyClaimed?: boolean;
  coinsAwarded?: number;
  newCoinTotal?: number;
  rewardName?: string;
  rewardKind?: RewardClaimKind;
  imageSrc?: string | null;
  message?: string;
};

async function readWalletTotal(participantId: string): Promise<number> {
  const records = await readPlayerRecords(participantId);
  return records?.wallet?.total_coins ?? 0;
}

async function writeWalletTotal(participantId: string, total: number): Promise<number> {
  await savePlayerWallet(participantId, total);
  return total;
}

export async function hasExistingRewardClaim(
  participantId: string,
  rewardKey: string,
): Promise<boolean> {
  return hasExistingClaim(participantId, rewardKey);
}

async function hasExistingClaim(participantId: string, rewardKey: string): Promise<boolean> {
  try {
    const claims = await listRewardClaims(participantId);
    if (claims.some((claim) => claim.reward_key === rewardKey)) return true;
  } catch {
    /* table may not exist yet — fall through to badge lookup */
  }
  if (!supabase) return false;

  if (rewardKey.startsWith('b4-check-in')) {
    const records = await readPlayerRecords(participantId);
    return Boolean(records?.badges.some((badge) => badge.badge_name === 'B-4 Check-In Reward'));
  }

  return false;
}

export async function recordRewardClaim(
  participantId: string,
  rewardKey: string,
  rewardName: string,
): Promise<void> {
  return recordClaim(participantId, rewardKey, rewardName);
}

async function recordClaim(participantId: string, rewardKey: string, rewardName: string): Promise<void> {
  try {
    await writeRewardClaim(participantId, rewardKey, rewardName);
  } catch {
    /* optional table */
  }
}

export async function claimParticipantReward(input: RewardClaimInput): Promise<RewardClaimResult> {
  if (!input.participantId?.trim() || !isSupabaseConfigured() || !supabase) {
    return { ok: false, message: 'Unable to claim reward right now.' };
  }

  const participantId = input.participantId.trim();
  const rewardKey = input.rewardKey.trim();

  if (await hasExistingClaim(participantId, rewardKey)) {
    return {
      ok: true,
      alreadyClaimed: true,
      rewardName: input.rewardName,
      rewardKind: input.rewardKind,
      imageSrc: input.imageSrc,
      message: 'You already claimed this reward.',
    };
  }

  const now = new Date().toISOString();
  const weekId = input.weekId?.trim() || 'week-1';

  if (input.rewardKind === 'badge' || input.badgeName) {
    const saved = await savePlayerBadge(participantId, {
      week_id: weekId,
      mission_id: rewardKey,
      badge_name: input.badgeName ?? input.rewardName,
      earned_at: now,
    });
    if (!saved) return { ok: false, message: 'This reward could not be saved.' };
  }

  if (input.rewardKind === 'chest' || input.rewardKind === 'item' || input.itemName) {
    const characterId = input.characterId?.trim() || '';
    const missionTitle = input.missionTitle?.trim() || '';
    const characterName = input.characterName?.trim() || '';
    if (!characterId || !missionTitle || !characterName) {
      return {
        ok: false,
        message: 'This reward could not be saved because its mission identity is incomplete.',
      };
    }
    const saved = await savePlayerProgress(participantId, {
      week_id: weekId,
      mission_id: rewardKey,
      character_id: characterId,
      mission_title: missionTitle,
      character_name: characterName,
      reward_item: input.itemName ?? input.rewardName,
      coins_earned: input.coinsAwarded ?? 0,
      completed_at: now,
    });
    if (!saved) {
      return { ok: false, message: 'This reward could not be saved.' };
    }
  }

  let newCoinTotal: number | undefined;
  if (input.coinsAwarded && input.coinsAwarded > 0) {
    const current = await readWalletTotal(participantId);
    newCoinTotal = current + input.coinsAwarded;
    await writeWalletTotal(participantId, newCoinTotal);
  }

  await recordClaim(participantId, rewardKey, input.rewardName);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cc-reward-claimed', { detail: { participantId, rewardKey } }));
  }

  return {
    ok: true,
    coinsAwarded: input.coinsAwarded,
    newCoinTotal,
    rewardName: input.rewardName,
    rewardKind: input.rewardKind,
    imageSrc: input.imageSrc,
  };
}

export async function claimB4CheckInCompletionReward(
  participantId: string,
): Promise<RewardClaimResult> {
  return claimParticipantReward({
    participantId,
    rewardKey: 'b4-check-in-completion',
    rewardName: 'Focus Flame Starter Badge',
    rewardKind: 'badge',
    badgeName: 'B-4 Check-In Reward',
    coinsAwarded: 25,
    weekId: 'week-1',
    imageSrc: '/images/characters/b-4_photo_icon_game.webp',
  });
}

export function questResultToRewardClaim(result: {
  ok: boolean;
  alreadyClaimed?: boolean;
  coinsAwarded?: number;
  newCoinTotal?: number;
  rewardLabel?: string;
  rewardKind?: 'coins' | 'chest' | 'badge';
  imageSrc?: string | null;
}): RewardClaimResult {
  return {
    ok: result.ok,
    alreadyClaimed: result.alreadyClaimed,
    coinsAwarded: result.coinsAwarded,
    newCoinTotal: result.newCoinTotal,
    rewardName: result.rewardLabel,
    rewardKind: result.rewardKind,
    imageSrc:
      result.imageSrc ??
      (result.rewardKind === 'badge'
        ? '/images/caidenscourage/focus-flame-badge.webp'
        : result.rewardKind === 'chest'
          ? '/images/caidenscourage/explorer-chest.webp'
          : '/images/caidenscourage/focus-coin.webp'),
  };
}
