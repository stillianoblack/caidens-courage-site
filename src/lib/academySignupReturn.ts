import { PORTAL_PATH, STORY_BOOKS_CLAIM_PATH } from '../config/courageRoutes';
import { isIndependentFamilyType } from './independentFamilyProgram';

export const ACADEMY_CLAIM_RETURN = 'academy-claim';

const RETURN_DESTINATIONS: Record<string, string> = {
  [ACADEMY_CLAIM_RETURN]: STORY_BOOKS_CLAIM_PATH,
};

export function academyClaimReturnPath(value: string | null | undefined): string | null {
  if (!value) return null;
  return RETURN_DESTINATIONS[value] ?? null;
}

export function academyClaimReturnFromSearch(search: string): string | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return academyClaimReturnPath(params.get('return'));
}

export function academyClaimSignupPath(): string {
  return `/pilot-program-signup?return=${ACADEMY_CLAIM_RETURN}`;
}

export function academyClaimSignInPath(): string {
  return `${PORTAL_PATH}?audience=parents&return=${ACADEMY_CLAIM_RETURN}`;
}

export function familySignInPath(academyReturn: boolean): string {
  return academyReturn ? academyClaimSignInPath() : `${PORTAL_PATH}?audience=parents`;
}

export function educatorSignInPath(): string {
  return `${PORTAL_PATH}?audience=educators`;
}

export function existingAccountSignIn(programType: string, academyReturn: boolean): {
  prompt: string;
  href: string;
} {
  if (isIndependentFamilyType(programType)) {
    return {
      prompt: 'Already have a Family account?',
      href: familySignInPath(academyReturn),
    };
  }
  if (programType === 'Teacher / Classroom') {
    return {
      prompt: 'Already have an educator account?',
      href: educatorSignInPath(),
    };
  }
  return {
    prompt: 'Already have a program account?',
    href: educatorSignInPath(),
  };
}

const FAMILY_CLAIM_RETURN_REASONS = new Set([
  'independent-family-unlock',
  'parent-claim-family',
  'parent-claim-code-complete',
  'parent-claim-via-pin',
]);

export function familyPortalDestination(destination: string, reason: string, search: string): string {
  if (!FAMILY_CLAIM_RETURN_REASONS.has(reason)) return destination;
  return academyClaimReturnFromSearch(search) || destination;
}
