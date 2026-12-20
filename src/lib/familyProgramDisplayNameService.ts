import {
  readActivePilotProgram,
  writeActivePilotProgram,
} from '../config/activePilotProgram';
import type { ActivePilotProgram } from '../types/pilotProgram';
import {
  readActiveFamilyContext,
  writeActiveFamilyContext,
} from '../config/portalContext';
import {
  readLastPilotProgramForRole,
  writeLastPilotProgram,
} from '../config/lastPilotProgram';
import { isSupabaseConfigured } from './supabaseClient';

export type ProgramDisplayNameUpdateResult =
  | { success: true; program: ActivePilotProgram }
  | { success: false; message: string };

function trimDisplayName(value: string): string {
  return value.trim();
}

export function buildProgramDisplayNameUpdatePayload(input: {
  displayName: string;
  groupName?: string;
}): { program_name: string; group_name?: string } {
  const programName = trimDisplayName(input.displayName);
  const payload: { program_name: string; group_name?: string } = {
    program_name: programName,
  };
  if (input.groupName !== undefined) {
    payload.group_name = trimDisplayName(input.groupName);
  }
  return payload;
}

/** Sync display-only fields in local session after a rename — identifiers unchanged. */
export function syncLocalProgramDisplayName(
  programCode: string,
  displayName: string,
  groupName?: string,
): void {
  const code = programCode.trim().toUpperCase();
  const programName = trimDisplayName(displayName);
  const shouldUpdateGroupName = groupName !== undefined;
  const resolvedGroupName = shouldUpdateGroupName ? trimDisplayName(groupName) : undefined;

  const active = readActivePilotProgram();
  if (active?.programCode.trim().toUpperCase() === code) {
    writeActivePilotProgram({
      ...active,
      programName,
      ...(shouldUpdateGroupName ? { groupName: resolvedGroupName ?? '' } : {}),
    });
  }

  const familyContext = readActiveFamilyContext();
  if (familyContext?.programCode.trim().toUpperCase() === code) {
    writeActiveFamilyContext({
      ...familyContext,
      programName,
      ...(shouldUpdateGroupName ? { groupName: resolvedGroupName ?? '' } : {}),
    });
  }

  for (const role of ['family', 'facilitator'] as const) {
    const last = readLastPilotProgramForRole(role);
    if (last?.program_code.trim().toUpperCase() !== code) continue;

    const updatedProgram: ActivePilotProgram = {
      ...last.program,
      programName,
      ...(shouldUpdateGroupName ? { groupName: resolvedGroupName ?? '' } : {}),
    };
    writeLastPilotProgram(
      updatedProgram,
      role,
      last.admin_email,
      last.last_access_code,
    );
  }
}

/**
 * Update display-only name fields by stable program_code.
 * Does not change program_code, access codes, or internal IDs.
 * Duplicate display names across programs are allowed.
 */
export async function updateProgramDisplayNameByCode(
  programCode: string,
  input: { displayName: string; groupName?: string },
): Promise<ProgramDisplayNameUpdateResult> {
  const code = programCode.trim().toUpperCase();
  const programName = trimDisplayName(input.displayName);

  if (!code || !programName) {
    return { success: false, message: 'Display name is required.' };
  }

  if (programName.length > 80) {
    return { success: false, message: 'Display name must be 80 characters or fewer.' };
  }

  const shouldUpdateGroupName = input.groupName !== undefined;
  const groupName = shouldUpdateGroupName ? trimDisplayName(input.groupName ?? '') : undefined;

  if (!isSupabaseConfigured()) {
    const active = readActivePilotProgram();
    if (active?.programCode.trim().toUpperCase() === code) {
      const updated: ActivePilotProgram = {
        ...active,
        programName,
        groupName: shouldUpdateGroupName ? groupName ?? '' : active.groupName,
      };
      syncLocalProgramDisplayName(code, programName, shouldUpdateGroupName ? groupName : undefined);
      return { success: true, program: updated };
    }
    return { success: false, message: 'Supabase is not configured.' };
  }

  const { campCompatibilityHeaders, hasCampCompatibilitySession } = await import('./campChildSessionApi');
  const { familyCompatibilityHeaders, hasFamilyCompatibilitySession } = await import('./familyPortalChildrenApi');
  const { browserRuntimeHeaders } = await import('./supabaseRuntimeContext');
  const headers = hasFamilyCompatibilitySession()
    ? familyCompatibilityHeaders()
    : hasCampCompatibilitySession()
      ? campCompatibilityHeaders()
      : { 'Content-Type': 'application/json', ...browserRuntimeHeaders() };

  const response = await fetch('/.netlify/functions/facilitator-rename-program', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({
      oldProgramCode: code,
      newProgramCode: code,
      programName,
      groupName: shouldUpdateGroupName ? groupName ?? '' : undefined,
    }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    return { success: false, message: payload?.message || payload?.code || 'Program name update failed.' };
  }

  syncLocalProgramDisplayName(
    code,
    programName,
    shouldUpdateGroupName ? groupName : undefined,
  );

  const active = readActivePilotProgram();
  if (active?.programCode.trim().toUpperCase() === code) {
    return {
      success: true,
      program: {
        ...active,
        programName,
        groupName: shouldUpdateGroupName ? groupName ?? '' : active.groupName,
      },
    };
  }

  return {
    success: true,
    program: {
      programCode: code,
      programName,
      programType: 'Camp / Youth Program',
      adminFirstName: '',
      adminEmail: '',
      estimatedStudents: 0,
      ageRange: 'Mixed Ages',
      groupName: shouldUpdateGroupName ? groupName ?? '' : '',
      familyAccessCode: '',
      facilitatorAccessCode: null,
      pricingTier: 'camp_pilot',
      paymentStatus: 'paid',
      pilotStatus: 'active',
      agreedAt: '',
    },
  };
}
