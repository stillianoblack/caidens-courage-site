import type {
  ActivePilotProgram,
  PilotPricingTier,
  PilotProgramRecord,
  PilotProgramSignupInput,
  PilotProgramType,
} from '../types/pilotProgram';
import type { AdminProgramDirectoryRecord } from '../types/adminProgramDirectory';
import { recordToActivePilotProgram } from '../config/activePilotProgram';
import {
  INDEPENDENT_FAMILY_PRICING_TIER,
  INDEPENDENT_FAMILY_PROGRAM_TYPE,
  resolveIndependentFamilyProgramName,
  toDbProgramType,
} from './independentFamilyProgram';
import { mapAgeGradeBandToLegacyAgeRange } from './pilotProgramAgeGrade';
import { resolveDefaultPilotFeatureFlags } from './pilotProgramFeatureFlags';
import { deriveEstimatedStudentsFromRange } from './pilotProgramStudentRange';
import { resolvePilotPortalPrep } from './pilotProgramPortalPrep';
import { normalizeAccessCodeInput } from './portalAccessCodes';
import { generateStablePilotCodeToken } from './portalCodeIdentity';
import { logProgramCodeLookup } from './portalDebug';
import { browserRuntimeHeaders } from './supabaseRuntimeContext';
import {
  fetchPortalProgramAccess,
  type PortalProgramAccessClaimContext,
  type PortalProgramAccessIntent,
} from './portalProgramAccessApi';

export type PilotProgramLookupResult = {
  role: 'facilitator' | 'family';
  program: ActivePilotProgram;
};

export function normalizePilotAccessCode(raw: string): string {
  return normalizeAccessCodeInput(raw);
}

export type PilotProgramLookupStatus =
  | 'found'
  | 'not_found'
  | 'invalid_credential'
  | 'verification_required'
  | 'unavailable'
  | 'error';

export type PilotProgramLookupResponse = {
  status: PilotProgramLookupStatus;
  result: PilotProgramLookupResult | null;
  claimCodeContext?: PortalProgramAccessClaimContext;
};

export async function lookupPilotProgramByAccessCode(
  rawCode: string,
): Promise<PilotProgramLookupResult | null> {
  const response = await lookupPilotProgramByAccessCodeDetailed(rawCode);
  return response.result;
}

/** Supabase-only lookup — never falls back to browser-stored programs. */
export async function lookupPilotProgramByAccessCodeDetailed(
  rawCode: string,
  options: {
    intent?: PortalProgramAccessIntent;
    credential?: string;
    rememberDevice?: boolean;
    completeParentClaim?: boolean;
    verificationCode?: string;
  } = {},
): Promise<PilotProgramLookupResponse> {
  const normalized = normalizePilotAccessCode(rawCode);
  if (!normalized) return { status: 'not_found', result: null };
  const lookup = await fetchPortalProgramAccess({
    accessCode: normalized,
    intent: options.intent,
    credential: options.credential,
    rememberDevice: options.rememberDevice,
    completeParentClaim: options.completeParentClaim,
    verificationCode: options.verificationCode,
  });
  const response: PilotProgramLookupResponse =
    lookup.status === 'found'
      ? {
          status: 'found',
          result: { role: lookup.role, program: lookup.program },
          ...(lookup.claimCodeContext ? { claimCodeContext: lookup.claimCodeContext } : {}),
        }
      : { status: lookup.status, result: null };
  logProgramCodeLookup(rawCode, response);
  return response;
}

export type PilotProgramRecoveryResult = {
  program_name: string;
  masked_facilitator_code: string;
  masked_family_code: string;
  program: ActivePilotProgram;
};

export const PORTAL_RECOVERY_REQUEST_MESSAGE =
  'If a matching program exists, a verification code is on its way to the administrator email on file. It expires in 10 minutes and works once.';
export const PORTAL_RECOVERY_CODE_FAILURE = 'That code is not valid.';

async function postPortalCodeRecovery(body: Record<string, string>) {
  const response = await fetch('/.netlify/functions/portal-code-recovery', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...browserRuntimeHeaders(),
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  return { response, payload };
}

/** Request a verification code. Never returns access credentials. */
export async function requestPilotProgramRecovery(
  programName: string,
  adminEmail: string,
): Promise<{ accepted: boolean; message: string }> {
  const email = adminEmail.trim().toLowerCase();
  const nameQuery = programName.trim();
  if (!email || !nameQuery) {
    return { accepted: false, message: PORTAL_RECOVERY_REQUEST_MESSAGE };
  }

  try {
    const { response, payload } = await postPortalCodeRecovery({
      action: 'request',
      programName: nameQuery,
      adminEmail: email,
    });
    const message = typeof payload?.message === 'string' ? payload.message : PORTAL_RECOVERY_REQUEST_MESSAGE;
    return { accepted: Boolean(response.ok && payload?.success), message };
  } catch {
    return { accepted: false, message: 'We could not finish that request. Try again in a moment.' };
  }
}

/** Confirm a verification code, then return recovered program access. */
export async function confirmPilotProgramRecovery(
  programName: string,
  adminEmail: string,
  code: string,
): Promise<PilotProgramRecoveryResult | null> {
  const email = adminEmail.trim().toLowerCase();
  const nameQuery = programName.trim();
  if (!email || !nameQuery || !code.trim()) return null;

  try {
    const { response, payload } = await postPortalCodeRecovery({
      action: 'confirm',
      programName: nameQuery,
      adminEmail: email,
      code: code.trim(),
    });
    if (!response.ok || !payload?.success || payload.status !== 'verified' || !payload.match?.program) {
      return null;
    }
    return payload.match as PilotProgramRecoveryResult;
  } catch {
    return null;
  }
}

export type PilotProgramSignupResult =
  | {
      success: true;
      program: ActivePilotProgram;
      participantId?: string;
      redirectDestination?: string;
      reused?: boolean;
    }
  | {
      success: false;
      code:
        | 'validation_error'
        | 'configuration_error'
        | 'timeout'
        | 'duplicate'
        | 'server_error';
      message: string;
      supportCode?: string;
      correlationId?: string;
    };

const PILOT_SIGNUP_TIMEOUT_MS = 15000;
export const UNCERTAIN_FAMILY_SIGNUP_MESSAGE =
  'We could not confirm whether your family access was created. Please do not submit again yet.';

function resolvePricingTier(programType: PilotProgramType): PilotPricingTier {
  switch (programType) {
    case 'Camp / Youth Program':
    case 'After-School Program':
      return 'camp_pilot';
    case 'Teacher / Classroom':
      return 'teacher';
    case 'School':
      return 'school';
    case 'District':
      return 'district';
    case 'Homeschool Group':
      return 'family_group';
    case 'Independent Family':
      return INDEPENDENT_FAMILY_PRICING_TIER;
    default:
      return 'camp_pilot';
  }
}

export function generateProgramCodes(
  _programType: PilotProgramType,
  _programName: string,
  _year = new Date().getFullYear(),
): {
  program_code: string;
  family_access_code: string;
  facilitator_access_code: string | null;
} {
  const token = generateStablePilotCodeToken();

  return {
    program_code: `CMP-${token}`,
    family_access_code: `FAM-${token}`,
    facilitator_access_code: `FAC-${token}`,
  };
}

function buildProgramRecord(
  input: PilotProgramSignupInput,
  codes: ReturnType<typeof generateProgramCodes>,
): PilotProgramRecord {
  const isIndependentFamily = input.programType === INDEPENDENT_FAMILY_PROGRAM_TYPE;
  const resolvedProgramName = isIndependentFamily
    ? resolveIndependentFamilyProgramName(input.programName, input.adminFirstName)
    : input.programName.trim();
  const agreedAt = new Date().toISOString();
  const studentCountRange = isIndependentFamily
    ? input.estimatedStudentCountRange ?? '1 child'
    : input.estimatedStudentCountRange;
  const portalPrep = resolvePilotPortalPrep(input.programType);
  const legacyAgeRange = mapAgeGradeBandToLegacyAgeRange(input.ageGradeBand);
  const ageGradeNotes = input.ageGradeNotes.trim() || null;
  const estimatedStudents =
    studentCountRange != null
      ? input.estimatedStudents ?? deriveEstimatedStudentsFromRange(studentCountRange)
      : isIndependentFamily
        ? 1
        : input.estimatedStudents ?? 0;

  return {
    program_name: resolvedProgramName,
    program_code: codes.program_code,
    program_type: toDbProgramType(input.programType) as PilotProgramRecord['program_type'],
    admin_first_name: input.adminFirstName.trim(),
    admin_email: input.adminEmail.trim(),
    estimated_students: estimatedStudents,
    estimated_student_count_range: studentCountRange,
    account_context: portalPrep.account_context,
    portal_type: portalPrep.portal_type,
    age_grade_band: input.ageGradeBand,
    age_grade_notes: ageGradeNotes,
    feature_flags: resolveDefaultPilotFeatureFlags({
      portalType: portalPrep.portal_type,
      programType: input.programType,
    }),
    age_range: legacyAgeRange,
    group_name: isIndependentFamily
      ? input.groupName.trim() || resolvedProgramName
      : input.groupName.trim(),
    family_access_code: codes.family_access_code,
    facilitator_access_code: codes.facilitator_access_code,
    pricing_tier: resolvePricingTier(input.programType),
    payment_status: 'pending',
    pilot_status: 'active',
    agreed_to_terms: input.agreedToTerms,
    agreed_at: agreedAt,
  };
}

export type AdminPilotProgramsLoad = {
  programs: PilotProgramRecord[];
  error?: 'unauthenticated' | 'forbidden' | 'unavailable' | string;
};

/** Admin-only program roster. Authorization is enforced by the Netlify Function. */
export async function fetchAllPilotProgramsForAdmin(
  _accessToken: string,
): Promise<AdminPilotProgramsLoad> {
  try {
    const response = await fetch('/.netlify/functions/admin-pilot-programs', {
      method: 'GET',
      credentials: 'same-origin',
      headers: browserRuntimeHeaders(),
    });
    if (response.status === 401) return { programs: [], error: 'unauthenticated' };
    if (response.status === 403) return { programs: [], error: 'forbidden' };
    if (!response.ok) {
      return { programs: [], error: 'We couldn’t load your programs. Please try again in a moment.' };
    }
    const payload = await response.json();
    return {
      programs: Array.isArray(payload.programs)
        ? (payload.programs as PilotProgramRecord[])
        : [],
    };
  } catch {
    return { programs: [], error: 'We couldn’t load your programs. Please try again in a moment.' };
  }
}

export function toAdminProgramDirectoryRecord(
  program: PilotProgramRecord,
): AdminProgramDirectoryRecord {
  return {
    id: program.id ?? program.program_code,
    displayName: program.program_name,
    programType: program.program_type,
    status: program.pilot_status,
    createdAt: program.created_at ?? null,
  };
}

export async function submitPilotProgramSignup(
  input: PilotProgramSignupInput,
  options: { requestId?: string } = {},
): Promise<PilotProgramSignupResult> {
  if (!input.agreedToTerms) {
    return {
      success: false,
      code: 'validation_error',
      message: 'Please agree to the Pilot License Terms to continue.',
    };
  }

  const isIndependentFamily = input.programType === INDEPENDENT_FAMILY_PROGRAM_TYPE;
  if (isIndependentFamily && !input.childFirstName?.trim()) {
    return {
      success: false,
      code: 'validation_error',
      message: 'Enter your child’s first name to create family access.',
    };
  }
  const resolvedProgramName = isIndependentFamily
    ? resolveIndependentFamilyProgramName(input.programName, input.adminFirstName)
    : input.programName.trim();
  const codes = generateProgramCodes(input.programType, resolvedProgramName);
  const record = buildProgramRecord(input, codes);

  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), PILOT_SIGNUP_TIMEOUT_MS);
  const approvedRecord: Partial<PilotProgramRecord> = { ...record };
  delete approvedRecord.program_code;
  delete approvedRecord.family_access_code;
  delete approvedRecord.facilitator_access_code;
  try {
    const response = await fetch('/.netlify/functions/pilot-family-signup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Idempotency-Key': options.requestId?.trim() || generateStablePilotCodeToken(),
      },
      body: JSON.stringify({
        record: approvedRecord,
        childFirstName: input.childFirstName?.trim(),
      }),
      signal: controller.signal,
    });
    const payload = (await response.json().catch(() => null)) as
      | {
          success?: boolean;
          code?: PilotProgramSignupResult extends { success: false; code: infer C } ? C : never;
          message?: string;
          program?: PilotProgramRecord;
          participantId?: string;
          redirectDestination?: string;
          reused?: boolean;
          correlationId?: string;
        }
      | null;
    if (!response.ok || !payload?.success || !payload.program) {
      return {
        success: false,
        code: payload?.code || (response.status === 409 ? 'duplicate' : 'server_error'),
        message:
          response.status === 504 || payload?.code === 'timeout'
            ? UNCERTAIN_FAMILY_SIGNUP_MESSAGE
            : payload?.message || "We couldn't create your program. Please try again.",
        correlationId:
          payload?.correlationId ||
          response.headers?.get?.('X-Correlation-Id') ||
          undefined,
      };
    }
    return {
      success: true,
      program: recordToActivePilotProgram(payload.program),
      participantId: payload.participantId,
      redirectDestination:
        payload.redirectDestination ||
        (isIndependentFamily ? '/family-hub' : '/program-dashboard?welcome=1'),
      reused: Boolean(payload.reused),
    };
  } catch (err) {
    const uncertain = err instanceof DOMException && err.name === 'AbortError';
    return {
      success: false,
      code: uncertain ? 'timeout' : 'server_error',
      message: uncertain
        ? UNCERTAIN_FAMILY_SIGNUP_MESSAGE
        : "We couldn't create your program. Please try again.",
    };
  } finally {
    globalThis.clearTimeout(timeout);
  }
}
