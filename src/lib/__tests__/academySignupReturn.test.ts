import { STORY_BOOKS_CLAIM_PATH } from '../../config/courageRoutes';
import {
  academyClaimReturnPath,
  academyClaimSignInPath,
  academyClaimSignupPath,
  existingAccountSignIn,
  familyPortalDestination,
  familySignInPath,
} from '../academySignupReturn';

describe('academy signup return', () => {
  test('allows only the fixed claim destination', () => {
    expect(academyClaimReturnPath('academy-claim')).toBe(STORY_BOOKS_CLAIM_PATH);
    expect(academyClaimReturnPath('/story/books/claim')).toBeNull();
    expect(academyClaimReturnPath('https://example.invalid/story/books/claim')).toBeNull();
    expect(academyClaimReturnPath('academy-claim?token=secret')).toBeNull();
    expect(academyClaimSignupPath()).toBe('/pilot-program-signup?return=academy-claim');
    expect(academyClaimSignInPath()).toBe('/portal?audience=parents&return=academy-claim');
    expect(academyClaimSignInPath()).not.toContain('token');
    expect(familySignInPath(false)).toBe('/portal?audience=parents');
    expect(existingAccountSignIn('Independent Family', false)).toEqual({
      prompt: 'Already have a Family account?',
      href: '/portal?audience=parents',
    });
    expect(existingAccountSignIn('independent_family', true)).toEqual({
      prompt: 'Already have a Family account?',
      href: '/portal?audience=parents&return=academy-claim',
    });
    expect(existingAccountSignIn('Teacher / Classroom', true)).toEqual({
      prompt: 'Already have an educator account?',
      href: '/portal?audience=educators',
    });
    expect(existingAccountSignIn('Camp / Youth Program', true)).toEqual({
      prompt: 'Already have a program account?',
      href: '/portal?audience=educators',
    });
    expect(existingAccountSignIn('Teacher / Classroom', true).href).not.toContain('return=');
  });

  test('returns only a family sign-in to the pending claim', () => {
    expect(familyPortalDestination('/family-hub', 'independent-family-unlock', '?return=academy-claim'))
      .toBe('/story/books/claim');
    expect(familyPortalDestination('/family-hub', 'parent-claim-family', '?return=academy-claim'))
      .toBe('/story/books/claim');
    expect(familyPortalDestination('/program-dashboard', 'facilitator-email-verified', '?return=academy-claim'))
      .toBe('/program-dashboard');
    expect(familyPortalDestination('/family-hub', 'independent-family-unlock', '?return=https://example.invalid'))
      .toBe('/family-hub');
    expect(familyPortalDestination('/family-hub', 'independent-family-unlock', ''))
      .toBe('/family-hub');
  });
});
