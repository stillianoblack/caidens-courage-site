import type { ActivePilotProgram } from '../types/pilotProgram';
import { browserRuntimeHeaders } from './supabaseRuntimeContext';

export type PortalProgramAccessIntent = 'student' | 'parent' | 'facilitator';

export type PortalProgramAccessClaimContext = {
  participantId: string;
  childDisplayName: string;
  campProgramCode: string;
};

export type PortalProgramAccessResult =
  | {
      status: 'found';
      role: 'facilitator' | 'family';
      program: ActivePilotProgram;
      claimCodeContext?: PortalProgramAccessClaimContext;
      matchedStudentIds?: string[];
    }
  | { status: 'not_found' | 'invalid_credential' | 'verification_required' | 'unavailable' | 'error' };

export async function fetchPortalProgramAccess(input: {
  accessCode: string;
  intent?: PortalProgramAccessIntent;
  credential?: string;
  rememberDevice?: boolean;
  completeParentClaim?: boolean;
  verificationCode?: string;
}): Promise<PortalProgramAccessResult> {
  let response: Response;
  try {
    response = await fetch('/.netlify/functions/portal-program-access', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...browserRuntimeHeaders() },
      body: JSON.stringify({
        accessCode: input.accessCode,
        intent: input.intent,
        credential: input.credential,
        rememberDevice: input.rememberDevice,
        completeParentClaim: input.completeParentClaim,
        verificationCode: input.verificationCode,
      }),
    });
  } catch {
    return { status: 'unavailable' };
  }

  const body = await response.json().catch(() => null);
  if (response.status === 404) return { status: 'not_found' };
  if (response.status === 403 && body?.code === 'credential_not_connected') {
    return { status: 'invalid_credential' };
  }
  if (response.status === 403 && body?.code === 'verification_required') {
    return { status: 'verification_required' };
  }
  if (response.status === 403 && body?.code === 'account_recovery_required') {
    return { status: 'invalid_credential' };
  }
  if (response.status === 429 && body?.code === 'rate_limited') {
    return { status: 'error' };
  }
  if (!response.ok) return { status: response.status >= 500 ? 'unavailable' : 'error' };
  if (
    !body?.success ||
    !body?.program?.programCode ||
    !body?.program?.programName ||
    !['family', 'facilitator'].includes(body?.role)
  ) {
    return { status: 'error' };
  }

  return {
    status: 'found',
    role: body.role,
    program: body.program as ActivePilotProgram,
    ...(body.claimCodeContext ? { claimCodeContext: body.claimCodeContext } : {}),
    ...(Array.isArray(body.matchedStudentIds) ? { matchedStudentIds: body.matchedStudentIds } : {}),
  };
}
