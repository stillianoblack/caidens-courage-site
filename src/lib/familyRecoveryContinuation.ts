import { applyProgramPortalUnlock } from '../config/portalContext';
import { STORY_BOOKS_CLAIM_PATH } from '../config/courageRoutes';
import type { ActivePilotProgram } from '../types/pilotProgram';

/** Open the normal Family Portal session, then the Academy claim page. Family role only. */
export function continueVerifiedFamily(program: ActivePilotProgram): string {
  if (program.programType !== 'Independent Family' || program.facilitatorAccessCode) {
    throw new Error('family_continuation_refused');
  }
  applyProgramPortalUnlock(program, 'family', program.familyAccessCode);
  return STORY_BOOKS_CLAIM_PATH;
}
