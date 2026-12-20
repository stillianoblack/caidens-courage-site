import { readActiveChildParticipantId } from '../config/activeChildParticipant';
import { readActivePilotProgram } from '../config/activePilotProgram';
import { loadB4BaselineState } from './b4BaselineCheckStorage';
import {
  logTrackingSaveBlocked,
  resolveTrackingProgramCode,
} from './activeProgramContext';
import {
  logProgramAssignmentAudit,
  logProgramAssignmentSave,
  shouldForceFamilyProgramResolution,
} from './portalProgramAssignment';
import type { FormalAssessmentType } from '../types/moduleTracking';
import { PORTAL_CONNECTION_ERROR_MESSAGE } from './portalAccessCodes';
import { DASHBOARD_FETCH_TIMEOUT_MS, withTimeout } from './fetchWithTimeout';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import {
  appendLocalAssessmentV2Result,
  appendLocalModuleResult,
  countLocalModuleAttempts,
  createLocalParticipant,
  findLocalAdultParticipant,
  findLocalStudentParticipant,
  loadLocalAssessmentV2Results,
  loadLocalModuleResults,
  saveLocalParticipant,
  type LocalAssessmentV2Record,
  type LocalModuleResultRecord,
  type LocalParticipantRecord,
} from './pilotTrackingLocalStorage';
import {
  logTrackingSave,
  logTrackingSaveError,
} from './trackingSaveLog';

export type TrackingSubmitResult = {
  success: boolean;
  source: 'supabase' | 'local';
  message?: string;
  participantId?: string;
  recordId?: string;
};

export type ParticipantPayload = {
  nickname?: string;
  first_name?: string;
  email?: string;
  role: string;
  adult_role?: string;
  program_code?: string;
  program_name?: string;
  group_name?: string;
  organization?: string;
  child_age_range?: string;
  email_opt_in?: boolean;
  /** When known, look up this participant before nickname/first_name matching. */
  participant_id?: string;
};

export type FindOrCreateParticipantOptions = {
  /** Enables detailed [PARTICIPANT_UPSERT_DIAGNOSTIC] logs (e.g. child_profile). */
  diagnosticTag?: string;
};

export type EnsureStudentParticipantInput = {
  participantId?: string;
  firstName?: string;
  nickname?: string;
  groupName?: string;
};

export type EnsureStudentParticipantResult = {
  participantId: string;
  firstName: string;
  nickname: string;
  programCode: string;
  source: 'supabase' | 'local';
};

export type ExistingStudentParticipantResolutionInput = {
  participantId?: string | null;
  programCode: string;
  nickname?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  groupName?: string | null;
  parentEmail?: string | null;
  familyProgramCode?: string | null;
  diagnosticTag?: string;
};

export type ExistingStudentParticipantResolution = {
  participantId: string;
  reason: 'participant_id' | 'family_link' | 'student_identity';
  duplicateCandidateIds: string[];
};

export type ModuleResultPayload = {
  participant_id: string;
  role: string;
  program_code: string;
  group_name?: string;
  module_id: string;
  module_title: string;
  character: string;
  skill_area?: string;
  score: number;
  max_score: number;
  percent_score?: number;
  time_spent_seconds?: number;
  attempt_number?: number;
  answers_json?: Record<string, unknown>;
  completed_at?: string;
};

export type AssessmentResultV2Payload = {
  participant_id: string;
  role: string;
  program_code: string;
  group_name?: string;
  assessment_type: FormalAssessmentType;
  reading_score?: number;
  focus_score?: number;
  confidence_score?: number;
  understanding_score?: number;
  support_score?: number;
  total_score?: number;
  max_score?: number;
  percent_score?: number;
  answers_json?: Record<string, unknown>;
  completed_at?: string;
};

function resolveProgramName(name?: string): string | undefined {
  const program = readActivePilotProgram();
  return name?.trim() || program?.programName || undefined;
}

function isStudentRole(role: string): boolean {
  return role === 'student';
}

function normalizeIdentityToken(value?: string | null): string {
  return value?.trim().toLowerCase().replace(/\s+/g, ' ') ?? '';
}

function normalizedIdentitySet(input: {
  nickname?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}): Set<string> {
  return new Set(
    [input.nickname, input.firstName, input.lastName]
      .map(normalizeIdentityToken)
      .filter(Boolean),
  );
}

function studentIdentityMatches(
  candidate: {
    nickname?: string | null;
    first_name?: string | null;
    last_name?: string | null;
  },
  identity: Set<string>,
): boolean {
  if (!identity.size) return false;
  return [candidate.nickname, candidate.first_name, candidate.last_name]
    .map(normalizeIdentityToken)
    .some((token) => token && identity.has(token));
}

function logDuplicateStudentParticipant(input: {
  reason: string;
  programCode: string;
  participantIds: string[];
  nickname?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  parentEmail?: string | null;
  diagnosticTag?: string;
}): void {
  console.error('[DUPLICATE_STUDENT_PARTICIPANT_DETECTED]', {
    reason: input.reason,
    program_code: input.programCode,
    participant_ids: input.participantIds,
    nickname: input.nickname ?? null,
    first_name: input.firstName ?? null,
    last_name: input.lastName ?? null,
    parent_email: input.parentEmail ?? null,
    diagnostic_tag: input.diagnosticTag ?? null,
  });
  logTrackingSaveError({
    table: 'participants',
    operation: 'select',
    participantName: input.nickname || input.firstName || input.lastName || undefined,
    role: 'student',
    programCode: input.programCode,
    error: `duplicate student participants detected: ${input.participantIds.join(', ')}`,
  });
}

function computePercent(score: number, maxScore: number): number {
  if (maxScore <= 0) return 0;
  return Math.round((score / maxScore) * 10000) / 100;
}

const SUPABASE_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidSupabaseParticipantId(participantId?: string | null): boolean {
  const trimmed = participantId?.trim() ?? '';
  return Boolean(trimmed) && !trimmed.startsWith('local-') && SUPABASE_UUID_PATTERN.test(trimmed);
}

function isSupabaseParticipantId(participantId: string): boolean {
  return isValidSupabaseParticipantId(participantId);
}

function logResultSaveDebug(input: {
  table: 'module_results' | 'assessment_results_v2';
  activeParticipantId?: string | null;
  participantId?: string | null;
  programCode?: string | null;
  moduleId?: string | null;
  assessmentType?: string | null;
}): void {
  void input;
}

function blockOrphanedParticipantSave(input: {
  table: 'module_results' | 'assessment_results_v2';
  participantId?: string | null;
  programCode?: string | null;
  moduleId?: string | null;
  assessmentType?: string | null;
}): TrackingSubmitResult | null {
  const participantId = input.participantId?.trim() ?? '';
  logResultSaveDebug({
    table: input.table,
    participantId,
    programCode: input.programCode,
    moduleId: input.moduleId,
    assessmentType: input.assessmentType,
  });

  if (!isSupabaseConfigured() || !supabase) {
    return null;
  }

  if (!isValidSupabaseParticipantId(participantId)) {
    logTrackingSaveError({
      table: input.table,
      operation: 'insert',
      participantId: participantId || undefined,
      programCode: input.programCode ?? undefined,
      assessmentType: input.assessmentType ?? input.moduleId ?? undefined,
      error: 'participant_id must be a valid Supabase UUID before saving results',
    });
    return {
      success: false,
      source: 'local',
      message: 'Could not save result without a linked participant. Please select your child and try again.',
    };
  }

  return null;
}

/** Family portal students are not grouped by classroom — keep group_name null for lookups. */
export function resolveStudentGroupNameForSave(groupName?: string): string | undefined {
  if (shouldForceFamilyProgramResolution()) {
    return undefined;
  }
  const trimmed = groupName?.trim();
  return trimmed || undefined;
}

function buildStudentParticipantOrFilter(nickname?: string, firstName?: string): string | null {
  const names = new Set<string>();
  if (nickname?.trim()) names.add(nickname.trim());
  if (firstName?.trim()) names.add(firstName.trim());
  if (!names.size) return null;
  return Array.from(names)
    .flatMap((name) => [`nickname.eq.${name}`, `first_name.eq.${name}`])
    .join(',');
}

export async function resolveExistingStudentParticipant(
  input: ExistingStudentParticipantResolutionInput,
): Promise<ExistingStudentParticipantResolution | null> {
  const programCode = input.programCode.trim();
  const { fetchAuthorizedRoster, hasAuthorizedAcademySession } = await import('./portalAcademyRecordsApi');
  if (hasAuthorizedAcademySession()) {
    try {
      const roster = await fetchAuthorizedRoster();
      if (isValidSupabaseParticipantId(input.participantId)) {
        const byId = roster.find((row) => row.id === input.participantId!.trim());
        if (byId) return { participantId: byId.id, reason: 'participant_id', duplicateCandidateIds: [] };
      }
      const identity = normalizedIdentitySet({
        nickname: input.nickname,
        firstName: input.firstName,
        lastName: input.lastName,
      });
      const matches = roster.filter((row) => studentIdentityMatches(row, identity));
      if (matches.length) {
        if (matches.length > 1) {
          logDuplicateStudentParticipant({
            reason: 'student_identity',
            programCode,
            participantIds: matches.map((row) => row.id),
            nickname: input.nickname,
            firstName: input.firstName,
            lastName: input.lastName,
            parentEmail: input.parentEmail,
            diagnosticTag: input.diagnosticTag,
          });
        }
        return {
          participantId: matches[0].id,
          reason: 'student_identity',
          duplicateCandidateIds: matches.slice(1).map((row) => row.id),
        };
      }
      return null;
    } catch {
      return null;
    }
  }
  return null;
}

/** Resolve a Supabase student participant before module/assessment saves. */
export async function ensureStudentParticipantForSave(
  input: EnsureStudentParticipantInput = {},
): Promise<EnsureStudentParticipantResult> {
  const participantId =
    input.participantId?.trim() ||
    readActiveChildParticipantId()?.trim() ||
    '';
  const baselineState = loadB4BaselineState(participantId || undefined);
  const programCode = resolveTrackingProgramCode('student_participant_ensure');
  if (!programCode) {
    throw new Error('Missing active program context');
  }

  const nickname =
    input.nickname?.trim() ||
    (baselineState.profile?.participantId === participantId
      ? baselineState.profile?.nickname?.trim()
      : '') ||
    '';
  const firstName =
    input.firstName?.trim() ||
    (baselineState.profile?.participantId === participantId
      ? baselineState.profile?.firstName?.trim()
      : '') ||
    nickname;
  const resolvedParticipantId = participantId || baselineState.profile?.participantId?.trim() || '';
  const groupName = resolveStudentGroupNameForSave(
    input.groupName?.trim() || baselineState.profile?.groupName?.trim(),
  );

  if (!nickname && !firstName) {
    throw new Error('Student participants require nickname or first_name.');
  }

  const resolvedNickname = nickname || firstName;
  const resolvedFirstName = firstName || resolvedNickname;

  const { participantId: ensuredId, source } = await findOrCreateParticipant({
    role: 'student',
    participant_id: isValidSupabaseParticipantId(resolvedParticipantId) ? resolvedParticipantId : undefined,
    nickname: resolvedNickname,
    first_name: resolvedFirstName,
    program_code: programCode,
    group_name: groupName,
  });

  return {
    participantId: ensuredId,
    firstName: resolvedFirstName,
    nickname: resolvedNickname,
    programCode,
    source,
  };
}

function normalizeProgramCode(code?: string | null): string | null {
  const normalized = code?.trim();
  return normalized ? normalized : null;
}

function resolveResultProgramCode(
  payloadProgramCode: string,
  saveContext: string,
  table: 'module_results' | 'assessment_results_v2',
): string | null {
  const resolvedProgramCode = resolveTrackingProgramCode(saveContext);
  const payloadCode = normalizeProgramCode(payloadProgramCode);

  if (shouldForceFamilyProgramResolution()) {
    const finalProgramCode = resolvedProgramCode || payloadCode;
    logProgramAssignmentSave({ table, saveContext, finalProgramCode });
    return finalProgramCode;
  }

  if (payloadCode && resolvedProgramCode && payloadCode !== resolvedProgramCode) {
    const familyCode =
      payloadCode.toUpperCase().startsWith('FAMILY-')
        ? payloadCode
        : resolvedProgramCode.toUpperCase().startsWith('FAMILY-')
          ? resolvedProgramCode
          : null;
    const finalProgramCode = familyCode ?? resolvedProgramCode;
    logProgramAssignmentSave({ table, saveContext, finalProgramCode });
    return finalProgramCode;
  }

  const finalProgramCode = resolvedProgramCode || payloadCode;
  logProgramAssignmentSave({ table, saveContext, finalProgramCode });
  return finalProgramCode;
}

function logParticipantUpsertDiagnostic(input: {
  diagnosticTag?: string;
  operation: 'insert' | 'update' | 'select';
  programCode: string;
  payloadKeys: string[];
  source?: 'supabase' | 'local';
  participantId?: string;
  error?: unknown;
}): void {
  void input;
}

function participantToLocalRow(
  participant: ParticipantPayload,
  id: string,
  programCode: string,
): LocalParticipantRecord {
  const now = new Date().toISOString();
  return {
    id,
    nickname: participant.nickname,
    first_name: participant.first_name,
    email: participant.email,
    role: participant.role,
    adult_role: participant.adult_role,
    program_code: programCode,
    program_name: resolveProgramName(participant.program_name),
    group_name: participant.group_name,
    organization: participant.organization,
    child_age_range: participant.child_age_range,
    email_opt_in: participant.email_opt_in,
    created_at: now,
    updated_at: now,
  };
}

function applyStudentGroupFilter<T extends { eq: (col: string, val: string) => T; or: (filters: string) => T }>(
  query: T,
  groupName?: string,
): T {
  const trimmed = groupName?.trim();
  if (trimmed) {
    return query.eq('group_name', trimmed);
  }
  return query.or('group_name.is.null,group_name.eq.');
}

export async function findOrCreateParticipant(
  payload: ParticipantPayload,
  options?: FindOrCreateParticipantOptions,
): Promise<{ participantId: string; source: 'supabase' | 'local' }> {
  const diagnosticTag = options?.diagnosticTag;
  const programCode = resolveTrackingProgramCode('participant_upsert');
  if (!programCode) {
    logTrackingSaveBlocked('findOrCreateParticipant requires active program context');
    throw new Error('Missing active program context');
  }

  logProgramAssignmentSave({
    table: 'participants',
    saveContext: 'participant_upsert',
    finalProgramCode: programCode,
  });

  const programName = resolveProgramName(payload.program_name);
  const normalizedPayload: ParticipantPayload = {
    ...payload,
    program_code: programCode,
    program_name: programName,
  };

  logProgramAssignmentAudit({
    saveContext: 'participant_upsert',
    participantName: payload.nickname || payload.first_name || payload.email,
    participantRole: payload.role,
    participantNickname: payload.nickname,
    participantFirstName: payload.first_name,
    participantEmail: payload.email,
    payloadProgramCode: payload.program_code,
  });

  if (isStudentRole(payload.role)) {
    if (!payload.nickname?.trim() && !payload.first_name?.trim()) {
      throw new Error('Student participants require nickname or first_name.');
    }
  } else if (!payload.first_name?.trim() || !payload.email?.trim()) {
    throw new Error('Adult participants require first_name and email.');
  }

  const existingLocal = isStudentRole(payload.role)
    ? findLocalStudentParticipant({
        nickname: payload.nickname ?? '',
        firstName: payload.first_name,
        role: payload.role,
        programCode,
        groupName: payload.group_name,
      })
    : findLocalAdultParticipant({
        email: payload.email ?? '',
        programCode,
      });

  if (existingLocal && (!isSupabaseConfigured() || !supabase)) {
    return { participantId: existingLocal.id, source: 'local' };
  }

  const { hasAuthorizedAcademySession, upsertAuthorizedParticipant, fetchAuthorizedAdults } = await import('./portalAcademyRecordsApi');
  if (hasAuthorizedAcademySession()) {
    try {
      if (isStudentRole(payload.role)) {
        const resolvedExisting = await resolveExistingStudentParticipant({
          participantId: payload.participant_id,
          programCode,
          nickname: payload.nickname,
          firstName: payload.first_name,
          groupName: payload.group_name,
          diagnosticTag,
        });
        if (resolvedExisting) {
          saveLocalParticipant(participantToLocalRow(normalizedPayload, resolvedExisting.participantId, programCode));
          return { participantId: resolvedExisting.participantId, source: 'supabase' };
        }
      } else {
        const adults = await fetchAuthorizedAdults();
        const existingAdult = adults.find((row) => String((row as { email?: string }).email || '').toLowerCase() === String(payload.email || '').trim().toLowerCase());
        if (existingAdult) {
          saveLocalParticipant(participantToLocalRow(normalizedPayload, existingAdult.id, programCode));
          return { participantId: existingAdult.id, source: 'supabase' };
        }
      }
      const participantId = await upsertAuthorizedParticipant({
        participantId: payload.participant_id,
        role: payload.role,
        nickname: payload.nickname,
        first_name: payload.first_name,
        email: payload.email,
        adult_role: payload.adult_role,
        program_name: programName,
        group_name: payload.group_name,
        organization: payload.organization,
        child_age_range: payload.child_age_range,
        email_opt_in: payload.email_opt_in,
      });
      if (!participantId) throw new Error('participant_upsert_failed');
      saveLocalParticipant(participantToLocalRow(normalizedPayload, participantId, programCode));
      return { participantId, source: 'supabase' };
    } catch (error) {
      logTrackingSaveError({
        table: 'participants',
        operation: 'insert',
        participantName: payload.nickname || payload.first_name,
        role: payload.role,
        programCode,
        error,
      });
      throw error;
    }
  }

  if (isSupabaseConfigured() && supabase) {
    logTrackingSaveError({
      table: 'participants',
      operation: 'insert',
      participantName: payload.nickname || payload.first_name,
      role: payload.role,
      programCode,
      error: 'authorized_session_required',
    });
  }


  if (existingLocal) {
    logTrackingSaveError({
      table: 'participants',
      operation: 'insert',
      participantId: existingLocal.id,
      participantName: payload.nickname || payload.first_name,
      role: payload.role,
      programCode,
      error: 'using cached local participant id',
    });
    logParticipantUpsertDiagnostic({
      diagnosticTag,
      operation: 'insert',
      programCode,
      payloadKeys: Object.keys(payload),
      source: 'local',
      participantId: existingLocal.id,
      error: 'using cached local participant id',
    });
    return { participantId: existingLocal.id, source: 'local' };
  }

  const localParticipant = createLocalParticipant({
    nickname: payload.nickname?.trim(),
    first_name: payload.first_name?.trim(),
    email: payload.email?.trim(),
    role: isStudentRole(payload.role) ? 'student' : 'adult',
    adult_role: payload.adult_role?.trim(),
    program_code: programCode,
    program_name: programName,
    group_name: payload.group_name?.trim(),
    organization: payload.organization?.trim(),
    child_age_range: payload.child_age_range?.trim(),
    email_opt_in: payload.email_opt_in,
  });

  logTrackingSaveError({
    table: 'participants',
    operation: 'insert',
    participantId: localParticipant.id,
    participantName: payload.nickname || payload.first_name,
    role: payload.role,
    programCode,
    error: 'saved locally only',
  });
  logParticipantUpsertDiagnostic({
    diagnosticTag,
    operation: 'insert',
    programCode,
    payloadKeys: Object.keys(payload),
    source: 'local',
    participantId: localParticipant.id,
    error: 'saved locally only',
  });
  return { participantId: localParticipant.id, source: 'local' };
}

export async function saveModuleResult(payload: ModuleResultPayload): Promise<TrackingSubmitResult> {
  let resolvedPayload = payload;

  if (payload.role === 'student') {
    try {
      const ensured = await ensureStudentParticipantForSave({
        participantId: payload.participant_id,
        groupName: payload.group_name,
      });
      resolvedPayload = {
        ...payload,
        participant_id: ensured.participantId,
        program_code: ensured.programCode,
        group_name: resolveStudentGroupNameForSave(payload.group_name),
      };
    } catch (err) {
      logTrackingSaveError({
        table: 'module_results',
        operation: 'insert',
        participantId: payload.participant_id,
        role: payload.role,
        programCode: payload.program_code,
        assessmentType: payload.module_id,
        error: err,
      });
      return {
        success: false,
        source: 'local',
        message: 'Missing active program context.',
      };
    }
  }

  const programCode = resolveResultProgramCode(
    resolvedPayload.program_code,
    'module_result_insert',
    'module_results',
  );
  if (!programCode) {
    return {
      success: false,
      source: 'local',
      message: 'Missing active program context.',
    };
  }

  const completedAt = resolvedPayload.completed_at ?? new Date().toISOString();
  const percentScore =
    resolvedPayload.percent_score ?? computePercent(resolvedPayload.score, resolvedPayload.max_score);
  const attemptNumber =
    resolvedPayload.attempt_number ??
    countLocalModuleAttempts(resolvedPayload.participant_id, resolvedPayload.module_id) + 1;

  logProgramAssignmentAudit({
    saveContext: 'module_result_insert',
    participantId: resolvedPayload.participant_id,
    participantRole: resolvedPayload.role,
    payloadProgramCode: resolvedPayload.program_code,
  });

  const answersJson = {
    ...(resolvedPayload.answers_json ?? {}),
    participant_id: resolvedPayload.participant_id,
  };

  const localPayload: Omit<LocalModuleResultRecord, 'id'> = {
    participant_id: resolvedPayload.participant_id,
    role: resolvedPayload.role,
    program_code: programCode,
    group_name: resolvedPayload.group_name,
    module_id: resolvedPayload.module_id,
    module_title: resolvedPayload.module_title,
    character: resolvedPayload.character,
    skill_area: resolvedPayload.skill_area,
    score: resolvedPayload.score,
    max_score: resolvedPayload.max_score,
    percent_score: percentScore,
    time_spent_seconds: resolvedPayload.time_spent_seconds,
    attempt_number: attemptNumber,
    answers_json: answersJson,
    completed_at: completedAt,
  };

  const blockedModuleSave = blockOrphanedParticipantSave({
    table: 'module_results',
    participantId: resolvedPayload.participant_id,
    programCode,
    moduleId: resolvedPayload.module_id,
  });
  if (blockedModuleSave) {
    return blockedModuleSave;
  }

  const { hasAuthorizedAcademySession, saveAuthorizedModuleResult } = await import('./portalAcademyRecordsApi');
  if (hasAuthorizedAcademySession() && isSupabaseParticipantId(resolvedPayload.participant_id)) {
    try {
      const saved = await saveAuthorizedModuleResult({
        participantId: resolvedPayload.participant_id,
        moduleId: resolvedPayload.module_id,
        moduleTitle: resolvedPayload.module_title,
        character: resolvedPayload.character,
        skillArea: resolvedPayload.skill_area,
        score: resolvedPayload.score,
        maxScore: resolvedPayload.max_score,
        timeSpentSeconds: resolvedPayload.time_spent_seconds,
        attemptNumber,
        answersJson,
        completedAt,
      });
      const localRecord = appendLocalModuleResult(localPayload);
      return {
        success: true,
        source: 'supabase',
        participantId: resolvedPayload.participant_id,
        recordId: saved.recordId || localRecord.id,
      };
    } catch (error) {
      logTrackingSaveError({
        table: 'module_results',
        operation: 'insert',
        participantId: resolvedPayload.participant_id,
        role: resolvedPayload.role,
        programCode,
        assessmentType: resolvedPayload.module_id,
        error,
      });
      return {
        success: false,
        source: 'local',
        participantId: resolvedPayload.participant_id,
        message: 'Could not save module result.',
      };
    }
  }

  if (isSupabaseConfigured()) {
    return {
      success: false,
      source: 'local',
      participantId: resolvedPayload.participant_id,
      message: 'Could not save module result without an authorized session.',
    };
  }

  if (isSupabaseConfigured()) {
    return {
      success: false,
      source: 'local',
      participantId: resolvedPayload.participant_id,
      message: 'Could not save module result without a linked participant.',
    };
  }

  const localRecord = appendLocalModuleResult(localPayload);
  return {
    success: true,
    source: 'local',
    participantId: resolvedPayload.participant_id,
    recordId: localRecord.id,
    message: 'Saved on this device.',
  };
}

export async function saveAssessmentResult(
  payload: AssessmentResultV2Payload,
): Promise<TrackingSubmitResult> {
  let resolvedPayload = payload;

  if (payload.role === 'student') {
    try {
      const answers = payload.answers_json as
        | { nickname?: string; first_name?: string; participant_id?: string }
        | undefined;
      const ensured = await ensureStudentParticipantForSave({
        participantId: payload.participant_id || answers?.participant_id,
        firstName: answers?.first_name,
        nickname: answers?.nickname,
        groupName: payload.group_name,
      });
      resolvedPayload = {
        ...payload,
        participant_id: ensured.participantId,
        program_code: ensured.programCode,
        group_name: resolveStudentGroupNameForSave(payload.group_name),
        answers_json: {
          ...(payload.answers_json ?? {}),
          participant_id: ensured.participantId,
          first_name: ensured.firstName,
          nickname: ensured.nickname,
        },
      };
    } catch (err) {
      logTrackingSaveError({
        table: 'assessment_results_v2',
        operation: 'insert',
        participantId: payload.participant_id,
        role: payload.role,
        programCode: payload.program_code,
        assessmentType: payload.assessment_type,
        error: err,
      });
      return {
        success: false,
        source: 'local',
        message: 'Missing active program context.',
      };
    }
  }

  const programCode = resolveResultProgramCode(
    resolvedPayload.program_code,
    'assessment_result_v2_insert',
    'assessment_results_v2',
  );
  if (!programCode) {
    return {
      success: false,
      source: 'local',
      message: 'Missing active program context.',
    };
  }

  const completedAt = resolvedPayload.completed_at ?? new Date().toISOString();
  const percentScore =
    resolvedPayload.percent_score ??
    (resolvedPayload.total_score != null && resolvedPayload.max_score
      ? computePercent(resolvedPayload.total_score, resolvedPayload.max_score)
      : undefined);

  logProgramAssignmentAudit({
    saveContext: 'assessment_result_v2_insert',
    participantId: resolvedPayload.participant_id,
    participantRole: resolvedPayload.role,
    payloadProgramCode: resolvedPayload.program_code,
  });

  const localPayload: Omit<LocalAssessmentV2Record, 'id'> = {
    participant_id: resolvedPayload.participant_id,
    role: resolvedPayload.role,
    program_code: programCode,
    group_name: resolvedPayload.group_name,
    assessment_type: resolvedPayload.assessment_type,
    reading_score: resolvedPayload.reading_score,
    focus_score: resolvedPayload.focus_score,
    confidence_score: resolvedPayload.confidence_score,
    understanding_score: resolvedPayload.understanding_score,
    support_score: resolvedPayload.support_score,
    total_score: resolvedPayload.total_score,
    max_score: resolvedPayload.max_score,
    percent_score: percentScore,
    answers_json: resolvedPayload.answers_json,
    completed_at: completedAt,
  };

  const blockedAssessmentSave = blockOrphanedParticipantSave({
    table: 'assessment_results_v2',
    participantId: resolvedPayload.participant_id,
    programCode,
    assessmentType: resolvedPayload.assessment_type,
  });
  if (blockedAssessmentSave) {
    return blockedAssessmentSave;
  }

  const { hasAuthorizedAcademySession, saveAuthorizedAssessment } = await import('./portalAcademyRecordsApi');
  if (hasAuthorizedAcademySession() && isSupabaseParticipantId(resolvedPayload.participant_id)) {
    try {
      const saved = await saveAuthorizedAssessment({
        participantId: resolvedPayload.participant_id,
        role: resolvedPayload.role,
        assessment: {
          assessment_type: resolvedPayload.assessment_type,
          total_score: resolvedPayload.total_score,
          reading_score: resolvedPayload.reading_score,
          focus_score: resolvedPayload.focus_score,
          confidence_score: resolvedPayload.confidence_score,
          understanding_score: resolvedPayload.understanding_score,
          support_score: resolvedPayload.support_score,
          max_score: resolvedPayload.max_score,
          percent_score: percentScore,
          answers_json: resolvedPayload.answers_json,
          completed_at: completedAt,
        },
      });
      const localRecord = appendLocalAssessmentV2Result(localPayload);
      return {
        success: true,
        source: 'supabase',
        participantId: saved.participantId,
        recordId: saved.v2Id || localRecord.id,
        message: 'Assessment saved.',
      };
    } catch (error) {
      logTrackingSaveError({
        table: 'assessment_results_v2',
        operation: 'insert',
        participantId: resolvedPayload.participant_id,
        role: resolvedPayload.role,
        programCode,
        assessmentType: resolvedPayload.assessment_type,
        error,
      });
      return {
        success: false,
        source: 'local',
        participantId: resolvedPayload.participant_id,
        message: 'Could not save assessment.',
      };
    }
  }

  if (isSupabaseConfigured()) {
    return {
      success: false,
      source: 'local',
      participantId: resolvedPayload.participant_id,
      message: 'Could not save assessment result without an authorized session.',
    };
  }

  if (isSupabaseConfigured()) {
    return {
      success: false,
      source: 'local',
      participantId: resolvedPayload.participant_id,
      message: 'Could not save assessment result without a linked participant.',
    };
  }

  const localRecord = appendLocalAssessmentV2Result(localPayload);
  return {
    success: true,
    source: 'local',
    participantId: resolvedPayload.participant_id,
    recordId: localRecord.id,
    message: 'Saved on this device.',
  };
}

export async function fetchModuleResultsFromSupabase(programCode?: string): Promise<{
  results: LocalModuleResultRecord[];
  error?: string;
}> {
  if (!isSupabaseConfigured() || !supabase) {
    return { results: loadLocalModuleResults(), error: 'missing_env' };
  }

  const { fetchAuthorizedModuleResults, hasAuthorizedAcademySession } = await import('./portalAcademyRecordsApi');
  if (hasAuthorizedAcademySession()) {
    try {
      const results = (await fetchAuthorizedModuleResults()) as unknown as LocalModuleResultRecord[];
      return { results: programCode?.trim() ? results.filter((row) => row.program_code === programCode.trim()) : results };
    } catch (error) {
      return { results: [], error: error instanceof Error ? error.message : 'module_result_lookup_failed' };
    }
  }

  return { results: [], error: 'authorized_session_required' };
}

export type StudentParticipantRecord = {
  id: string;
  nickname: string | null;
  first_name: string | null;
  role: string;
  program_code: string;
  created_at: string;
  child_age_range?: string | null;
  display_name?: string | null;
  last_name?: string | null;
  grade_level?: string | null;
  grade_band?: string | null;
  allow_stretch_level?: boolean | null;
  b4_variant_key?: string | null;
  b4_variant_selected_at?: string | null;
  pin_status?: 'ready' | 'missing' | 'disabled';
};

export async function fetchStudentParticipantsFromSupabase(programCode: string): Promise<{
  participants: StudentParticipantRecord[];
  error?: string;
}> {
  const { fetchAuthorizedRoster, hasAuthorizedAcademySession } = await import('./portalAcademyRecordsApi');
  if (hasAuthorizedAcademySession()) {
    try {
      const participants = (await fetchAuthorizedRoster()).filter(
        (row) => row.program_code === programCode.trim() || row.role === 'student',
      );
      return { participants };
    } catch (error) {
      return { participants: [], error: error instanceof Error ? error.message : 'participant_access_denied' };
    }
  }
  return { participants: [], error: 'authorized_session_required' };
}

export async function fetchAssessmentV2FromSupabase(programCode?: string): Promise<{
  results: LocalAssessmentV2Record[];
  error?: string;
}> {
  const { fetchAuthorizedAssessments, hasAuthorizedAcademySession } = await import('./portalAcademyRecordsApi');
  if (hasAuthorizedAcademySession()) {
    try {
      const payload = await fetchAuthorizedAssessments();
      return { results: payload.results };
    } catch (error) {
      return { results: [], error: error instanceof Error ? error.message : 'assessment_lookup_failed' };
    }
  }
  if (!isSupabaseConfigured() || !supabase) {
    return { results: loadLocalAssessmentV2Results(), error: 'missing_env' };
  }

  return { results: [], error: 'authorized_session_required' };
}

export async function fetchModuleResultsForParticipants(
  participantIds: string[],
): Promise<{ results: LocalModuleResultRecord[]; error?: string }> {
  if (!participantIds.length) {
    return { results: [] };
  }

  if (!isSupabaseConfigured() || !supabase) {
    return { results: [], error: 'missing_env' };
  }

  const { fetchAuthorizedModuleResults, hasAuthorizedAcademySession } = await import('./portalAcademyRecordsApi');
  if (hasAuthorizedAcademySession()) {
    try {
      const results = ((await fetchAuthorizedModuleResults()) as unknown as LocalModuleResultRecord[]).filter((row) =>
        participantIds.includes(row.participant_id),
      );
      return { results };
    } catch (error) {
      return { results: [], error: error instanceof Error ? error.message : 'module_result_lookup_failed' };
    }
  }

  return { results: [], error: 'authorized_session_required' };
}

export async function fetchAssessmentV2ForParticipants(
  participantIds: string[],
): Promise<{ results: LocalAssessmentV2Record[]; error?: string }> {
  if (!participantIds.length) {
    return { results: [] };
  }

  const { fetchAuthorizedAssessments, hasAuthorizedAcademySession } = await import('./portalAcademyRecordsApi');
  if (hasAuthorizedAcademySession()) {
    try {
      const payload = await fetchAuthorizedAssessments();
      const allowed = new Set(participantIds);
      return { results: payload.results.filter((row) => allowed.has(String(row.participant_id || ''))) };
    } catch (error) {
      return { results: [], error: error instanceof Error ? error.message : 'assessment_lookup_failed' };
    }
  }

  if (!isSupabaseConfigured() || !supabase) {
    return { results: [], error: 'missing_env' };
  }

  return { results: [], error: 'authorized_session_required' };
}

export async function loadPilotTrackingData(programCode?: string): Promise<{
  moduleResults: LocalModuleResultRecord[];
  assessmentResults: LocalAssessmentV2Record[];
  source: 'supabase' | 'local' | 'hybrid';
  warning?: string;
}> {
  const normalizedCode = programCode?.trim();
  const scopedToProgram = Boolean(normalizedCode);
  const localModules = loadLocalModuleResults();
  const localAssessments = loadLocalAssessmentV2Results();

  if (!isSupabaseConfigured()) {
    if (scopedToProgram) {
      return { moduleResults: [], assessmentResults: [], source: 'supabase' };
    }
    return {
      moduleResults: localModules,
      assessmentResults: localAssessments,
      source: 'local',
    };
  }

  try {
    const [modulePayload, assessmentPayload] = await withTimeout(
      Promise.all([
        fetchModuleResultsFromSupabase(normalizedCode),
        fetchAssessmentV2FromSupabase(normalizedCode),
      ]),
      DASHBOARD_FETCH_TIMEOUT_MS,
      'pilot_tracking',
    );

    const fetchWarning = modulePayload.error || assessmentPayload.error;

    if (scopedToProgram) {
      return {
        moduleResults: modulePayload.results,
        assessmentResults: assessmentPayload.results,
        source: 'supabase',
        warning: fetchWarning ? PORTAL_CONNECTION_ERROR_MESSAGE : undefined,
      };
    }

    const moduleResults =
      modulePayload.results.length > 0 ? modulePayload.results : localModules;
    const assessmentResults =
      assessmentPayload.results.length > 0 ? assessmentPayload.results : localAssessments;

    const source =
      modulePayload.results.length > 0 || assessmentPayload.results.length > 0
        ? localModules.length > 0 || localAssessments.length > 0
          ? 'hybrid'
          : 'supabase'
        : 'local';

    return {
      moduleResults,
      assessmentResults,
      source,
      warning: fetchWarning || undefined,
    };
  } catch {
    if (scopedToProgram) {
      return {
        moduleResults: [],
        assessmentResults: [],
        source: 'supabase',
        warning: PORTAL_CONNECTION_ERROR_MESSAGE,
      };
    }
    return {
      moduleResults: localModules,
      assessmentResults: localAssessments,
      source: 'local',
      warning: PORTAL_CONNECTION_ERROR_MESSAGE,
    };
  }
}
