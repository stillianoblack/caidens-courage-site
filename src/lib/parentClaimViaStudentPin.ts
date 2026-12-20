import type { ActivePilotProgram } from '../types/pilotProgram';

export type ParentClaimViaStudentPinInput = {
  program: ActivePilotProgram;
  accessCode: string;
  participantId: string;
  childDisplayName?: string;
  parentEmail: string;
  parentFirstName?: string;
  parentLastName?: string;
  parentPhone?: string;
};

export type ParentClaimViaStudentPinResult = {
  success: boolean;
  message?: string;
  familyProgram?: ActivePilotProgram;
  overviewPath?: string;
};

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export async function completeParentClaimViaStudentPin(
  input: ParentClaimViaStudentPinInput,
): Promise<ParentClaimViaStudentPinResult> {
  const email = input.parentEmail.trim();
  if (!isValidEmail(email)) {
    return { success: false, message: 'Enter a valid parent/guardian email.' };
  }

  return {
    success: false,
    message:
      'A student PIN cannot authorize a parent claim or change the invited guardian email. Use the family claim invitation.',
  };
}
