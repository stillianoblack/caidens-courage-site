import { browserRuntimeHeaders } from './supabaseRuntimeContext';

export type AdminProgramEditInput = {
  programCode: string;
  displayName: string;
  groupName: string;
  programType: string;
  confirmPortalChange?: boolean;
};

export async function updatePilotProgramForAdmin(
  input: AdminProgramEditInput,
): Promise<{ success: true } | { success: false; message: string; code?: string }> {
  let response: Response;
  try {
    response = await fetch('/.netlify/functions/admin-pilot-program-edit', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...browserRuntimeHeaders(),
      },
      body: JSON.stringify(input),
    });
  } catch {
    return { success: false, message: 'Program could not be updated.' };
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    return {
      success: false,
      message: body?.error || 'Program could not be updated.',
      code: body?.code,
    };
  }
  return { success: true };
}
