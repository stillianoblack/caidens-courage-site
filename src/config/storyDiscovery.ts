import {
  STORY_BOOKS_INTRO_PATH,
  STORY_CAIDEN_VALE_PATH,
  STORY_CHARACTERS_INTRO_PATH,
  STORY_PATH,
} from './courageRoutes';

export type StoryTab = 'discover' | 'caiden-vale' | 'characters' | 'books';

export const STORY_NAV = [
  { id: 'discover', label: 'Discover', to: STORY_PATH },
  { id: 'caiden-vale', label: 'Caiden Vale', to: STORY_CAIDEN_VALE_PATH },
  { id: 'characters', label: 'Characters', to: STORY_CHARACTERS_INTRO_PATH },
  { id: 'books', label: 'Books', to: STORY_BOOKS_INTRO_PATH },
] as const;

export const STORY_SEO: Record<StoryTab, { title: string; description: string; path: string }> = {
  discover: {
    title: "The World of Courage | Caiden's Courage",
    description: 'Discover a world of courage, friendship and extraordinary minds.',
    path: STORY_PATH,
  },
  'caiden-vale': {
    title: "Discover Caiden Vale | Caiden's Courage",
    description:
      'Enter the fictional Caiden Vale universe, where the Focus Flame awakens courage, friendship, and extraordinary minds.',
    path: STORY_CAIDEN_VALE_PATH,
  },
  characters: {
    title: "Meet the Characters | Caiden's Courage",
    description: 'Meet Caiden, Miranda, Ezekiel, Charlie, and B-4 from the Caiden Vale story world.',
    path: STORY_CHARACTERS_INTRO_PATH,
  },
  books: {
    title: "Caiden Vale and the Focus Flame | Caiden's Courage",
    description: 'Caiden Vale and the Focus Flame, its story, and the available editions.',
    path: STORY_BOOKS_INTRO_PATH,
  },
};

export function storyTabFromPath(pathname: string): StoryTab | null {
  if (pathname === STORY_PATH || pathname === `${STORY_PATH}/`) return 'discover';
  if (pathname === STORY_CAIDEN_VALE_PATH) return 'caiden-vale';
  if (pathname === STORY_CHARACTERS_INTRO_PATH) return 'characters';
  if (pathname === STORY_BOOKS_INTRO_PATH) return 'books';
  return null;
}
