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
import '../design-system/components/b4-insights-drawer.css';
import '../components/portal/portal-header.css';
import '../components/family-portal/family-dashboard.css';
import '../components/family-portal/family-mobile-bottom-nav.css';
import '../design-system/kids-adventure/kids-adventure-visual-system.css';
import '../design-system/kids-adventure/kids-adventure-visual-system-desktop.css';
import '../components/portal/portal-shell.css';
import { readActivePilotProgram } from '../config/activePilotProgram';
import { resolveTrackingProgramCode } from '../lib/activeProgramContext';
import FamilyPortalDevDiagnosticBanner from '../components/family-portal/FamilyPortalDevDiagnosticBanner';
import { PORTAL_PATH } from '../config/courageRoutes';
import { replaceWithPortalRoute } from '../lib/portalHardNavigation';
import { requestGalleryCountsRefresh } from '../lib/galleryNavCounts';
import { readLegacyFamilyPortalSession } from '../config/familyPortalAccess';
import { afterIdle } from '../lib/defer';
import { FAMILY_PORTAL_TITLE, FAMILY_SIDEBAR_NAV } from '../data/familyPortalContent';
import { resolvePortalPageTitle, isMobileFamilyGameplayShellRoute } from '../lib/familyPortalNav';
import { isKidFacingPortalRoute } from '../lib/kidFacingPortalRoutes';
import PortalRouteLoader from '../components/portal/PortalRouteLoader';
import { prefetchFamilyPortalRoutes } from '../lib/portalRoutePrefetch';
import { ensureFamilyPortalProgramSync } from '../lib/portalProgramAssignment';
import { useFamilyPortalShell } from '../hooks/useFamilyPortalShell';
import { useFamilyMobileNav } from '../hooks/useFamilyMobileNav';
import { useFamilyPortalRightRail } from '../hooks/useFamilyPortalRightRail';
import '../components/family-portal/inventory-help-rail.css';
import { OPEN_FOCUS_FLAME_JOURNEY_EVENT } from '../lib/focusFlameJourney';
import { familyGoalsPath, familySettingsTabPath } from '../lib/familyPortalPaths';
import { isAdminAdventurePreviewActive } from '../lib/adventureVisibility';
import { OPEN_PROGRAM_GOALS_EVENT } from '../lib/openProgramGoals';
import { resetPortalInteractionState } from '../lib/resetPortalInteractionState';
import { ActiveParticipantProvider } from '../context/ActiveParticipantContext';
import ActiveParticipantPickerGate from '../components/family-portal/ActiveParticipantPickerGate';
import KidPlayFamilySoftLockGate from '../components/kid-play-shell/KidPlayFamilySoftLockGate';
import { isKidPlayFamilySoftLocked } from '../lib/kidPlayFamilySoftLock';
import { resolvePwaStandaloneLaunchPath } from '../lib/pwaStandaloneLaunch';
import { isProtectedAcademyPath } from '../lib/academyAccessPaths';
import AcademyMembershipGate from '../components/family-portal/AcademyMembershipGate';
import FamilyShareInviteDrawer from '../components/family-portal/FamilyShareInviteDrawer';

export default function FamilyPortalLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const hasSession = readLegacyFamilyPortalSession();
  const adminPreviewAccess = isAdminAdventurePreviewActive(location.search);
  const canAccessShell = hasSession || adminPreviewAccess;
  const pageTitle = resolvePortalPageTitle(location.pathname);
  const activeProgram = readActivePilotProgram();
  const [programCode, setProgramCode] = useState(
    () => resolveTrackingProgramCode() ?? activeProgram?.programCode ?? '',
  );
  const [familySoftLocked, setFamilySoftLocked] = useState(() => isKidPlayFamilySoftLocked());
  const [shareInviteOpen, setShareInviteOpen] = useState(false);

  useEffect(() => {
    setFamilySoftLocked(isKidPlayFamilySoftLocked());
  }, [location.pathname]);

  const { linkedCampLabel, notifications } = useFamilyPortalShell(programCode);
  const { isMobileNav } = useFamilyMobileNav();
  const isMobileGameRoute =
    isMobileNav && isMobileFamilyGameplayShellRoute(location.pathname);
  const familyPortalRightRail = useFamilyPortalRightRail(isMobileGameRoute);
  const kidFacingRoute = isKidFacingPortalRoute(location.pathname) || isMobileGameRoute;
  const isPlayPauseRoute = location.pathname.endsWith('/play-pause');

  const sidebarProps = useMemo(
    () => ({
      navItems: FAMILY_SIDEBAR_NAV,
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
    resetPortalInteractionState();
  }, [location.pathname, location.search]);

  useEffect(() => {
    document.title = `${FAMILY_PORTAL_TITLE} | Caiden's Courage`;
    if (hasSession) {
      const resolved = ensureFamilyPortalProgramSync();
      setProgramCode(resolved.code ?? resolveTrackingProgramCode() ?? activeProgram?.programCode ?? '');
    }
    prefetchFamilyPortalRoutes();
  }, [activeProgram?.programCode, hasSession]);

  useEffect(() => {
    afterIdle(() => requestGalleryCountsRefresh());
  }, []);

  useEffect(() => {
    const launchPath = resolvePwaStandaloneLaunchPath(location.pathname, hasSession);
    if (launchPath) {
      navigate(launchPath, { replace: true });
    }
  }, [hasSession, location.pathname, navigate]);

  useEffect(() => {
    if (!canAccessShell) {
      replaceWithPortalRoute(PORTAL_PATH);
    }
  }, [canAccessShell, navigate]);

  if (!canAccessShell) {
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
          footer={
            <footer className="family-miniFooter">© 2026 Caiden&apos;s Courage™ Family Portal</footer>
          }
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
      {activeProgram ? (
        <FamilyShareInviteDrawer
          open={shareInviteOpen}
          onClose={() => setShareInviteOpen(false)}
          program={activeProgram}
        />
      ) : null}
    </ActiveParticipantProvider>
  );
}
