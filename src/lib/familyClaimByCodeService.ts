export type FamilyClaimByCodeLookup = {
  participantId: string;
  childDisplayName: string;
  programCode: string;
  programName?: string;
  parentConnectionStatus: string;
  alreadyClaimed: boolean;
  invitedParentEmail?: string;
  parentFirstName?: string;
  parentLastName?: string;
  parentPhone?: string;
};

export type FamilyClaimByCodeResult = {
  success: boolean;
  message: string;
  familyProgramCode?: string;
  participantId?: string;
  welcomeEmailSkipped?: boolean;
};

export async function lookupStudentByFamilyClaimCode(
  claimCode: string,
): Promise<{ student?: FamilyClaimByCodeLookup; error?: string }> {
  const code = claimCode.trim().toUpperCase();
  if (!code) {
    return { error: 'Enter a family claim code.' };
  }

  return {
    error:
      'Family claim codes cannot be looked up from the browser. Use the Family Portal invitation and email verification.',
  };
}

export async function claimStudentWithFamilyClaimCode(input: {
  claimCode: string;
  parentFirstName: string;
  parentLastName: string;
  parentEmail: string;
  parentPhone?: string;
  accessCode?: string;
}): Promise<FamilyClaimByCodeResult> {
  const claimCode = input.claimCode.trim().toUpperCase();
  const parentEmail = input.parentEmail.trim();

  if (!claimCode || !parentEmail) {
    return { success: false, message: 'Claim code and parent email are required.' };
  }

  return {
    success: false,
    message:
      'Use the Family Portal claim invitation and email verification to connect this student. A typed email is not enough.',
  };
}
