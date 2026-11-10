import { continueVerifiedFamily } from '../familyRecoveryContinuation';
import { readActivePortalRole } from '../../config/portalContext';
import { readFamilyPortalSession } from '../../config/familyPortalAccess';
import type { ActivePilotProgram } from '../../types/pilotProgram';

const family: ActivePilotProgram = {
  id: 'program-family',
  programName: 'Testing Family',
  programCode: 'CMP-EXAMPLE',
  programType: 'Independent Family',
  adminFirstName: 'Parent',
  adminEmail: 'parent@example.com',
  estimatedStudents: 1,
  ageRange: 'Ages 8–10',
  groupName: 'Testing Family',
  familyAccessCode: 'FAMILY-EXAMPLE-ONLY',
  facilitatorAccessCode: null,
  pricingTier: 'independent_family',
  paymentStatus: 'pending',
  pilotStatus: 'active',
  agreedAt: '2026-11-09T00:00:00.000Z',
};

describe('family recovery continuation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  test('opens a family portal session and returns the claim page without a code in the address', () => {
    const destination = continueVerifiedFamily(family);

    expect(destination).toBe('/story/books/claim');
    expect(destination).not.toContain('code=');
    expect(readActivePortalRole()).toBe('family');
    expect(readFamilyPortalSession()).toBe(true);
    expect(window.localStorage.getItem('activePortalRole')).toBe('family');
  });

  test('refuses a facilitator code on the recovered family', () => {
    expect(() => continueVerifiedFamily({
      ...family,
      facilitatorAccessCode: 'FAC-DO-NOT-GRANT',
    })).toThrow('family_continuation_refused');
    expect(readFamilyPortalSession()).toBe(false);
    expect(readActivePortalRole()).toBeNull();
  });
});
