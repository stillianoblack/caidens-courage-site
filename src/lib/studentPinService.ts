import { generateFamilyClaimCode } from './familyClaimCode';
import { logSecurityAudit } from './securityAuditLog';
import {
  generateStudentPin,
  hashStudentPin,
  type StoredPinHash,
} from './studentPinCrypto';
import { isValidSupabaseParticipantId } from './pilotTrackingService';
import { isSupabaseConfigured } from './supabaseClient';
import { browserRuntimeHeaders } from './supabaseRuntimeContext';

export type ParentConnectionStatus = 'unclaimed' | 'invited' | 'connected';

export type StudentPinAssignment = {
  pin: string;
  hash: string;
  fingerprint: string;
};

export type StudentAccessFields = {
  student_pin_enabled: boolean;
  parent_connection_status: ParentConnectionStatus;
  family_claim_code: string | null;
  hasPin: boolean;
  pinLastRotatedAt: string | null;
};

export async function generateUniqueStudentPin(
  programCode: string,
  _exceptParticipantId?: string,
): Promise<StudentPinAssignment> {
  const code = programCode.trim();
  const pin = generateStudentPin(4);
  const stored = await hashStudentPin(code, pin);
  return { pin, hash: stored.hash, fingerprint: stored.fingerprint };
}

async function parseNetlifyJsonResponse<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function studentPinRequestHeaders(): Promise<Record<string, string>> {
  const { hasFamilyCompatibilitySession, familyCompatibilityHeaders } = await import('./familyPortalChildrenApi');
  const { hasCampCompatibilitySession, campCompatibilityHeaders } = await import('./campChildSessionApi');
  if (hasFamilyCompatibilitySession()) return familyCompatibilityHeaders();
  if (hasCampCompatibilitySession()) return campCompatibilityHeaders();
  return {
    'Content-Type': 'application/json',
    ...browserRuntimeHeaders(),
  };
}

export async function assignStudentPinToParticipant(input: {
  participantId: string;
  programCode: string;
}): Promise<{ pin: string } | { error: string }> {
  return resetStudentPinViaFunction({
    participantId: input.participantId,
    programCode: input.programCode,
  });
}

export async function ensureFamilyClaimCodeForParticipant(input: {
  participantId: string;
}): Promise<{ code: string } | { error: string }> {
  if (!isSupabaseConfigured()) {
    return { error: 'Supabase is not configured.' };
  }

  const participantId = input.participantId.trim();
  if (!isValidSupabaseParticipantId(participantId)) {
    return { error: 'Invalid participant id.' };
  }

  try {
    const response = await fetch('/.netlify/functions/facilitator-student-claim-code', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...browserRuntimeHeaders() },
      body: JSON.stringify({ participantId, action: 'reveal' }),
    });
    const payload = (await response.json().catch(() => null)) as { success?: boolean; claimCode?: string } | null;
    if (!response.ok || !payload?.success || !payload.claimCode) {
      return { error: 'Could not retrieve the family claim code.' };
    }
    return { code: payload.claimCode };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not ensure family claim code.';
    return { error: message };
  }
}

export async function resetStudentPinViaFunction(input: {
  participantId: string;
  programCode: string;
  parentEmail?: string;
  actorRole?: 'facilitator' | 'parent';
}): Promise<{ pin: string } | { error: string }> {
  const participantId = input.participantId.trim();
  const programCode = input.programCode.trim();
  if (!participantId || !programCode) {
    console.warn('[RESET_STUDENT_PIN_CLIENT]', {
      missingParticipantId: !participantId,
      missingProgramCode: !programCode,
      participantId: participantId || null,
      programCode: programCode || null,
    });
    return { error: 'Missing participant or program.' };
  }

  try {
    const response = await fetch('/.netlify/functions/reset-student-pin', {
      method: 'POST',
      credentials: 'include',
      headers: await studentPinRequestHeaders(),
      body: JSON.stringify({
        participantId: input.participantId.trim(),
        programCode: input.programCode.trim(),
        parentEmail: input.parentEmail?.trim() || undefined,
        actorRole: input.actorRole || 'facilitator',
      }),
    });

    const payload = (await response.json()) as { success?: boolean; pin?: string; error?: string };
    if (!response.ok || !payload.success || !payload.pin) {
      return { error: payload.error || 'Could not reset PIN.' };
    }

    logSecurityAudit('pin_reset', {
      participant_id: input.participantId.trim(),
      program_code: input.programCode.trim(),
    });

    return { pin: payload.pin };
  } catch {
    return { error: 'Could not reset PIN.' };
  }
}

export async function revealStudentPinViaFunction(input: {
  participantId: string;
  programCode: string;
  parentEmail?: string;
  actorRole?: 'facilitator' | 'parent';
}): Promise<{ pin: string } | { error: string; needsRefresh?: boolean }> {
  try {
    const response = await fetch('/.netlify/functions/reveal-student-pin', {
      method: 'POST',
      credentials: 'include',
      headers: await studentPinRequestHeaders(),
      body: JSON.stringify({
        participantId: input.participantId.trim(),
        programCode: input.programCode.trim(),
        parentEmail: input.parentEmail?.trim() || undefined,
        actorRole: input.actorRole || 'facilitator',
      }),
    });

    const payload = await parseNetlifyJsonResponse<{
      success?: boolean;
      pin?: string;
      error?: string;
    }>(response);

    if (!payload) {
      return { error: 'Could not reveal PIN. Try again.' };
    }

    if (!response.ok || !payload.success || !payload.pin) {
      if (response.status === 409) {
        return {
          error: payload.error || 'PIN needs refresh. Generate a new PIN below.',
          needsRefresh: true,
        };
      }
      if (response.status >= 400 && response.status < 500 && payload.error) {
        return { error: payload.error };
      }
      return { error: payload.error || 'Could not reveal PIN. Try again.' };
    }

    logSecurityAudit('pin_revealed', {
      participant_id: input.participantId.trim(),
      program_code: input.programCode.trim(),
      actor_role: input.actorRole || 'facilitator',
    });

    return { pin: payload.pin };
  } catch {
    return { error: 'Could not reveal PIN. Try again.' };
  }
}

export async function copyStudentPinWithAudit(input: {
  pin: string;
  participantId: string;
  programCode: string;
}): Promise<boolean> {
  const pin = input.pin.trim();
  if (!pin) return false;

  let copied = copyTextToClipboard(pin);

  if (!copied) {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(pin);
        copied = true;
      }
    } catch {
      copied = false;
    }
  }

  if (copied) {
    logSecurityAudit('pin_copied', {
      participant_id: input.participantId.trim(),
      program_code: input.programCode.trim(),
    });
  }
  return copied;
}

/** Works on iOS Safari where async clipboard API loses the user-gesture context. */
export function copyTextToClipboard(text: string): boolean {
  const value = text.trim();
  if (!value) return false;

  try {
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, value.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export async function verifyStudentPinLogin(input: {
  programCode: string;
  pin: string;
  firstNameHint?: string;
}): Promise<
  | { success: true; participantId: string; displayName: string; programCode: string }
  | { success: false; error: string }
> {
  try {
    const response = await fetch('/.netlify/functions/verify-student-pin', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...browserRuntimeHeaders() },
      body: JSON.stringify({
        programCode: input.programCode.trim(),
        pin: input.pin.trim(),
        firstNameHint: input.firstNameHint?.trim() || undefined,
      }),
    });

    const payload = await parseNetlifyJsonResponse<{
      success?: boolean;
      participantId?: string;
      displayName?: string;
      programCode?: string;
      error?: string;
    }>(response);

    if (!response.ok || !payload?.success || !payload.participantId) {
      return { success: false, error: payload?.error || 'Program code or PIN did not match.' };
    }

    return {
      success: true,
      participantId: payload.participantId,
      displayName: payload.displayName || 'Player',
      programCode: payload.programCode || input.programCode.trim(),
    };
  } catch {
    return { success: false, error: 'Program code or PIN did not match.' };
  }
}

export function participantHasPin(row: {
  student_pin_hash?: string | null;
  student_pin_fingerprint?: string | null;
}): boolean {
  return Boolean(row.student_pin_hash?.trim() || row.student_pin_fingerprint?.trim());
}

export async function fetchParticipantPinFingerprint(_participantId: string): Promise<string | null> {
  return null;
}

export function resolveParentConnectionStatus(input: {
  parentConnectionStatus?: string | null;
  linkClaimed?: boolean;
  hasParentEmail?: boolean;
}): ParentConnectionStatus {
  if (input.linkClaimed && input.hasParentEmail) {
    return 'connected';
  }
  if (input.hasParentEmail) {
    return 'invited';
  }
  return 'unclaimed';
}

export function parentConnectionStatusLabel(status: ParentConnectionStatus): string {
  switch (status) {
    case 'connected':
      return 'Connected';
    case 'invited':
      return 'Invited';
    default:
      return 'Parent not connected';
  }
}

export async function fetchStudentAccessFieldsByIds(
  participantIds: string[],
): Promise<Map<string, StudentAccessFields>> {
  const map = new Map<string, StudentAccessFields>();
  if (!participantIds.length) {
    return map;
  }

  const { fetchAuthorizedAccessFields, hasAuthorizedAcademySession } = await import('./portalAcademyRecordsApi');
  if (hasAuthorizedAcademySession()) {
    try {
      const rows = await fetchAuthorizedAccessFields(participantIds);
      for (const row of rows) {
        map.set(row.id, {
          student_pin_enabled: row.student_pin_enabled !== false,
          parent_connection_status: (row.parent_connection_status || 'unclaimed') as ParentConnectionStatus,
          family_claim_code: null,
          hasPin: row.hasPin === true,
          pinLastRotatedAt: row.pinLastRotatedAt,
        });
      }
      return map;
    } catch {
      return map;
    }
  }

  return map;
}

export type StudentPinBootstrapPayload = {
  student_pin_hash: string;
  student_pin_fingerprint: string;
  student_pin_reveal_value: string;
  student_pin_enabled: boolean;
  student_pin_last_rotated_at: string;
  family_claim_code?: string;
  family_claim_code_created_at?: string;
  family_claim_code_expires_at?: string;
  parent_connection_status?: ParentConnectionStatus;
  guardian_email?: string | null;
  guardian_phone?: string | null;
};

export async function buildStudentPinBootstrapFields(input: {
  programCode: string;
  parentConnectionStatus: ParentConnectionStatus;
  guardianEmail?: string | null;
  guardianPhone?: string | null;
}): Promise<{ fields: StudentPinBootstrapPayload; pin: string; claimCode: string }> {
  const assignment = await generateUniqueStudentPin(input.programCode);
  const claimCode = generateFamilyClaimCode();
  const now = new Date().toISOString();

  return {
    pin: assignment.pin,
    claimCode,
    fields: {
      student_pin_hash: assignment.hash,
      student_pin_fingerprint: assignment.fingerprint,
      student_pin_reveal_value: assignment.pin,
      student_pin_enabled: true,
      student_pin_last_rotated_at: now,
      family_claim_code: claimCode,
      family_claim_code_created_at: now,
      family_claim_code_expires_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      parent_connection_status: input.parentConnectionStatus,
      guardian_email: input.guardianEmail ?? null,
      guardian_phone: input.guardianPhone ?? null,
    },
  };
}

export type { StoredPinHash };
