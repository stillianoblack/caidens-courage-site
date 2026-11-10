import { academyActorHeaders } from './academyActorHeaders';

export type RewardClaimRow = {
  reward_key: string;
  reward_name: string | null;
  claimed_at: string | null;
};

export async function listRewardClaims(participantId: string): Promise<RewardClaimRow[]> {
  const response = await fetch(
    `/.netlify/functions/academy-reward-claims?participantId=${encodeURIComponent(participantId)}`,
    {
      method: 'GET',
      credentials: 'include',
      headers: academyActorHeaders(),
    },
  );
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success || !Array.isArray(body.claims)) return [];
  return body.claims as RewardClaimRow[];
}

export async function writeRewardClaim(
  participantId: string,
  rewardKey: string,
  rewardName: string,
): Promise<boolean> {
  const response = await fetch('/.netlify/functions/academy-reward-claims', {
    method: 'POST',
    credentials: 'include',
    headers: { ...academyActorHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ participantId, rewardKey, rewardName }),
  });
  const body = await response.json().catch(() => null);
  return Boolean(response.ok && body?.success);
}
