import { familyCompatibilityHeaders } from './familyPortalChildrenApi';

export type FamilyMembershipSummary = {
  state: 'active' | 'expired' | 'claim' | 'explore' | 'program';
  bundleLabel: string | null;
  accessThrough: string | null;
  claimAvailable: boolean;
};

export const EXPLORE_MEMBERSHIP: FamilyMembershipSummary = {
  state: 'explore',
  bundleLabel: null,
  accessThrough: null,
  claimAvailable: false,
};

export function formatAccessThrough(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export async function readFamilyMembership(): Promise<FamilyMembershipSummary> {
  let headers: Record<string, string>;
  try {
    headers = familyCompatibilityHeaders();
  } catch {
    return EXPLORE_MEMBERSHIP;
  }
  const response = await fetch('/.netlify/functions/academy-family-membership', {
    method: 'POST',
    headers,
    body: '{}',
  });
  if (!response.ok) return EXPLORE_MEMBERSHIP;
  const payload = (await response.json()) as Partial<FamilyMembershipSummary>;
  if (
    payload.state !== 'active' &&
    payload.state !== 'expired' &&
    payload.state !== 'claim' &&
    payload.state !== 'explore' &&
    payload.state !== 'program'
  ) {
    return EXPLORE_MEMBERSHIP;
  }
  return {
    state: payload.state,
    bundleLabel: payload.bundleLabel ?? null,
    accessThrough: payload.accessThrough ?? null,
    claimAvailable: Boolean(payload.claimAvailable),
  };
}
