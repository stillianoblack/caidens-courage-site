import {
  BMC_RESET_TOOLS_PATH,
  COURAGE_CLUB_COLORING_PATH,
  COURAGE_CLUB_PATH,
} from './courageRoutes';
import { RETAIL_THUMBNAILS } from './retailThumbnails';

export type ComplimentaryCollectionCard = {
  id: string;
  title: string;
  href: string;
  imageSrc: string;
  imageAlt: string;
  hoverSrc?: string;
};

export const COMPLIMENTARY_COLLECTION_CARDS: ComplimentaryCollectionCard[] = [
  {
    id: 'coloring',
    title: 'Coloring Pages',
    href: COURAGE_CLUB_COLORING_PATH,
    imageSrc: RETAIL_THUMBNAILS.coloring,
    imageAlt: 'Complimentary coloring pages',
    hoverSrc: RETAIL_THUMBNAILS.coloringHover,
  },
  {
    id: 'worksheets',
    title: 'SEL Worksheets',
    href: `${COURAGE_CLUB_PATH}?type=worksheet`,
    imageSrc: RETAIL_THUMBNAILS.worksheets,
    imageAlt: 'Complimentary SEL worksheets',
    hoverSrc: RETAIL_THUMBNAILS.worksheetsHover,
  },
  {
    id: 'wallpapers',
    title: 'Digital Wallpapers',
    href: `${COURAGE_CLUB_PATH}?type=wallpaper`,
    imageSrc: RETAIL_THUMBNAILS.wallpapers,
    imageAlt: 'Complimentary digital wallpapers',
    hoverSrc: RETAIL_THUMBNAILS.wallpapersHover,
  },
  {
    id: 'b4-tools',
    title: 'B-4 Focus Tools',
    href: BMC_RESET_TOOLS_PATH,
    imageSrc: RETAIL_THUMBNAILS.b4Tools,
    imageAlt: 'Complimentary B-4 Focus Tools',
    hoverSrc: RETAIL_THUMBNAILS.b4ToolsHover,
  },
];
