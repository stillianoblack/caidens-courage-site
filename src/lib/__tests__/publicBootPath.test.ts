import fs from 'fs';
import path from 'path';
import { isPortalBootPath, isPublicMarketingBootPath } from '../routeBootExperience';

const read = (relativePath: string): string =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

describe('public boot path isolation', () => {
  test('treats marketing and bookstore routes as public', () => {
    expect(isPublicMarketingBootPath('/')).toBe(true);
    expect(isPublicMarketingBootPath('/story/books')).toBe(true);
    expect(isPortalBootPath('/program-dashboard')).toBe(true);
    expect(isPortalBootPath('/play/session/abc')).toBe(true);
  });

  test('does not eager-import Academy shells or kid-play panels from App', () => {
    const app = read('src/App.tsx');
    const kidPlayRoutes = read('src/routes/kidPlayShellChildRoutes.tsx');
    expect(app).not.toContain("import ProgramDashboardPage from './pages/ProgramDashboardPage'");
    expect(app).not.toContain("import KidPlaySessionLayout from './pages/KidPlaySessionLayout'");
    expect(app).toContain("React.lazy(() => import('./pages/ProgramDashboardPage'))");
    expect(app).toContain("React.lazy(() => import('./pages/KidPlaySessionLayout'))");
    expect(kidPlayRoutes).not.toContain("from '../components/family-portal/panels/FamilyContinueLearningPanel'");
    expect(kidPlayRoutes).toContain("import('../components/family-portal/panels/FamilyContinueLearningPanel')");
  });

  test('keeps Academy loader copy off the public navigation fallback', () => {
    expect(read('src/components/NavigationLoader.tsx')).not.toContain('Loading Focus Flame Academy...');
    expect(read('src/components/PublicRouteLoader.tsx')).toContain('Courage Begins Within.');
    expect(read('src/config/publicArchitecturePreview.ts')).toContain('export const ENABLE_HERITAGE_PUBLIC_ARCHITECTURE = true');
    expect(read('src/config/publicArchitecturePreview.ts')).not.toContain('ENABLE_DEVELOPMENT_PREVIEWS');
    expect(read('src/App.tsx')).toContain('<Route path={ACADEMY_PATH} element={<AcademyDiscoveryPage />} />');
    expect(read('src/components/courage/CourageFooter.tsx')).toContain('STORY_CHARACTERS_INTRO_PATH');
    expect(read('src/routes/lazyPages.tsx')).toContain("export { default as HomePage } from '../pages/Home';");
  });

  test('keeps the production /resources page and hard-redirects public aliases', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('<Route path="/resources" element={<CourageResourcesPage />} />');
    expect(app).toContain('<Route path="/product" element={<PublicHardRedirect to={STORY_BOOKS_PATH} />} />');
    expect(app).not.toContain('<Route path="/resources" element={<Navigate to={BRAVE_MIND_CLUB_PATH} replace />} />');
  });

  test('reloads public preview aliases instead of client-side redirects', () => {
    expect(read('src/components/courage/PreviewArchitectureRedirect.tsx')).toContain('PublicDocumentRedirect');
    expect(read('src/components/courage/PreviewArchitectureRedirect.tsx')).not.toContain('<Navigate');
    expect(read('src/pages/AcademyDiscoveryPage.tsx')).toContain('PublicDocumentRedirect');
    expect(read('src/components/schools/LegacySchoolRouteRedirect.tsx')).toContain('PublicDocumentRedirect');
  });
});
