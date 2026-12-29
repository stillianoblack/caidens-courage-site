import React, { Suspense } from 'react';
import { Navigate, Route } from 'react-router-dom';
import {
  B4FocusFlightPage,
  B4PortalCheckInPage,
  B4PortalFeelingFinderPage,
  B4PortalMissionPage,
  B4PortalPage,
  B4PortalWeek1Page,
  CaidenQuestHubPage,
  CaidenQuestPage,
  CharliePortalHubPage,
  CharliePortalMissionPage,
  MirandaPortalHubPage,
  MirandaPortalMissionPage,
  StoryModePage,
  StoryQuestIntroPage,
  ZekePortalHubPage,
  ZekePortalMissionPage,
} from '../routes/lazyPages';
import KidPlayShellLoader from '../components/kid-play-shell/KidPlayShellLoader';

const FamilyContinueLearningPanel = React.lazy(
  () => import('../components/family-portal/panels/FamilyContinueLearningPanel'),
);
const FamilyInventoryPanel = React.lazy(
  () => import('../components/family-portal/panels/FamilyInventoryPanel'),
);
const FamilyCharacterProfilePage = React.lazy(
  () => import('../components/family-portal/panels/FamilyCharacterProfilePage'),
);
const KidPlayShellComingSoonPanel = React.lazy(
  () => import('../components/kid-play-shell/KidPlayShellComingSoonPanel'),
);
const KidPlayCharacterCollectionPanel = React.lazy(
  () => import('../components/kid-play-shell/KidPlayCharacterCollectionPanel'),
);
const KidArcadePanel = React.lazy(() => import('../components/kid-play-shell/KidArcadePanel'));
const KidPlayShellPage = React.lazy(() => import('../components/kid-play-shell/KidPlayShellPage'));

function KidPlayLazy({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<KidPlayShellLoader fullScreen={false} />}>{children}</Suspense>;
}

/** Nested kid play shell routes — missions stay under /play/session/:id/kids/... */
export const kidPlayShellChildRoutes = (
  <>
    <Route
      index
      element={
        <KidPlayLazy>
          <FamilyContinueLearningPanel kidPlayShell />
        </KidPlayLazy>
      }
    />
    <Route
      path="weekly-adventures"
      element={
        <KidPlayLazy>
          <FamilyContinueLearningPanel kidPlayShell />
        </KidPlayLazy>
      }
    />
    <Route
      path="collections"
      element={
        <KidPlayLazy>
          <KidPlayShellPage>
            <FamilyInventoryPanel kidPlayShell />
          </KidPlayShellPage>
        </KidPlayLazy>
      }
    />
    <Route path="inventory" element={<Navigate to="../collections" replace />} />
    <Route path="characters">
      <Route
        index
        element={
          <KidPlayLazy>
            <KidPlayShellPage>
              <KidPlayCharacterCollectionPanel />
            </KidPlayShellPage>
          </KidPlayLazy>
        }
      />
      <Route
        path=":characterId"
        element={
          <KidPlayLazy>
            <FamilyCharacterProfilePage />
          </KidPlayLazy>
        }
      />
    </Route>
    <Route path="arcade">
      <Route
        index
        element={
          <KidPlayLazy>
            <KidPlayShellPage>
              <KidArcadePanel />
            </KidPlayShellPage>
          </KidPlayLazy>
        }
      />
      <Route path="b4-focus-flight" element={<B4FocusFlightPage />} />
      <Route path="story" element={<StoryQuestIntroPage />} />
      <Route path="story/:chapterId" element={<StoryModePage />} />
    </Route>
    <Route
      path="rewards"
      element={
        <KidPlayLazy>
          <KidPlayShellPage>
            <KidPlayShellComingSoonPanel moduleLabel="Rewards" />
          </KidPlayShellPage>
        </KidPlayLazy>
      }
    />
    <Route path="kids/caiden" element={<CaidenQuestHubPage />} />
    <Route path="kids/caiden/:questId" element={<CaidenQuestPage />} />
    <Route path="kids/miranda" element={<MirandaPortalHubPage />} />
    <Route path="kids/miranda/:missionId" element={<MirandaPortalMissionPage />} />
    <Route path="kids/b4" element={<B4PortalPage />} />
    <Route path="kids/b4/check-in" element={<B4PortalCheckInPage />} />
    <Route path="baseline-check" element={<B4PortalCheckInPage />} />
    <Route path="kids/b4/week-1" element={<B4PortalWeek1Page />} />
    <Route path="kids/b4/feeling-finder" element={<B4PortalFeelingFinderPage />} />
    <Route path="kids/b4/:missionId" element={<B4PortalMissionPage />} />
    <Route path="kids/charlie" element={<CharliePortalHubPage />} />
    <Route path="kids/charlie/:missionId" element={<CharliePortalMissionPage />} />
    <Route path="kids/zeke" element={<ZekePortalHubPage />} />
    <Route path="kids/zeke/:missionId" element={<ZekePortalMissionPage />} />
  </>
);
