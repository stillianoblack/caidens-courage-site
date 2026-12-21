import { campCompatibilityHeaders, hasCampCompatibilitySession } from './campChildSessionApi';
import { familyCompatibilityHeaders, hasFamilyCompatibilitySession } from './familyPortalChildrenApi';

export function engagementDispatchHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    if (hasFamilyCompatibilitySession()) Object.assign(headers, familyCompatibilityHeaders());
  } catch {
    /* family session is optional for admin and journey-proof calls */
  }
  try {
    if (hasCampCompatibilitySession()) Object.assign(headers, campCompatibilityHeaders());
  } catch {
    /* facilitator session is optional for family and admin calls */
  }
  return headers;
}

export async function postEngagementDispatch(body: Record<string, unknown>): Promise<Response> {
  return fetch('/.netlify/functions/portal-engagement-dispatch', {
    method: 'POST',
    credentials: 'include',
    headers: engagementDispatchHeaders(),
    body: JSON.stringify(body),
  });
}
