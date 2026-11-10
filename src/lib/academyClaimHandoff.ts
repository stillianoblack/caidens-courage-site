import { STORY_BOOKS_CLAIM_PATH } from '../config/courageRoutes';

const STORAGE_KEY = 'cc-academy-claim';

/**
 * Invitation links no longer carry a token. If an older link still has one,
 * remove it from the address bar without reading it into memory or storage.
 */
export function captureAcademyClaimToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* sessionStorage unavailable */
  }
  const { pathname } = window.location;
  const onClaimPage = pathname === STORY_BOOKS_CLAIM_PATH || pathname.startsWith(`${STORY_BOOKS_CLAIM_PATH}/`);
  if (!onClaimPage) return '';

  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  searchParams.delete('token');
  hashParams.delete('token');
  const search = searchParams.toString();
  const hash = hashParams.toString();
  window.history.replaceState(
    window.history.state,
    '',
    `${STORY_BOOKS_CLAIM_PATH}${search ? `?${search}` : ''}${hash ? `#${hash}` : ''}`,
  );
  return '';
}

export function releaseAcademyClaimToken(): void {
  captureAcademyClaimToken();
}
