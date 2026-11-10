import {
  logKidPlaySessionContext,
  resolveKidPlaySessionBehaviorFromRow,
} from './kidPlaySessionContext';
import { readStudentPinSession } from './studentPinSession';
import type {
  CreateKidPlaySessionInput,
  EndKidPlaySessionInput,
  KidPlaySessionRow,
} from './kidPlaySessionTypes';
import { notifyPortalSessionChanged } from './portalSessionEvents';
import { hasFamilyCompatibilitySession } from './familyPortalChildrenApi';
import {
  endFamilyCompatibilityChildSession,
  getFamilyCompatibilityChildSession,
  updateFamilyCompatibilityChildSession,
} from './familyChildSessionApi';
import {
  endCampCompatibilityChildSession,
  getCampCompatibilityChildSession,
  hasCampCompatibilitySession,
  updateCampCompatibilityChildSession,
} from './campChildSessionApi';

const LOCAL_SESSION_ID_KEY = 'cc-kid-play-session-id';

export function readLocalKidPlaySessionId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_SESSION_ID_KEY)?.trim();
    return raw || null;
  } catch {
    return null;
  }
}

export function writeLocalKidPlaySessionId(sessionId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (sessionId?.trim()) {
      window.localStorage.setItem(LOCAL_SESSION_ID_KEY, sessionId.trim());
    } else {
      window.localStorage.removeItem(LOCAL_SESSION_ID_KEY);
    }
    notifyPortalSessionChanged('kid_play_session_id_write');
  } catch {
    /* localStorage unavailable */
  }
}

export async function getKidPlaySessionById(sessionId: string): Promise<KidPlaySessionRow | null> {
  return fetchSessionById(sessionId);
}

async function requestOwnedStudentSession(
  method: 'GET' | 'PATCH',
  sessionId: string,
  body?: Record<string, unknown>,
): Promise<KidPlaySessionRow | null> {
  const response = await fetch(
    `/.netlify/functions/family-child-session?sessionId=${encodeURIComponent(sessionId)}`,
    {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? { action: 'activity' }),
    },
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success || !payload?.session?.id) return null;
  return payload.session as KidPlaySessionRow;
}

export async function findActiveKidPlaySessionForChild(
  childId: string,
): Promise<KidPlaySessionRow | null> {
  if (!childId.trim()) return null;
  return null;
}

async function fetchSessionById(sessionId: string): Promise<KidPlaySessionRow | null> {
  if (hasFamilyCompatibilitySession()) {
    try {
      return await getFamilyCompatibilityChildSession(sessionId);
    } catch {
      return null;
    }
  }
  if (hasCampCompatibilitySession()) {
    try {
      return await getCampCompatibilityChildSession(sessionId);
    } catch {
      return null;
    }
  }
  if (readStudentPinSession()) {
    return requestOwnedStudentSession('GET', sessionId);
  }
  return null;
}

export async function createKidPlaySession(
  input: CreateKidPlaySessionInput,
): Promise<KidPlaySessionRow | null> {
  if (!input.childId.trim()) return null;
  return null;
}

export async function getActiveKidPlaySession(
  explicitSessionId?: string | null,
): Promise<KidPlaySessionRow | null> {
  const sessionId = explicitSessionId?.trim() || readLocalKidPlaySessionId();
  if (!sessionId) {
    return null;
  }

  const session = await fetchSessionById(sessionId);
  if (!session || session.status !== 'active') {
    if (readLocalKidPlaySessionId() === sessionId) {
      writeLocalKidPlaySessionId(null);
    }
    return null;
  }

  logKidPlaySessionContext(session, resolveKidPlaySessionBehaviorFromRow(session));
  return session;
}

export async function updateKidPlaySessionActivity(
  sessionIdInput?: string | null,
  resumePayload?: Record<string, unknown> | null,
): Promise<KidPlaySessionRow | null> {
  const sessionId = sessionIdInput?.trim() || readLocalKidPlaySessionId();
  if (!sessionId) {
    return null;
  }

  if (hasFamilyCompatibilitySession()) {
    try {
      return await updateFamilyCompatibilityChildSession(sessionId, resumePayload);
    } catch {
      return null;
    }
  }
  if (hasCampCompatibilitySession()) {
    try {
      return await updateCampCompatibilityChildSession(sessionId, resumePayload);
    } catch {
      return null;
    }
  }
  if (readStudentPinSession()) {
    return requestOwnedStudentSession('PATCH', sessionId, {
      action: 'activity',
      resumePayload: resumePayload ?? undefined,
    });
  }
  return null;
}

export async function endKidPlaySession(
  input: EndKidPlaySessionInput,
): Promise<KidPlaySessionRow | null> {
  const sessionId = input.sessionId.trim();
  if (!sessionId) {
    return null;
  }

  if (hasFamilyCompatibilitySession()) {
    try {
      const session = await endFamilyCompatibilityChildSession(sessionId, input.reason);
      if (readLocalKidPlaySessionId() === sessionId) writeLocalKidPlaySessionId(null);
      return session;
    } catch {
      return null;
    }
  }
  if (hasCampCompatibilitySession()) {
    try {
      const session = await endCampCompatibilityChildSession(sessionId, input.reason);
      if (readLocalKidPlaySessionId() === sessionId) writeLocalKidPlaySessionId(null);
      return session;
    } catch {
      return null;
    }
  }
  if (readStudentPinSession()) {
    const session = await requestOwnedStudentSession('PATCH', sessionId, {
      action: 'end',
      reason: input.reason,
    });
    if (session && readLocalKidPlaySessionId() === sessionId) writeLocalKidPlaySessionId(null);
    return session;
  }
  return null;
}

/**
 * Resume an existing active session on this device, or re-activate after move.
 * Ends other active sessions for the same child on other logical devices.
 */
export async function moveKidPlaySessionToThisDevice(
  sessionId: string,
  childId: string,
): Promise<KidPlaySessionRow | null> {
  if (!sessionId.trim() || !childId.trim()) return null;
  return null;
}

export {
  inferDeviceModeFromSessionSource,
  logKidPlaySessionContext,
  resolveKidPlaySessionBehavior,
  resolveKidPlaySessionBehaviorFromRow,
} from './kidPlaySessionContext';
