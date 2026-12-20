import type { PilotProgramRecord } from '../types/pilotProgram';
import { updateProgramDisplayNameByCode } from './familyProgramDisplayNameService';
import { renamePilotProgramTransaction } from './renamePilotProgramTransaction';
import { postAdminFunction } from './adminAuthorizedApi';

export type PilotCleanupTableCount = {
  table: string;
  count: number;
  note?: string;
};

export type PilotCleanupPreview = {
  programCode: string;
  programName: string;
  pilotStatus: string;
  canArchive: boolean;
  canDelete: boolean;
  canRegenerateCodes: boolean;
  canChangePortalType: boolean;
  protectionLevel: string;
  archiveColumnsAvailable: boolean;
  tables: PilotCleanupTableCount[];
  error?: string;
};

export type PilotArchiveResult = {
  success: boolean;
  message: string;
};

function emptyPreview(programCode: string, error: string): PilotCleanupPreview {
  return {
    programCode,
    programName: '',
    pilotStatus: '',
    canArchive: false,
    canDelete: false,
    canRegenerateCodes: false,
    canChangePortalType: false,
    protectionLevel: 'testing',
    archiveColumnsAvailable: false,
    tables: [],
    error,
  };
}

export async function fetchPilotProgramAdminStats(programCode: string): Promise<PilotCleanupTableCount[]> {
  const preview = await previewPilotCleanup(programCode);
  return preview.tables;
}

export async function previewPilotCleanup(programCode: string): Promise<PilotCleanupPreview> {
  const code = programCode.trim().toUpperCase();
  if (!code) return emptyPreview('', 'Program code is required.');
  const result = await postAdminFunction<PilotCleanupPreview>('/.netlify/functions/admin-pilot-cleanup', {
    action: 'preview',
    programCode: code,
  });
  if (!result.payload) return emptyPreview(code, 'Admin cleanup is unavailable.');
  return result.payload;
}

async function mutateCleanup(action: string, programCode: string, extra: Record<string, unknown> = {}): Promise<PilotArchiveResult> {
  const code = programCode.trim().toUpperCase();
  if (!code) return { success: false, message: 'Program code is required.' };
  const result = await postAdminFunction<PilotArchiveResult>('/.netlify/functions/admin-pilot-cleanup', {
    action,
    programCode: code,
    ...extra,
  });
  if (!result.payload) return { success: false, message: 'Admin cleanup is unavailable.' };
  return {
    success: Boolean(result.payload.success),
    message: result.payload.message || (result.ok ? 'Updated.' : 'Admin cleanup failed.'),
  };
}

export async function archivePilotProgram(programCode: string): Promise<PilotArchiveResult> {
  return mutateCleanup('archive', programCode);
}

export async function restorePilotProgram(programCode: string): Promise<PilotArchiveResult> {
  return mutateCleanup('restore', programCode);
}

export async function deletePilotProgramPermanently(programCode: string): Promise<PilotArchiveResult> {
  return mutateCleanup('delete', programCode);
}

export async function updatePilotProgramDisplayName(
  programCode: string,
  input: { programName: string; groupName?: string },
): Promise<PilotArchiveResult> {
  const result = await updateProgramDisplayNameByCode(programCode, {
    displayName: input.programName,
    groupName: input.groupName,
  });
  if (!result.success) {
    return { success: false, message: result.message };
  }
  return { success: true, message: 'Program name updated successfully.' };
}

export async function updatePilotProgramIdentityTransaction(
  oldProgramCode: string,
  input: {
    newProgramCode: string;
    programName?: string;
    groupName?: string;
    familyAccessCode?: string;
    facilitatorAccessCode?: string | null;
  },
): Promise<PilotArchiveResult> {
  const result = await renamePilotProgramTransaction({
    oldProgramCode,
    newProgramCode: input.newProgramCode,
    programName: input.programName,
    groupName: input.groupName,
    familyAccessCode: input.familyAccessCode,
    facilitatorAccessCode: input.facilitatorAccessCode,
  });

  if (!result.success) {
    return { success: false, message: result.message };
  }

  return { success: true, message: 'Program identity updated successfully.' };
}

export async function updatePilotProgramEstimatedRange(
  programCode: string,
  estimatedStudentCountRange: string | null,
): Promise<PilotArchiveResult> {
  return mutateCleanup('estimated_range', programCode, { estimatedStudentCountRange });
}

export async function updatePilotProgramProtectionLevel(
  programCode: string,
  protectionLevel: string,
): Promise<PilotArchiveResult> {
  return mutateCleanup('protection_level', programCode, { protectionLevel });
}

export function filterProgramsForSearch(
  programs: PilotProgramRecord[],
  query: string,
): PilotProgramRecord[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return programs;

  return programs.filter((program) => {
    const haystack = [
      program.program_code,
      program.program_name,
      program.admin_email,
      program.group_name,
      program.family_access_code,
      program.facilitator_access_code,
      program.program_type,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(needle);
  });
}
