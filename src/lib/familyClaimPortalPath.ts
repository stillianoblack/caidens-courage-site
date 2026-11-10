import { FAMILY_CLAIM_PATH, PORTAL_PATH } from '../config/courageRoutes';

/**
 * Legacy /claim links open the parent guide with claim mode on.
 * Preserve a purchase-claim return when the link includes one.
 */
export function buildFamilyClaimPortalPath(search: string): string {
  const current = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const next = new URLSearchParams();
  const code = current.get('code')?.trim();
  if (code) next.set('code', code);
  next.set('audience', 'parents');
  next.set('claim', '1');
  const claimReturn = current.get('return')?.trim();
  if (claimReturn) next.set('return', claimReturn);
  return `${PORTAL_PATH}?${next.toString()}`;
}

function claimPathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
  return pathname;
}

/**
 * Rewrite a document load of /claim before React Router reads the URL.
 * A client-side <Navigate> from this lazy route updates the address bar and
 * then leaves the router on /claim, so the portal never mounts.
 */
export function replaceLegacyFamilyClaimPath(
  location: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location,
  history: Pick<History, 'state' | 'replaceState'> = window.history,
): boolean {
  if (claimPathname(location.pathname) !== FAMILY_CLAIM_PATH) return false;
  history.replaceState(
    history.state,
    '',
    `${buildFamilyClaimPortalPath(location.search)}${location.hash || ''}`,
  );
  return true;
}
