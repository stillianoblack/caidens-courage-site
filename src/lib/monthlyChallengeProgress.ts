import type { AdventureModuleRecord } from '../types/adventureModule';
import type { AdventureMonthRecord } from '../types/adventureMonth';
import type { WeekProgressOptions } from './weekBadgeProgression';
import { resolveFullyCompletedWeekNumbers } from './adventureWeekCompletion';
import { fetchCompletedMissionIdsByWeek } from './adventureWeekProgress';
import { isWeekFullyComplete } from './weekBadgeProgression';
import { readPlayerRecords, savePlayerWallet } from './playerRecordApi';
import { listRewardClaims, writeRewardClaim } from './rewardClaimApi';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { trackKitMonth1GraduateForStudent } from './kitIntegration';

export const MONTH_CHALLENGE_REWARD_KEY_PREFIX = 'month:';

export type MonthlyChallengeConfig = {
  monthNumber: number;
  weekNumbers: readonly number[];
  title: string;
  tagline: string;
  description: string;
  monthlyBadgeName: string;
  certificateName: string;
  bonusCoins: number;
};

export const MONTH_1_CHALLENGE: MonthlyChallengeConfig = {
  monthNumber: 1,
  weekNumbers: [1, 2, 3, 4],
  title: 'Month 1 Challenge',
  tagline: 'Are you up for the Focus Flame Challenge?',
  description:
    'Complete all 4 weekly adventures to earn your Focus Flame Champion Certificate.',
  monthlyBadgeName: 'Focus Flame Champion Badge',
  certificateName: 'Focus Flame Champion Certificate',
  bonusCoins: 50,
};

export type MonthlyChallengeProgress = {
  monthNumber: number;
  title: string;
  tagline: string;
  description: string;
  monthlyBadgeName: string;
  certificateName: string;
  weeksCompleted: number;
  weeksTotal: number;
  monthChallengeStarted: boolean;
  monthChallengeCompleted: boolean;
  certificateEarned: boolean;
  monthlyBadgeEarned: boolean;
  completedWeekNumbers: number[];
};

export function monthChallengeStartedKey(monthNumber: number): string {
  return `${MONTH_CHALLENGE_REWARD_KEY_PREFIX}${monthNumber}:started`;
}

export function monthChallengeCompletedKey(monthNumber: number): string {
  return `${MONTH_CHALLENGE_REWARD_KEY_PREFIX}${monthNumber}:complete`;
}

export function monthCertificateKey(monthNumber: number): string {
  return `${MONTH_CHALLENGE_REWARD_KEY_PREFIX}${monthNumber}:certificate`;
}

export function monthBadgeKey(monthNumber: number): string {
  return `${MONTH_CHALLENGE_REWARD_KEY_PREFIX}${monthNumber}:badge`;
}

export function deriveMonthlyChallengeProgress(
  monthConfig: MonthlyChallengeConfig,
  completedMissionIds: readonly string[],
  earnedClaimKeys: ReadonlySet<string> = new Set(),
  options: WeekProgressOptions = {},
  completedWeekNumbers?: readonly number[],
): MonthlyChallengeProgress {
  const resolvedCompletedWeekNumbers =
    completedWeekNumbers ??
    monthConfig.weekNumbers.filter((week) =>
      isWeekFullyComplete(week, completedMissionIds, options),
    );
  const weeksCompleted = resolvedCompletedWeekNumbers.length;
  const weeksTotal = monthConfig.weekNumbers.length;
  const allCanonicalWeeksComplete = weeksCompleted >= weeksTotal;
  const hasMonthMissionActivity = completedMissionIds.some((missionId) => {
    const weekMatch = /-week-(\d+)$/.exec(missionId);
    if (weekMatch) {
      const week = Number.parseInt(weekMatch[1], 10);
      return monthConfig.weekNumbers.includes(week);
    }
    return monthConfig.weekNumbers.includes(1);
  });
  const monthChallengeStarted =
    earnedClaimKeys.has(monthChallengeStartedKey(monthConfig.monthNumber)) ||
    hasMonthMissionActivity;
  // Certificate + month completion follow canonical weekly adventure completion only.
  // Claim keys may exist from legacy sync but must not unlock the certificate early.
  const monthChallengeCompleted = allCanonicalWeeksComplete;
  const certificateEarned = allCanonicalWeeksComplete;
  const monthlyBadgeEarned = allCanonicalWeeksComplete;

  return {
    monthNumber: monthConfig.monthNumber,
    title: monthConfig.title,
    tagline: monthConfig.tagline,
    description: monthConfig.description,
    monthlyBadgeName: monthConfig.monthlyBadgeName,
    certificateName: monthConfig.certificateName,
    weeksCompleted: Math.min(weeksCompleted, weeksTotal),
    weeksTotal,
    monthChallengeStarted,
    monthChallengeCompleted,
    certificateEarned,
    monthlyBadgeEarned,
    completedWeekNumbers: [...resolvedCompletedWeekNumbers],
  };
}

export function resolveMonthChallengeConfig(
  monthNumber = 1,
  cmsMonth?: AdventureMonthRecord | null,
): MonthlyChallengeConfig {
  if (cmsMonth && cmsMonth.month_number === monthNumber) {
    const requiredWeeks = cmsMonth.certificate_required_weeks || 4;
    const weekNumbers = Array.from({ length: requiredWeeks }, (_, index) => {
      return (monthNumber - 1) * requiredWeeks + index + 1;
    });
    return {
      monthNumber,
      weekNumbers,
      title: `Month ${monthNumber} Challenge`,
      tagline: cmsMonth.month_subtitle || `Month ${monthNumber}`,
      description:
        cmsMonth.month_description ||
        `Complete all ${requiredWeeks} weekly adventures to earn your ${cmsMonth.certificate_title || 'monthly certificate'}.`,
      monthlyBadgeName: cmsMonth.certificate_reward_name || `Month ${monthNumber} Badge`,
      certificateName: cmsMonth.certificate_title || `Month ${monthNumber} Certificate`,
      bonusCoins: monthNumber === 1 ? MONTH_1_CHALLENGE.bonusCoins : 0,
    };
  }

  if (monthNumber === 1) return MONTH_1_CHALLENGE;
  return {
    ...MONTH_1_CHALLENGE,
    monthNumber,
    title: `Month ${monthNumber} Challenge`,
    weekNumbers: Array.from({ length: 4 }, (_, index) => (monthNumber - 1) * 4 + index + 1),
  };
}

export function resolveCertificateImageUrl(
  modules: AdventureModuleRecord[],
  monthNumber = 1,
): string | null {
  const weekModule = modules.find((module) => module.week_number === monthNumber * 4);
  const fallback = modules.find((module) => module.week_number === 4);
  const module = weekModule ?? fallback;
  return module?.certificate_pdf_or_image_url?.trim() || null;
}

async function fetchMonthClaimKeys(participantId: string): Promise<Set<string>> {
  try {
    const rows = await listRewardClaims(participantId);
    return new Set(
      rows
        .map((row) => row.reward_key.trim())
        .filter((key) => key.startsWith(MONTH_CHALLENGE_REWARD_KEY_PREFIX)),
    );
  } catch {
    return new Set();
  }
}

export async function getMonthlyChallengeProgress(
  childId: string,
  monthNumber = 1,
  completedMissionIds?: readonly string[],
  options: WeekProgressOptions & { cmsModules?: AdventureModuleRecord[] } = {},
): Promise<MonthlyChallengeProgress> {
  const participantId = childId.trim();
  const config = resolveMonthChallengeConfig(monthNumber);
  if (!participantId) {
    return deriveMonthlyChallengeProgress(config, [], new Set(), options);
  }

  const paths = options.paths;
  const cmsModules = options.cmsModules ?? [];

  const [completedByWeek, missionIds, claimKeys] = await Promise.all([
    fetchCompletedMissionIdsByWeek(participantId),
    completedMissionIds
      ? Promise.resolve([...completedMissionIds])
      : import('./weeklyBadgeUnlock').then((mod) =>
          mod.fetchParticipantCompletedMissionIds(participantId),
        ),
    fetchMonthClaimKeys(participantId),
  ]);

  const resolvedMissionIds = completedMissionIds ?? missionIds;
  const completedWeekNumbers =
    cmsModules.length > 0 && paths
      ? resolveFullyCompletedWeekNumbers({
          completedByWeek,
          cmsModules: [...cmsModules],
          paths,
        }).filter((week) => config.weekNumbers.includes(week))
      : undefined;

  return deriveMonthlyChallengeProgress(
    config,
    resolvedMissionIds,
    claimKeys,
    options,
    completedWeekNumbers,
  );
}

export async function syncMonthlyChallengeRewards(
  participantId: string,
  completedMissionIds: readonly string[],
): Promise<MonthlyChallengeProgress> {
  const config = MONTH_1_CHALLENGE;
  const claimKeys = await fetchMonthClaimKeys(participantId);
  const progress = deriveMonthlyChallengeProgress(config, completedMissionIds, claimKeys);

  if (!isSupabaseConfigured() || !supabase) return progress;

  const claimsToWrite: Array<{ reward_key: string; reward_name: string }> = [];
  const certificateNewlyEarned =
    progress.certificateEarned && !claimKeys.has(monthCertificateKey(config.monthNumber));

  if (progress.monthChallengeStarted && !claimKeys.has(monthChallengeStartedKey(config.monthNumber))) {
    claimsToWrite.push({
      reward_key: monthChallengeStartedKey(config.monthNumber),
      reward_name: config.title,
    });
  }

  if (progress.monthChallengeCompleted) {
    if (!claimKeys.has(monthChallengeCompletedKey(config.monthNumber))) {
      claimsToWrite.push({
        reward_key: monthChallengeCompletedKey(config.monthNumber),
        reward_name: config.title,
      });
    }
    if (!claimKeys.has(monthCertificateKey(config.monthNumber))) {
      claimsToWrite.push({
        reward_key: monthCertificateKey(config.monthNumber),
        reward_name: config.certificateName,
      });
    }
    if (!claimKeys.has(monthBadgeKey(config.monthNumber))) {
      claimsToWrite.push({
        reward_key: monthBadgeKey(config.monthNumber),
        reward_name: config.monthlyBadgeName,
      });
    }
  }

  for (const claim of claimsToWrite) {
    const saved = await writeRewardClaim(participantId, claim.reward_key, claim.reward_name);
    if (!saved) console.warn('[MONTHLY_CHALLENGE] Failed to write claim');
  }

  if (certificateNewlyEarned) {
    void trackKitMonth1GraduateForStudent({
      participantId,
      metadata: {
        month_number: config.monthNumber,
        source: 'sync_monthly_challenge_rewards',
      },
    });
  }

  if (progress.monthChallengeCompleted && config.bonusCoins > 0) {
    const bonusKey = `${MONTH_CHALLENGE_REWARD_KEY_PREFIX}${config.monthNumber}:bonus-coins`;
    if (!claimKeys.has(bonusKey)) {
      const records = await readPlayerRecords(participantId);
      const current = records?.wallet?.total_coins ?? 0;
      await savePlayerWallet(participantId, current + config.bonusCoins);
      await writeRewardClaim(participantId, bonusKey, `${config.bonusCoins} Focus Coins`);
    }
  }

  return getMonthlyChallengeProgress(participantId, config.monthNumber, completedMissionIds);
}
