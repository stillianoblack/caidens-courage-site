import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import FamilyDashboardSidebar from '../components/family-portal/FamilyDashboardSidebar';
import FamilyUpgradeRailCard from '../components/family-portal/FamilyUpgradeRailCard';
import FamilyDashboardTopBar from '../components/family-portal/FamilyDashboardTopBar';
import FamilyMobileBottomNav from '../components/family-portal/FamilyMobileBottomNav';
import { AppShell } from '../components/portal-design-system';
import '../styles/sharedCssOrder';
import '../components/portal-design-system/portal-design-system.css';
import '../design-system/components/weekly-review-sheet.css';
import '../components/portal/portal-header.css';
import '../components/family-portal/family-dashboard.css';
import '../components/family-portal/family-mobile-bottom-nav.css';
import '../design-system/kids-adventure/kids-adventure-visual-system.css';
import '../design-system/kids-adventure/kids-adventure-visual-system-desktop.css';
import '../components/portal/portal-shell.css';
import { resolveTrackingProgramCode } from '../lib/activeProgramContext';
import FamilyPortalDevDiagnosticBanner from '../components/family-portal/FamilyPortalDevDiagnosticBanner';
import { clearProgramPortalContext } from '../config/portalContext';
import { FAMILY_HUB_PATH, PORTAL_PATH } from '../config/courageRoutes';
import { replaceWithPortalRoute } from '../lib/portalHardNavigation';
import { clearFamilyPortalSession } from '../config/familyPortalAccess';
import { FAMILY_PORTAL_TITLE, PROGRAM_FAMILY_SIDEBAR_NAV } from '../data/familyPortalContent';
import { afterIdle } from '../lib/defer';
import { requestGalleryCountsRefresh } from '../lib/galleryNavCounts';
import {
  resolvePortalPageTitle,
  isMobileFamilyGameplayShellRoute,
} from '../lib/familyPortalNav';
import { isKidFacingPortalRoute } from '../lib/kidFacingPortalRoutes';
import PortalRouteLoader from '../components/portal/PortalRouteLoader';
import { isPortalRoleAllowed } from '../lib/portalSessionGuard';
import { ensureFamilyPortalProgramSync } from '../lib/portalProgramAssignment';
import { prefetchFamilyPortalRoutes } from '../lib/portalRoutePrefetch';
import { useFamilyPortalShell } from '../hooks/useFamilyPortalShell';
import { useFamilyMobileNav } from '../hooks/useFamilyMobileNav';
import { useFamilyPortalRightRail } from '../hooks/useFamilyPortalRightRail';
import '../components/family-portal/inventory-help-rail.css';
import { OPEN_FOCUS_FLAME_JOURNEY_EVENT } from '../lib/focusFlameJourney';
import { familyGoalsPath, familySettingsTabPath } from '../lib/familyPortalPaths';
import { isAdminAdventurePreviewActive } from '../lib/adventureVisibility';
import { OPEN_PROGRAM_GOALS_EVENT } from '../lib/openProgramGoals';
import { ActiveParticipantProvider } from '../context/ActiveParticipantContext';
import { PortalSessionProvider, usePortalSession } from '../context/PortalSessionContext';
import ActiveParticipantPickerGate from '../components/family-portal/ActiveParticipantPickerGate';
import KidPlayFamilySoftLockGate from '../components/kid-play-shell/KidPlayFamilySoftLockGate';
import { isKidPlayFamilySoftLocked } from '../lib/kidPlayFamilySoftLock';
import FamilyParentOnboardingGate from '../components/family-portal/FamilyParentOnboardingGate';
import { isProtectedAcademyPath } from '../lib/academyAccessPaths';
import AcademyMembershipGate from '../components/family-portal/AcademyMembershipGate';
import { resolvePwaStandaloneLaunchPath } from '../lib/pwaStandaloneLaunch';
import '../components/family-portal/parent-first-login-wizard.css';
import FamilyShareInviteDrawer from '../components/family-portal/FamilyShareInviteDrawer';

export default function FamilyHubLayout() {
  return (
    <PortalSessionProvider>
      <FamilyHubLayoutContent />
    </PortalSessionProvider>
  );
}

function FamilyHubLayoutContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const {
    activeProgram,
    familySessionActive: hasSession,
    activeRole: role,
    programCode: sessionProgramCode,
    refreshSession,
  } = usePortalSession();
  const pageTitle = resolvePortalPageTitle(location.pathname, FAMILY_HUB_PATH);
  const [programCode, setProgramCode] = useState(
    () => resolveTrackingProgramCode() ?? sessionProgramCode ?? '',
  );
  const [familySoftLocked, setFamilySoftLocked] = useState(() => isKidPlayFamilySoftLocked());
  const [shareInviteOpen, setShareInviteOpen] = useState(false);
  useEffect(() => {
    setFamilySoftLocked(isKidPlayFamilySoftLocked());
  }, [location.pathname]);
  const sessionValid = Boolean(
    activeProgram && hasSession && role === 'family' && isPortalRoleAllowed(location.pathname),
  );
  const adminPreviewAccess = isAdminAdventurePreviewActive(location.search);
  const canAccessShell = sessionValid || adminPreviewAccess;

  const { linkedCampLabel, notifications, refresh: refreshFamilyPortal, campProgramCode, children, familyLinks } =
    useFamilyPortalShell(programCode);
  const { isMobileNav } = useFamilyMobileNav();
  const isMobileGameRoute =
    isMobileNav && isMobileFamilyGameplayShellRoute(location.pathname, FAMILY_HUB_PATH);
  const familyPortalRightRail = useFamilyPortalRightRail(isMobileGameRoute);
  const kidFacingRoute = isKidFacingPortalRoute(location.pathname, FAMILY_HUB_PATH) || isMobileGameRoute;
  const isPlayPauseRoute = location.pathname.endsWith('/play-pause');

  const handleParentOnboardingFinished = useCallback(async () => {
    await refreshFamilyPortal();
  }, [refreshFamilyPortal]);

  const sidebarProps = useMemo(
    () => ({
      navItems: PROGRAM_FAMILY_SIDEBAR_NAV,
      programCode,
    }),
    [programCode],
  );

  const openFamilyGoalsSettings = useCallback(() => {
    navigate(familyGoalsPath(location.pathname));
  }, [location.pathname, navigate]);

  const openJourneySettings = useCallback(() => {
    navigate(familySettingsTabPath('overview', location.pathname));
  }, [location.pathname, navigate]);

  useEffect(() => {
    const handleOpenGoals = () => openFamilyGoalsSettings();
    const handleOpenJourney = () => openJourneySettings();
    window.addEventListener(OPEN_PROGRAM_GOALS_EVENT, handleOpenGoals);
    window.addEventListener(OPEN_FOCUS_FLAME_JOURNEY_EVENT, handleOpenJourney);
    return () => {
      window.removeEventListener(OPEN_PROGRAM_GOALS_EVENT, handleOpenGoals);
      window.removeEventListener(OPEN_FOCUS_FLAME_JOURNEY_EVENT, handleOpenJourney);
    };
  }, [openFamilyGoalsSettings, openJourneySettings]);

  useEffect(() => {
    if (searchParams.get('openGoals') !== '1') return;
    navigate(familyGoalsPath(location.pathname), { replace: true });
  }, [location.pathname, navigate, searchParams]);

  useEffect(() => {
    document.title = `${FAMILY_PORTAL_TITLE} | Caiden's Courage`;
  }, []);

  useEffect(() => {
    if (sessionValid) {
      const resolved = ensureFamilyPortalProgramSync();
      setProgramCode(resolved.code ?? resolveTrackingProgramCode() ?? sessionProgramCode ?? '');
      refreshSession();
      prefetchFamilyPortalRoutes();
    }
  }, [refreshSession, sessionProgramCode, sessionValid]);

  useEffect(() => {
    if (sessionValid) {
      afterIdle(() => requestGalleryCountsRefresh());
    }
  }, [sessionValid]);

  useEffect(() => {
    const launchPath = resolvePwaStandaloneLaunchPath(location.pathname, sessionValid);
    if (launchPath) {
      navigate(launchPath, { replace: true });
    }
  }, [location.pathname, navigate, sessionValid]);

  useEffect(() => {
    if (!canAccessShell) {
      clearProgramPortalContext();
      clearFamilyPortalSession();
      replaceWithPortalRoute(PORTAL_PATH);
    }
  }, [canAccessShell, navigate]);

  if (!activeProgram || !canAccessShell) {
    return null;
  }

  const gatedOutlet = isProtectedAcademyPath(location.pathname) ? (
    <AcademyMembershipGate programCode={programCode}>
      <Outlet />
    </AcademyMembershipGate>
  ) : (
    <Outlet />
  );

  if (isPlayPauseRoute) {
    return (
      <ActiveParticipantProvider programCode={programCode}>
        <Suspense fallback={<PortalRouteLoader message="Loading your adventure..." fullScreen />}>
          {gatedOutlet}
        </Suspense>
      </ActiveParticipantProvider>
    );
  }

  return (
    <ActiveParticipantProvider programCode={programCode}>
      <ActiveParticipantPickerGate />
      <KidPlayFamilySoftLockGate
        open={familySoftLocked && !isPlayPauseRoute}
        onUnlocked={() => setFamilySoftLocked(false)}
      />
      <FamilyParentOnboardingGate
        programCode={programCode}
        campProgramCode={campProgramCode}
        kidFacingRoute={kidFacingRoute}
        familyLinks={familyLinks}
        children={children}
        onFinished={handleParentOnboardingFinished}
      />
      <div
        className={[
          isMobileNav ? 'portal-shell--familyMobileNav' : '',
          isMobileGameRoute ? 'portal-shell--familyMobileGame' : '',
          kidFacingRoute ? 'kids-adventure-shell' : '',
        ]
          .filter(Boolean)
          .join(' ') || undefined}
      >
        <AppShell
          variant="family"
          rightRail={familyPortalRightRail}
          sidebar={!isMobileNav ? <FamilyDashboardSidebar {...sidebarProps} /> : null}
          topBar={
            isMobileGameRoute
              ? null
              : (
                <FamilyDashboardTopBar
                  pageTitle={pageTitle}
                  linkedCampLabel={linkedCampLabel}
                  notifications={notifications}
                  mobileFamilySimplified={isMobileNav}
                  onOpenShareInvite={() => setShareInviteOpen(true)}
                />
              )
          }
          footer={<footer className="family-miniFooter">© 2026 Caiden&apos;s Courage™ Family Portal</footer>}
        >
          <FamilyPortalDevDiagnosticBanner />
          {isMobileNav && !isMobileGameRoute ? (
            <div className="family-mobileMembership">
              <FamilyUpgradeRailCard />
            </div>
          ) : null}
          <Suspense fallback={<PortalRouteLoader message="Loading Family Portal..." fullScreen />}>
            {gatedOutlet}
          </Suspense>
        </AppShell>
      </div>
      {isMobileNav && !isMobileGameRoute ? <FamilyMobileBottomNav /> : null}
      <FamilyShareInviteDrawer
        open={shareInviteOpen}
        onClose={() => setShareInviteOpen(false)}
        program={activeProgram}
      />
    </ActiveParticipantProvider>
  );
}
