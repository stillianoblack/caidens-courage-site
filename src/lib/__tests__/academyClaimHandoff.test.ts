import { captureAcademyClaimToken, releaseAcademyClaimToken } from '../academyClaimHandoff';

describe('academy claim handoff', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  test('does not read or store a token from the path, query, or hash', () => {
    window.sessionStorage.setItem('cc-academy-claim', 'invite-fixture-token');
    window.history.replaceState(null, '', '/story/books/claim/invite-fixture-token?token=invite-fixture-token#token=invite-fixture-token');

    expect(captureAcademyClaimToken()).toBe('');
    expect(window.location.href).not.toContain('invite-fixture-token');
    expect(window.location.pathname).toBe('/story/books/claim');
    expect(window.sessionStorage.getItem('cc-academy-claim')).toBeNull();
    expect(JSON.stringify(window.localStorage)).not.toContain('invite-fixture-token');
    expect(JSON.stringify(window.sessionStorage)).not.toContain('invite-fixture-token');

    releaseAcademyClaimToken();
    expect(captureAcademyClaimToken()).toBe('');
  });

  test('a clean claim page stores nothing', () => {
    window.history.replaceState(null, '', '/story/books/claim');
    expect(captureAcademyClaimToken()).toBe('');
    expect(window.sessionStorage.length).toBe(0);
    expect(window.localStorage.length).toBe(0);
  });
});
