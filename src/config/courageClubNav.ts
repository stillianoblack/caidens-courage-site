import {
  COURAGE_CLUB_GALLERY_PATH,
  COURAGE_CLUB_PATH,
} from './courageRoutes';

export const COURAGE_CLUB_WALLPAPERS_HREF = `${COURAGE_CLUB_PATH}?type=wallpaper`;

export const COURAGE_CLUB_NAV = [
  { id: 'club', label: 'Courage Club', to: COURAGE_CLUB_PATH },
  { id: 'create', label: 'Create', to: `${COURAGE_CLUB_PATH}#create` },
  { id: 'wallpapers', label: 'Wallpapers', to: COURAGE_CLUB_WALLPAPERS_HREF },
  { id: 'practice', label: 'Practice', to: `${COURAGE_CLUB_PATH}#practice` },
  { id: 'play', label: 'Play', to: `${COURAGE_CLUB_PATH}#play` },
  { id: 'gallery', label: 'Gallery', to: COURAGE_CLUB_GALLERY_PATH },
] as const;
