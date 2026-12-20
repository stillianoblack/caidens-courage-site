import { readActiveAccessCode } from '../config/portalContext';
import { readActivePilotProgram, recordToActivePilotProgram } from '../config/activePilotProgram';
import type { ActivePilotProgram, PilotProgramRecord } from '../types/pilotProgram';
import { browserRuntimeHeaders } from './supabaseRuntimeContext';

export const ADULT_CLAIM_RECOVERY_MESSAGE =
  "We couldn't securely connect your family account. Please contact your program facilitator for help.";
export const ADULT_CLAIM_TECHNICAL_MESSAGE =
  "We couldn't complete your registration right now. Please try again later.";

export type AdultCampFamilyClaimInput = {
  claimCode: string;
  parentFirstName: string;
  parentLastName: string;
  parentEmail: string;
  parentRole?: string;
  childFirstName: string;
  childNickname?: string;
  verificationCode?: string;
  action?: 'request_verification' | 'complete_claim';
};

export type AdultCampFamilyClaimResult = {
  success: boolean;
  familyProgram?: ActivePilotProgram;
  studentId?: string;
  childDisplayName?: string;
  childFirstName?: string;
  reused?: boolean;
  verificationRequired?: boolean;
  message: string;
};

function publicMessage(code: string | undefined, fallback: string): string {
  if (code === 'technical' || code === 'configuration_error' || code === 'runtime_context_mismatch') {
    return ADULT_CLAIM_TECHNICAL_MESSAGE;
  }
  if (code === 'recovery_required' || code === 'invalid_json' || code === 'account_recovery_required') {
    return fallback;
  }
  if (code === 'verification_required' || code === 'rate_limited') {
    return fallback;
  }
  return fallback;
}

export async function claimAdultCampFamilyFromAssessment(
  input: AdultCampFamilyClaimInput,
): Promise<AdultCampFamilyClaimResult> {
  const campProgram = readActivePilotProgram();
  const accessCode = readActiveAccessCode() || campProgram?.familyAccessCode || '';
  if (!campProgram?.programCode?.trim() || !accessCode.trim()) {
    return { success: false, message: ADULT_CLAIM_RECOVERY_MESSAGE };
  }

  try {
    const response = await fetch('/.netlify/functions/adult-camp-family-claim', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...browserRuntimeHeaders(),
        'X-Camp-Program-Code': campProgram.programCode.trim(),
        'X-Camp-Access-Code': accessCode.trim(),
      },
      body: JSON.stringify({
        claimCode: input.claimCode.trim(),
        parentFirstName: input.parentFirstName.trim(),
        parentLastName: input.parentLastName.trim(),
        parentEmail: input.parentEmail.trim(),
        parentRole: input.parentRole?.trim() || 'Parent',
        childFirstName: input.childFirstName.trim(),
        childNickname: input.childNickname?.trim() || undefined,
        verificationCode: input.verificationCode?.trim() || undefined,
        action: input.action || (input.verificationCode ? 'complete_claim' : 'request_verification'),
      }),
    });
    const payload = (await response.json().catch(() => null)) as {
      success?: boolean;
      code?: string;
      message?: string;
      program?: PilotProgramRecord;
      studentId?: string;
      childDisplayName?: string;
      childFirstName?: string;
      reused?: boolean;
    } | null;

    if (payload?.code === 'verification_required') {
      return {
        success: false,
        verificationRequired: true,
        message: payload.message || 'Enter the verification code sent to the invited guardian email.',
      };
    }

    if (!response.ok || !payload?.success || !payload.program || !payload.studentId) {
      return {
        success: false,
        message: publicMessage(payload?.code, payload?.message || ADULT_CLAIM_TECHNICAL_MESSAGE),
      };
    }

    return {
      success: true,
      familyProgram: recordToActivePilotProgram(payload.program),
      studentId: payload.studentId,
      childDisplayName: payload.childDisplayName,
      childFirstName: payload.childFirstName,
      reused: Boolean(payload.reused),
      message: 'Your private family portal is ready.',
    };
  } catch {
    return { success: false, message: ADULT_CLAIM_TECHNICAL_MESSAGE };
  }
}
