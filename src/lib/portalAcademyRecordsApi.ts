import { browserRuntimeHeaders } from './supabaseRuntimeContext';
import { campCompatibilityHeaders, hasCampCompatibilitySession } from './campChildSessionApi';
import { familyCompatibilityHeaders, hasFamilyCompatibilitySession } from './familyPortalChildrenApi';
import { readStudentPinSession } from './studentPinSession';
import type { StudentParticipantRecord } from './pilotTrackingService';
import type { StudentFamilyLink } from './studentFamilyLinkService';
import type { LocalAssessmentV2Record } from './pilotTrackingLocalStorage';

export type AuthorizedAssessmentSave = {
  participantId?: string;
  role?: string;
  firstName?: string;
  email?: string;
  adultRole?: string;
  assessment: Record<string, unknown>;
};

function sessionHeaders(): Record<string, string> {
  if (hasFamilyCompatibilitySession()) return familyCompatibilityHeaders();
  if (hasCampCompatibilitySession()) return campCompatibilityHeaders();
  return {
    'Content-Type': 'application/json',
    ...browserRuntimeHeaders(),
  };
}

async function postRecords(body: Record<string, unknown>) {
  const response = await fetch('/.netlify/functions/portal-academy-records', {
    method: 'POST',
    credentials: 'include',
    headers: sessionHeaders(),
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.code || 'academy_records_denied');
  }
  return payload;
}

export function hasAuthorizedAcademySession(): boolean {
  return hasFamilyCompatibilitySession() || hasCampCompatibilitySession() || Boolean(readStudentPinSession());
}

export async function upsertAuthorizedParticipant(input: Record<string, unknown>): Promise<string> {
  const payload = await postRecords({ action: 'upsert_participant', ...input });
  return String(payload.participantId || '');
}

export async function fetchAuthorizedAssessments(): Promise<{
  results: LocalAssessmentV2Record[];
  legacy: Record<string, unknown>[];
}> {
  const payload = await postRecords({ action: 'list_assessments' });
  return {
    results: (payload.results || []) as LocalAssessmentV2Record[],
    legacy: (payload.legacy || []) as Record<string, unknown>[],
  };
}

export async function fetchAuthorizedAdults(): Promise<StudentParticipantRecord[]> {
  const payload = await postRecords({ action: 'adults' });
  return (payload.participants || []) as StudentParticipantRecord[];
}

export async function fetchAuthorizedRoster(): Promise<StudentParticipantRecord[]> {
  const payload = await postRecords({ action: 'roster' });
  return (payload.participants || []) as StudentParticipantRecord[];
}

export async function fetchAuthorizedFamilyLinks(): Promise<StudentFamilyLink[]> {
  const payload = await postRecords({ action: 'links' });
  return (payload.links || []) as StudentFamilyLink[];
}

export async function fetchAuthorizedParticipantsByIds(participantIds: string[]): Promise<StudentParticipantRecord[]> {
  if (!participantIds.length) return [];
  const payload = await postRecords({ action: 'participants_by_ids', participantIds });
  return (payload.participants || []) as StudentParticipantRecord[];
}

export async function saveAuthorizedAssessment(input: AuthorizedAssessmentSave): Promise<{
  participantId: string;
  legacyId: string | null;
  v2Id: string | null;
  v2Saved: boolean;
}> {
  const payload = await postRecords({ action: 'save_assessment', ...input });
  return {
    participantId: payload.participantId,
    legacyId: payload.legacyId || null,
    v2Id: payload.v2Id || null,
    v2Saved: payload.v2Saved === true,
  };
}

export async function saveAuthorizedModuleResult(input: Record<string, unknown>): Promise<{ recordId: string | null }> {
  const payload = await postRecords({ action: 'save_module_result', ...input });
  return { recordId: payload.recordId || null };
}

export async function fetchAuthorizedModuleResults(): Promise<Array<Record<string, unknown> & { participant_id: string; program_code: string }>> {
  const payload = await postRecords({ action: 'list_module_results' });
  return (payload.results || []) as Array<Record<string, unknown> & { participant_id: string; program_code: string }>;
}

export async function saveAuthorizedQuestionAttempts(
  participantId: string,
  attempts: Record<string, unknown>[],
): Promise<number> {
  const payload = await postRecords({ action: 'save_question_attempts', participantId, attempts });
  return Number(payload.count || 0);
}

export async function fetchAuthorizedAccessFields(participantIds: string[]): Promise<Array<{
  id: string;
  student_pin_enabled: boolean;
  parent_connection_status: string;
  hasPin: boolean;
  pinLastRotatedAt: string | null;
}>> {
  if (!participantIds.length) return [];
  const payload = await postRecords({ action: 'access_fields', participantIds });
  return payload.accessFields || [];
}
