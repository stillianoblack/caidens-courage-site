import {
  BLUE_RIBBON_PILOT_PATH,
  FAMILY_HUB_PATH,
  FAMILY_PORTAL_PATH,
  KID_PLAY_SESSION_PATH,
  PILOT_DASHBOARD_PATH,
  PROGRAM_DASHBOARD_PATH,
} from '../config/courageRoutes';

const PORTAL_PREFIXES = [
  '/portal',
  FAMILY_HUB_PATH,
  FAMILY_PORTAL_PATH,
  PROGRAM_DASHBOARD_PATH,
  PILOT_DASHBOARD_PATH,
  BLUE_RIBBON_PILOT_PATH,
  KID_PLAY_SESSION_PATH,
  '/facilitator',
];

export function isPortalBootPath(pathname: string): boolean {
  return PORTAL_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isPublicMarketingBootPath(pathname: string): boolean {
  return !isPortalBootPath(pathname);
}
