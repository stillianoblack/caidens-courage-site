import { fetchAuthorizedFamilyLinks, fetchAuthorizedParticipantsByIds, hasAuthorizedAcademySession } from './portalAcademyRecordsApi';
import { isValidSupabaseParticipantId } from './pilotTrackingService';

function normalizeEmail(value?: string | null): string {
  return value?.trim().toLowerCase() ?? '';
}

/** Resolve parent/guardian emails linked to a student participant. Never returns student emails. */
export async function resolveParentEmailsForStudent(participantId: string): Promise<string[]> {
  const id = participantId.trim();
  if (!isValidSupabaseParticipantId(id) || !hasAuthorizedAcademySession()) return [];

  const emails = new Set<string>();

  try {
    const links = await fetchAuthorizedFamilyLinks();
    for (const link of links) {
      if (link.student_id !== id) continue;
      const email = normalizeEmail(link.parent_email);
      if (email) emails.add(email);
    }

    const participants = await fetchAuthorizedParticipantsByIds([id]);
    const guardianEmail = normalizeEmail(
      (participants[0] as { guardian_email?: string | null } | undefined)?.guardian_email,
    );
    if (guardianEmail) emails.add(guardianEmail);
  } catch {
    return [];
  }

  return Array.from(emails);
}
