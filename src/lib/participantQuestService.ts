import { readPlayerRecords, savePlayerBadge, savePlayerProgress, savePlayerWallet } from './playerRecordApi';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import type { WeeklyQuestRewardConfig } from './adventureWeekAssets';
import { claimParticipantReward } from './rewardClaimService';
import { countMissionsCompletedToday } from './missionRewardClaimService';
import { triggerParentPush } from './parentPushNotify';
import { buildRewardReadyPushDedupeKey } from './parentPushNotifyDedupe';
import { fetchCompletedMissionIdsByWeek } from './adventureWeekProgress';
import { countCompletedMapMissions } from './adventureWeekCompletion';
import { resolveWeekMapMissionsForProgress } from './childProgressStatus';
import { readMonthlyCoinsEarned } from './monthlyCoinsEarnedTracking';
import {
  isDailyAdventureComplete,
  isDailyQuestClaimed,
  markDailyQuestClaimed,
} from './courageWeeklyMissionCompletion';

export type QuestPeriod = 'daily' | 'weekly' | 'monthly';

export type QuestDefinition = {
  key: string;
  period: QuestPeriod;
  title: string;
  description: string;
  targetCount: number;
  rewardLabel: string;
  rewardCoins: number;
  icon: 'flame' | 'chest' | 'badge';
};

export type QuestProgressRow = {
  questKey: string;
  period: QuestPeriod;
  progressCount: number;
  targetCount: number;
  rewardLabel: string;
  rewardCoins: number;
  icon: 'flame' | 'chest' | 'badge';
  claimed: boolean;
  claimable: boolean;
};

export const QUEST_DEFINITIONS: QuestDefinition[] = [
  {
    key: 'complete_one_adventure',
    period: 'daily',
    title: 'Daily Quest',
    description: 'Complete 1 Adventure',
    targetCount: 1,
    rewardLabel: '+10 Focus Coins',
    rewardCoins: 10,
    icon: 'flame',
  },
  {
    key: 'complete_week_missions',
    period: 'weekly',
    title: 'Weekly Quest',
    description: 'Complete all 5 Week Missions',
    targetCount: 5,
    rewardLabel: 'Explorer Chest',
    rewardCoins: 0,
    icon: 'chest',
  },
  {
    key: 'earn_monthly_coins',
    period: 'monthly',
    title: 'Monthly Quest',
    description: 'Earn 100 Focus Coins',
    targetCount: 100,
    rewardLabel: 'Focus Flame Badge',
    rewardCoins: 0,
    icon: 'badge',
  },
];

function dailyAnchor(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function monthlyAnchor(date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

function weeklyAnchor(weekId: string): string {
  return weekId;
}

function resolvePeriodAnchor(period: QuestPeriod, weekId: string): string {
  if (period === 'daily') return dailyAnchor();
  if (period === 'monthly') return monthlyAnchor();
  return weeklyAnchor(weekId);
}

function weekNumberFromId(weekId: string): number {
  const match = /^week-(\d+)$/.exec(weekId.trim());
  if (!match) return 1;
  const week = Number.parseInt(match[1], 10);
  return Number.isFinite(week) && week > 0 ? week : 1;
}

export type QuestProgressStats = {
  dailyAdventureComplete: boolean;
  completedWeekMissions: number;
  monthlyCoinsEarned: number;
};

export async function fetchQuestProgressStats(
  participantId: string,
  weekId: string,
): Promise<QuestProgressStats> {
  const weekNumber = weekNumberFromId(weekId);
  const [dailyCount, completedByWeek] = await Promise.all([
    countMissionsCompletedToday(participantId),
    fetchCompletedMissionIdsByWeek(participantId),
  ]);

  const completedMissionIds = completedByWeek[weekNumber] ?? [];
  const mapMissions = resolveWeekMapMissionsForProgress(weekNumber);
  const completedWeekMissions = countCompletedMapMissions(mapMissions, completedMissionIds);
  const monthlyCoinsEarned = readMonthlyCoinsEarned(participantId);

  if (process.env.NODE_ENV === 'development') {
    console.info('[QUEST_PROGRESS_WRITE]', {
      participantId,
      weekId,
      dailyCount,
      completedWeekMissions,
      monthlyCoinsEarned,
      completedMissionIds,
    });
  }

  return {
    dailyAdventureComplete: dailyCount >= 1 || isDailyAdventureComplete(participantId),
    completedWeekMissions,
    monthlyCoinsEarned,
  };
}

function buildDefaultRows(_weekId: string): QuestProgressRow[] {
  return QUEST_DEFINITIONS.map((def) => ({
    questKey: def.key,
    period: def.period,
    progressCount: 0,
    targetCount: def.targetCount,
    rewardLabel: def.rewardLabel,
    rewardCoins: def.rewardCoins,
    icon: def.icon,
    claimed: false,
    claimable: false,
  }));
}

export async function loadParticipantQuests(
  participantId: string | null | undefined,
  weekId: string,
  stats?: { completedWeekMissions: number; monthlyCoinsEarned: number; dailyAdventureComplete: boolean },
  weeklyQuestReward?: WeeklyQuestRewardConfig | null,
): Promise<QuestProgressRow[]> {
  const defaults = buildDefaultRows(weekId);
  const weeklyLabel = weeklyQuestReward?.rewardName ?? 'Explorer Chest';
  const weeklyCoins = weeklyQuestReward?.coinsAwarded ?? 0;

  const resolvedStats =
    participantId && isSupabaseConfigured()
      ? await fetchQuestProgressStats(participantId, weekId)
      : stats ?? {
          completedWeekMissions: 0,
          monthlyCoinsEarned: 0,
          dailyAdventureComplete: false,
        };

  if (!participantId || !isSupabaseConfigured() || !supabase) {
    return defaults.map((row) => {
      if (row.questKey === 'complete_one_adventure') {
        const progress = resolvedStats.dailyAdventureComplete ? 1 : 0;
        const claimed = isDailyQuestClaimed(participantId);
        return {
          ...row,
          progressCount: progress,
          claimable: !claimed && progress >= 1,
          claimed,
        };
      }
      if (row.questKey === 'complete_week_missions') {
        const progress = Math.min(resolvedStats.completedWeekMissions, row.targetCount);
        return {
          ...row,
          progressCount: progress,
          claimable: progress >= row.targetCount,
          rewardLabel: weeklyLabel,
          rewardCoins: weeklyCoins,
        };
      }
      if (row.questKey === 'earn_monthly_coins') {
        const progress = Math.min(resolvedStats.monthlyCoinsEarned, row.targetCount);
        return { ...row, progressCount: progress, claimable: progress >= row.targetCount };
      }
      return row;
    });
  }

  const rows: QuestProgressRow[] = [];

  for (const def of QUEST_DEFINITIONS) {
    const periodAnchor = resolvePeriodAnchor(def.period, weekId);
    let progressCount = 0;

    if (def.key === 'complete_one_adventure') {
      progressCount = resolvedStats.dailyAdventureComplete ? 1 : 0;
    } else if (def.key === 'complete_week_missions') {
      progressCount = Math.min(resolvedStats.completedWeekMissions, def.targetCount);
    } else if (def.key === 'earn_monthly_coins') {
      progressCount = Math.min(resolvedStats.monthlyCoinsEarned, def.targetCount);
    }

    const { data } = await supabase
      .from('participant_quests')
      .select('progress_count, claimed_at')
      .eq('participant_id', participantId)
      .eq('quest_period', def.period)
      .eq('quest_key', def.key)
      .eq('period_anchor', periodAnchor)
      .maybeSingle();

    const claimed =
      Boolean(data?.claimed_at) ||
      (def.key === 'complete_one_adventure' && isDailyQuestClaimed(participantId));
    const storedProgress = data?.progress_count ?? progressCount;
    const effectiveProgress = Math.max(storedProgress, progressCount);

    if (!data || effectiveProgress !== storedProgress) {
      await supabase.from('participant_quests').upsert(
        {
          participant_id: participantId,
          quest_period: def.period,
          quest_key: def.key,
          period_anchor: periodAnchor,
          progress_count: effectiveProgress,
          target_count: def.targetCount,
          reward_type: def.icon,
          reward_value: def.rewardLabel,
          reward_coins: def.rewardCoins,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'participant_id,quest_period,quest_key,period_anchor' },
      );

      if (process.env.NODE_ENV === 'development') {
        console.info('[QUEST_PROGRESS_WRITE]', {
          participantId,
          questKey: def.key,
          periodAnchor,
          progressCount: effectiveProgress,
          targetCount: def.targetCount,
        });
      }
    }

    rows.push({
      questKey: def.key,
      period: def.period,
      progressCount: effectiveProgress,
      targetCount: def.targetCount,
      rewardLabel: def.key === 'complete_week_missions' ? weeklyLabel : def.rewardLabel,
      rewardCoins: def.key === 'complete_week_missions' ? weeklyCoins : def.rewardCoins,
      icon: def.icon,
      claimed,
      claimable: !claimed && effectiveProgress >= def.targetCount,
    });
  }

  return rows;
}

export type QuestClaimResult = {
  ok: boolean;
  coinsAwarded?: number;
  newCoinTotal?: number;
  rewardLabel?: string;
  rewardKind?: 'coins' | 'chest' | 'badge';
  alreadyClaimed?: boolean;
  imageSrc?: string | null;
};

async function grantQuestInventoryReward(
  participantId: string,
  weekId: string,
  questKey: string,
  def: QuestDefinition,
): Promise<boolean> {
  if (!supabase) return false;
  const now = new Date().toISOString();
  const missionId = QUEST_REWARD_MISSION_IDS[questKey] ?? `quest-${questKey}`;
  const questTitle = def.title.trim();
  const rewardLabel = def.rewardLabel.trim();
  if (!questKey.trim() || !questTitle || !rewardLabel) return false;

  if (questKey === 'complete_week_missions') {
    return savePlayerProgress(participantId, {
      week_id: weekId,
      mission_id: missionId,
      character_id: questKey,
      mission_title: questTitle,
      character_name: rewardLabel,
      reward_item: rewardLabel,
      coins_earned: 0,
      completed_at: now,
    });
  }

  if (questKey === 'earn_monthly_coins') {
    return savePlayerBadge(participantId, {
      week_id: weekId,
      mission_id: missionId,
      badge_name: rewardLabel,
      earned_at: now,
    });
  }
  return false;
}

const QUEST_REWARD_MISSION_IDS: Record<string, string> = {
  complete_week_missions: 'quest-weekly-explorer-chest',
  earn_monthly_coins: 'quest-monthly-focus-flame-badge',
};

async function claimDailyAdventureQuest(
  participantId: string,
  def: QuestDefinition,
  periodAnchor: string,
  weekId: string,
): Promise<QuestClaimResult> {
  if (isDailyQuestClaimed(participantId)) {
    return {
      ok: true,
      coinsAwarded: 0,
      alreadyClaimed: true,
      rewardLabel: def.rewardLabel,
      rewardKind: 'coins',
    };
  }

  const supabaseComplete =
    isSupabaseConfigured() && (await countMissionsCompletedToday(participantId)) >= 1;
  const localComplete = isDailyAdventureComplete(participantId);
  if (!supabaseComplete && !localComplete) {
    return { ok: false };
  }

  if (isSupabaseConfigured() && supabase) {
    const rewardKey = `daily-quest-${periodAnchor}`;
    const claimResult = await claimParticipantReward({
      participantId,
      rewardKey,
      rewardName: def.rewardLabel,
      rewardKind: 'coins',
      coinsAwarded: def.rewardCoins,
      weekId,
    });

    if (!claimResult.ok && !claimResult.alreadyClaimed) {
      return { ok: false };
    }

    const now = new Date().toISOString();
    await supabase.from('participant_quests').upsert(
      {
        participant_id: participantId,
        quest_period: 'daily',
        quest_key: def.key,
        period_anchor: periodAnchor,
        progress_count: 1,
        target_count: def.targetCount,
        reward_type: def.icon,
        reward_value: def.rewardLabel,
        reward_coins: def.rewardCoins,
        claimed_at: now,
        updated_at: now,
      },
      { onConflict: 'participant_id,quest_period,quest_key,period_anchor' },
    );

    markDailyQuestClaimed(participantId);

    return {
      ok: true,
      alreadyClaimed: Boolean(claimResult.alreadyClaimed),
      coinsAwarded: claimResult.alreadyClaimed ? 0 : def.rewardCoins,
      newCoinTotal: claimResult.newCoinTotal,
      rewardLabel: def.rewardLabel,
      rewardKind: 'coins',
    };
  }

  markDailyQuestClaimed(participantId);
  return {
    ok: true,
    coinsAwarded: def.rewardCoins,
    rewardLabel: def.rewardLabel,
    rewardKind: 'coins',
  };
}

export async function claimParticipantQuest(
  participantId: string,
  questKey: string,
  period: QuestPeriod,
  weekId: string,
  weeklyQuestReward?: WeeklyQuestRewardConfig | null,
): Promise<QuestClaimResult> {
  if (!isSupabaseConfigured() || !supabase) {
    return { ok: false };
  }

  const def = QUEST_DEFINITIONS.find((row) => row.key === questKey && row.period === period);
  if (!def) return { ok: false };

  const periodAnchor = resolvePeriodAnchor(period, weekId);

  if (questKey === 'complete_one_adventure') {
    return claimDailyAdventureQuest(participantId, def, periodAnchor, weekId);
  }

  const { data: existing } = await supabase
    .from('participant_quests')
    .select('id, claimed_at, progress_count, target_count, reward_coins')
    .eq('participant_id', participantId)
    .eq('quest_period', period)
    .eq('quest_key', questKey)
    .eq('period_anchor', periodAnchor)
    .maybeSingle();

  if (existing?.claimed_at) {
    return { ok: true, coinsAwarded: 0, alreadyClaimed: true, rewardLabel: def.rewardLabel };
  }

  if (!existing || existing.progress_count < existing.target_count) {
    return { ok: false };
  }

  const now = new Date().toISOString();
  const { error } = await supabase
    .from('participant_quests')
    .update({ claimed_at: now, updated_at: now })
    .eq('participant_id', participantId)
    .eq('quest_period', period)
    .eq('quest_key', questKey)
    .eq('period_anchor', periodAnchor);

  if (error) {
    if (process.env.NODE_ENV === 'development') {
      console.warn('[QUEST] claim failed', error);
    }
    return { ok: false };
  }

  let rewardKind: QuestClaimResult['rewardKind'] = 'coins';
  if (questKey === 'complete_week_missions') rewardKind = 'chest';
  if (questKey === 'earn_monthly_coins') rewardKind = 'badge';

  const rewardLabel =
    questKey === 'complete_week_missions' && weeklyQuestReward?.rewardName
      ? weeklyQuestReward.rewardName
      : def.rewardLabel;
  const rewardImage =
    weeklyQuestReward?.rewardSvgUrl?.trim() ||
    weeklyQuestReward?.rewardImageUrl?.trim() ||
    null;

  if (questKey === 'complete_week_missions' && weeklyQuestReward) {
    const cmsKind =
      weeklyQuestReward.rewardKind === 'badge'
        ? 'badge'
        : weeklyQuestReward.rewardKind === 'coins'
          ? 'coins'
          : 'item';
    if (cmsKind === 'badge') rewardKind = 'badge';
    else if (cmsKind === 'coins') rewardKind = 'coins';
    else rewardKind = 'chest';

    const claimResult = await claimParticipantReward({
      participantId,
      rewardKey: `weekly-quest-${weekId}`,
      rewardName: weeklyQuestReward.rewardName,
      rewardKind: cmsKind,
      badgeName: cmsKind === 'badge' ? weeklyQuestReward.rewardName : undefined,
      itemName: cmsKind === 'item' ? weeklyQuestReward.rewardName : undefined,
      characterId: def.key,
      characterName: def.title,
      missionTitle: weeklyQuestReward.rewardName,
      coinsAwarded: weeklyQuestReward.coinsAwarded,
      weekId,
      imageSrc: rewardImage,
    });

    if (claimResult.ok && !claimResult.alreadyClaimed) {
      triggerParentPush({
        trigger: 'reward_ready_to_claim',
        childId: participantId,
        dedupeKey: buildRewardReadyPushDedupeKey(participantId, `weekly-quest:${weekId}`),
      });
    }

    return {
      ok: claimResult.ok,
      alreadyClaimed: claimResult.alreadyClaimed,
      coinsAwarded: claimResult.coinsAwarded,
      newCoinTotal: claimResult.newCoinTotal,
      rewardLabel,
      rewardKind,
      imageSrc: claimResult.imageSrc ?? rewardImage,
    };
  }

  if (rewardKind !== 'coins') {
    const granted = await grantQuestInventoryReward(participantId, weekId, questKey, def);
    if (!granted) return { ok: false };
  }

  if (def.rewardCoins > 0) {
    const records = await readPlayerRecords(participantId);
    const nextTotal = (records?.wallet?.total_coins ?? 0) + def.rewardCoins;
    await savePlayerWallet(participantId, nextTotal);
    return {
      ok: true,
      coinsAwarded: def.rewardCoins,
      newCoinTotal: nextTotal,
      rewardLabel,
      rewardKind,
      imageSrc: rewardImage,
    };
  }

  return { ok: true, coinsAwarded: 0, rewardLabel, rewardKind, imageSrc: rewardImage };
}
