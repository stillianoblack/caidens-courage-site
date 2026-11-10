import { kidPlaySessionStartPath } from '../config/courageRoutes';
import { setActiveChild } from './activeChildContext';
import { writeLocalKidPlaySessionId } from './kidPlaySessionService';
import type { KidPlaySessionRow } from './kidPlaySessionTypes';
import { writeStudentPinSession, type StudentPinSession } from './studentPinSession';

export type StudentPinLoginLaunchResult =
  | { kind: 'session'; session: KidPlaySessionRow; path: string }
  | { kind: 'resume'; session: KidPlaySessionRow; path: string }
  | { kind: 'error'; message: string };

export async function launchStudentPinKidPlay(input: {
  participantId: string;
  programCode: string;
  displayName: string;
  organizationId?: string | null;
}): Promise<StudentPinLoginLaunchResult> {
  const childId = input.participantId.trim();
  if (!childId) {
    return { kind: 'error', message: 'Missing student.' };
  }

  const sessionRecord: StudentPinSession = {
    participantId: childId,
    programCode: input.programCode.trim(),
    displayName: input.displayName.trim() || 'Player',
    verifiedAt: new Date().toISOString(),
  };
  writeStudentPinSession(sessionRecord);
  setActiveChild({
    participantId: childId,
    displayName: sessionRecord.displayName,
    firstName: sessionRecord.displayName,
  });

  let response: Response;
  try {
    response = await fetch('/.netlify/functions/family-child-session', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'student_launch', participantId: childId }),
    });
  } catch {
    return { kind: 'error', message: 'Could not start game session. Try again.' };
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success || !body?.session?.id) {
    return { kind: 'error', message: 'This activity is not available for this login right now.' };
  }

  const session = body.session as KidPlaySessionRow;
  writeLocalKidPlaySessionId(session.id);
  return {
    kind: body.reused ? 'resume' : 'session',
    session,
    path: kidPlaySessionStartPath(session.id),
  };
}
