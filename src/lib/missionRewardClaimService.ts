import type { CourageMissionCompletionPayload } from '../types/courageMissionProgress';
import { discoveryRewardKey, resolveCharacterDiscoveryForMission } from '../data/characterDiscoveryDefinitions';
import { awardCharacterDiscovery } from './characterDiscoveryService';
import { trackMonthlyCoinsEarned } from './monthlyCoinsEarnedTracking';
import { syncMonthlyChallengeRewards } from './monthlyChallengeProgress';
import { hasExistingRewardClaim, recordRewardClaim } from './rewardClaimService';
import {
  isWeekFullyComplete,
  parseWeekNumberFromPayload,
} from './weekBadgeProgression';
import { readPlayerRecords, savePlayerBadge, savePlayerWallet } from './playerRecordApi';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { markInventoryHasNewRewards } from './inventoryNotificationService';
import { notifyFocusCoinWalletUpdated } from '../hooks/useFocusCoinWallet';
import { notifyModuleComplete } from './activeChildContext';
import { triggerParentPush } from './parentPushNotify';
import { trackKitWeeklyCompletionForStudent } from './kitIntegration';
import {
  buildMissionCompletePushDedupeKey,
  buildRewardReadyPushDedupeKey,
} from './parentPushNotifyDedupe';

export function missionRewardClaimKey(missionId: string): string {
  return `mission-reward:${missionId.trim()}`;
}

export type MissionRewardClaimResult = {
  ok: boolean;
  alreadyClaimed?: boolean;
  coinsAwarded?: number;
  newCoinTotal?: number;
  weekBadgeJustUnlocked?: boolean;
  message?: string;
};

async function readWalletTotal(participantId: string): Promise<number> {
  const records = await readPlayerRecords(participantId);
  if (!records) throw new Error('player_record_unavailable');
  return records.wallet?.total_coins ?? 0;
}

async function writeWalletTotal(participantId: string, totalCoins: number): Promise<void> {
  const saved = await savePlayerWallet(participantId, totalCoins);
  if (!saved) throw new Error('wallet_write_failed');
}

async function readOwnedRecords(participantId: string) {
  const records = await readPlayerRecords(participantId);
  if (!records) throw new Error('player_record_unavailable');
  return records;
}

async function readWeekMissionIds(participantId: string, weekId: string): Promise<string[]> {
  const records = await readOwnedRecords(participantId);
  return records.progress
    .filter((row) => row.week_id === weekId)
    .map((row) => row.mission_id)
    .filter((missionId): missionId is string => typeof missionId === 'string' && missionId.trim().length > 0);
}

async function readWeekBadgeUnlocked(
  participantId: string,
  weekId: string,
  badgeName: string,
): Promise<boolean> {
  if (!badgeName.trim()) return false;
  const records = await readOwnedRecords(participantId);
  return records.badges.some(
    (badge) => badge.week_id === weekId && badge.badge_name === badgeName.trim(),
  );
}

async function awardWeekBadgeIfComplete(input: {
  participantId: string;
  weekId: string;
  weekNumber: number;
  badgeName: string;
  completedMissionIds: string[];
}): Promise<boolean> {
  if (!input.badgeName.trim()) return false;
  if (!isWeekFullyComplete(input.weekNumber, input.completedMissionIds)) return false;

  const alreadyUnlocked = await readWeekBadgeUnlocked(
    input.participantId,
    input.weekId,
    input.badgeName,
  );
  if (alreadyUnlocked) return false;

  const badgeRow = {
    participant_id: input.participantId,
    week_id: input.weekId,
    mission_id: `weekly-badge-${input.weekId}`,
    badge_name: input.badgeName.trim(),
  };
  const saved = await savePlayerBadge(input.participantId, badgeRow);
  if (!saved) throw new Error('badge_write_failed');
  return true;
}

export async function isMissionRewardClaimed(
  participantId: string,
  missionId: string,
): Promise<boolean> {
  if (!participantId.trim() || !missionId.trim()) return false;

  const rewardKey = missionRewardClaimKey(missionId);
  if (await hasExistingRewardClaim(participantId, rewardKey)) {
    return true;
  }

  const discovery = resolveCharacterDiscoveryForMission(missionId);
  if (discovery && (await hasExistingRewardClaim(participantId, discoveryRewardKey(discovery.id)))) {
    await recordRewardClaim(participantId, rewardKey, missionId);
    if (process.env.NODE_ENV === 'development') {
      console.info('[REWARD_CLAIM_STATE]', {
        participantId,
        missionId,
        rewardKey,
        state: 'legacy_backfill',
      });
    }
    return true;
  }

  return false;
}

export async function claimMissionReward(
  payload: CourageMissionCompletionPayload,
): Promise<MissionRewardClaimResult> {
  const participantId = payload.participant_id?.trim();
  const missionId = payload.mission_id?.trim();
  const rewardKey = missionRewardClaimKey(missionId ?? '');

  if (!participantId || !missionId || !isSupabaseConfigured() || !supabase) {
    return { ok: false, message: 'Unable to claim reward right now.' };
  }

  if (await isMissionRewardClaimed(participantId, missionId)) {
    if (process.env.NODE_ENV === 'development') {
      console.info('[REWARD_CLAIM_STATE]', {
        participantId,
        missionId,
        rewardKey,
        state: 'already_claimed',
      });
    }
    return { ok: true, alreadyClaimed: true, coinsAwarded: 0 };
  }

  const progressRecords = await readPlayerRecords(participantId);
  if (!progressRecords) {
    return { ok: false, message: 'Could not verify mission completion.' };
  }
  const progressRow = progressRecords.progress.find((row) => row.mission_id === missionId);
  if (!progressRow) {
    return { ok: false, message: 'Complete the mission before claiming rewards.' };
  }

  const oldCoinTotal = await readWalletTotal(participantId);
  const coinsAwarded = payload.coins_earned > 0 ? payload.coins_earned : 0;
  const newCoinTotal = oldCoinTotal + coinsAwarded;

  if (coinsAwarded > 0) {
    await writeWalletTotal(participantId, newCoinTotal);
    trackMonthlyCoinsEarned(participantId, coinsAwarded);
  }

  const weekNumber = parseWeekNumberFromPayload(payload.week_id, payload.week_number);
  const completedMissionIds = await readWeekMissionIds(participantId, payload.week_id);
  const weekBadgeJustUnlocked = await awardWeekBadgeIfComplete({
    participantId,
    weekId: payload.week_id,
    weekNumber,
    badgeName: payload.badge_unlocked,
    completedMissionIds,
  });

  await awardCharacterDiscovery(participantId, missionId);
  await syncMonthlyChallengeRewards(participantId, completedMissionIds);
  await recordRewardClaim(participantId, rewardKey, payload.mission_title || missionId);

  if (process.env.NODE_ENV === 'development') {
    console.info('[MISSION_REWARD_WRITE]', {
      participantId,
      missionId,
      weekId: payload.week_id,
      coinsAwarded,
      newCoinTotal,
      weekBadgeJustUnlocked,
    });
    console.info('[INVENTORY_UNLOCK_WRITE]', {
      participantId,
      missionId,
      badgeUnlocked: weekBadgeJustUnlocked,
      discoveryId: payload.character_discovery_id ?? null,
    });
    console.info('[REWARD_CLAIM_DEBUG]', {
      participantId,
      missionId,
      weekId: payload.week_id,
      coinsAwarded,
      weekBadgeJustUnlocked,
      rewardKey,
    });
  }

  notifyFocusCoinWalletUpdated(newCoinTotal);
  markInventoryHasNewRewards(participantId);
  notifyModuleComplete({
    mission_id: missionId,
    week_id: payload.week_id,
    participant_id: participantId,
    already_completed: false,
    new_coin_total: newCoinTotal,
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('cc-reward-claimed', { detail: { participantId, rewardKey } }),
    );
  }

  triggerParentPush({
    trigger: 'child_completed_weekly_mission',
    childId: participantId,
    childName: payload.character_name,
    detail: payload.mission_title,
    dedupeKey: buildMissionCompletePushDedupeKey(participantId, missionId),
  });

  if (weekBadgeJustUnlocked) {
    if (weekNumber >= 1 && weekNumber <= 4) {
      void trackKitWeeklyCompletionForStudent({
        participantId,
        weekNumber,
        metadata: {
          week_id: payload.week_id,
          source: 'mission_reward_claim',
        },
      });
    }

    triggerParentPush({
      trigger: 'reward_ready_to_claim',
      childId: participantId,
      childName: payload.character_name,
      dedupeKey: buildRewardReadyPushDedupeKey(participantId, `week-badge:${payload.week_id}`),
    });
  } else if (payload.character_discovery_name) {
    triggerParentPush({
      trigger: 'reward_ready_to_claim',
      childId: participantId,
      childName: payload.character_name,
      dedupeKey: buildRewardReadyPushDedupeKey(
        participantId,
        `discovery:${payload.character_discovery_id || payload.mission_id}`,
      ),
    });
  }

  return {
    ok: true,
    coinsAwarded,
    newCoinTotal,
    weekBadgeJustUnlocked,
  };
}

export async function countMissionsCompletedToday(participantId: string): Promise<number> {
  if (!participantId.trim() || !isSupabaseConfigured() || !supabase) return 0;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const records = await readPlayerRecords(participantId.trim());
  if (!records) {
    if (process.env.NODE_ENV === 'development') {
      console.warn('[QUEST_PROGRESS_WRITE] daily count failed');
    }
    return 0;
  }
  const data = records.progress.filter(
    (row) => row.completed_at && row.completed_at >= todayStart.toISOString(),
  );

  return data?.length ?? 0;
}
