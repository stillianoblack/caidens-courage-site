import {
  ACADEMY_EDUCATORS_PATH,
  ACADEMY_FAMILIES_PATH,
  ACADEMY_PATH,
  ACADEMY_PROGRAMS_PATH,
  ACADEMY_RESOURCES_PATH,
} from './courageRoutes';
import { CAMPS_PAGE, PARENTS_PAGE, SCHOOLS_PAGE, TEACHERS_PAGE } from './personaPages';

export type AcademyAudience = 'overview' | 'families' | 'educators' | 'programs' | 'resources';

export const ACADEMY_NAV = [
  { id: 'discover', label: 'Discover', to: ACADEMY_PATH },
  { id: 'families', label: 'Families', to: ACADEMY_FAMILIES_PATH },
  { id: 'educators', label: 'Educators', to: ACADEMY_EDUCATORS_PATH },
  { id: 'programs', label: 'Programs', to: ACADEMY_PROGRAMS_PATH },
  { id: 'resources', label: 'Resources', to: ACADEMY_RESOURCES_PATH },
] as const;

export const ACADEMY_EXPLORE_HREF = '/';

export const ACADEMY_HASH_DESTINATIONS: Record<string, string> = {
  overview: ACADEMY_PATH,
  philosophy: ACADEMY_PATH,
  families: ACADEMY_FAMILIES_PATH,
  parents: ACADEMY_FAMILIES_PATH,
  educators: ACADEMY_EDUCATORS_PATH,
  teachers: ACADEMY_EDUCATORS_PATH,
  programs: ACADEMY_PROGRAMS_PATH,
  camps: ACADEMY_PROGRAMS_PATH,
  schools: ACADEMY_PROGRAMS_PATH,
  pricing: ACADEMY_PROGRAMS_PATH,
  pilot: `${ACADEMY_PROGRAMS_PATH}#pilot`,
  resources: ACADEMY_RESOURCES_PATH,
};

export const ACADEMY_SEO: Record<AcademyAudience, { title: string; description: string; path: string }> = {
  overview: {
    title: "Focus Flame Academy | Caiden's Courage",
    description:
      'Focus Flame Academy brings story-powered learning, emotional awareness, and focus practice to families, educators, and community programs.',
    path: ACADEMY_PATH,
  },
  families: {
    title: PARENTS_PAGE.documentTitle,
    description: PARENTS_PAGE.heroSubtitle,
    path: ACADEMY_FAMILIES_PATH,
  },
  educators: {
    title: TEACHERS_PAGE.documentTitle,
    description: TEACHERS_PAGE.heroSubtitle,
    path: ACADEMY_EDUCATORS_PATH,
  },
  programs: {
    title: "Focus Flame Academy Programs | Caiden's Courage",
    description:
      'Camps, community programs, and school or district pilots for Focus Flame Academy, including existing pricing, eligibility, and inquiry destinations.',
    path: ACADEMY_PROGRAMS_PATH,
  },
  resources: {
    title: "Focus Flame Academy Resources | Caiden's Courage",
    description:
      'Discover Courage Club collections for creating, practicing, and playing, without duplicating the full resource library.',
    path: ACADEMY_RESOURCES_PATH,
  },
};

export function academyAudienceFromPath(pathname: string): AcademyAudience | null {
  if (pathname === ACADEMY_PATH || pathname === `${ACADEMY_PATH}/`) return 'overview';
  if (pathname === ACADEMY_FAMILIES_PATH) return 'families';
  if (pathname === ACADEMY_EDUCATORS_PATH) return 'educators';
  if (pathname === ACADEMY_PROGRAMS_PATH) return 'programs';
  if (pathname === ACADEMY_RESOURCES_PATH) return 'resources';
  return null;
}

export const ACADEMY_PROGRAM_PAGES = {
  camps: CAMPS_PAGE,
  schools: SCHOOLS_PAGE,
} as const;
