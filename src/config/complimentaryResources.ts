import {
  BMC_RESET_TOOLS_PATH,
  COURAGE_CLUB_COLORING_PATH,
  COURAGE_CLUB_PATH,
} from './courageRoutes';
import { RETAIL_THUMBNAIL_MEDIA, RETAIL_THUMBNAILS } from './retailThumbnails';

export type ComplimentaryCollectionCard = {
  id: string;
  title: string;
  href: string;
  imageSrc: string;
  imageSrcSet: string;
  imageSizes: string;
  imageWidth: number;
  imageHeight: number;
  imageAlt: string;
  hoverSrc?: string;
  hoverSrcSet?: string;
};

export const COMPLIMENTARY_COLLECTION_CARDS: ComplimentaryCollectionCard[] = [
  {
    id: 'coloring',
    title: 'Coloring Pages',
    href: COURAGE_CLUB_COLORING_PATH,
    imageSrc: RETAIL_THUMBNAILS.coloring,
    imageSrcSet: RETAIL_THUMBNAIL_MEDIA.coloring.srcSet,
    imageSizes: RETAIL_THUMBNAIL_MEDIA.coloring.sizes,
    imageWidth: RETAIL_THUMBNAIL_MEDIA.coloring.width,
    imageHeight: RETAIL_THUMBNAIL_MEDIA.coloring.height,
    imageAlt: 'Complimentary coloring pages',
    hoverSrc: RETAIL_THUMBNAILS.coloringHover,
    hoverSrcSet: RETAIL_THUMBNAIL_MEDIA.coloringHover.srcSet,
  },
  {
    id: 'worksheets',
    title: 'SEL Worksheets',
    href: `${COURAGE_CLUB_PATH}?type=worksheet`,
    imageSrc: RETAIL_THUMBNAILS.worksheets,
    imageSrcSet: RETAIL_THUMBNAIL_MEDIA.worksheets.srcSet,
    imageSizes: RETAIL_THUMBNAIL_MEDIA.worksheets.sizes,
    imageWidth: RETAIL_THUMBNAIL_MEDIA.worksheets.width,
    imageHeight: RETAIL_THUMBNAIL_MEDIA.worksheets.height,
    imageAlt: 'Complimentary SEL worksheets',
    hoverSrc: RETAIL_THUMBNAILS.worksheetsHover,
    hoverSrcSet: RETAIL_THUMBNAIL_MEDIA.worksheetsHover.srcSet,
  },
  {
    id: 'wallpapers',
    title: 'Digital Wallpapers',
    href: `${COURAGE_CLUB_PATH}?type=wallpaper`,
    imageSrc: RETAIL_THUMBNAILS.wallpapers,
    imageSrcSet: RETAIL_THUMBNAIL_MEDIA.wallpapers.srcSet,
    imageSizes: RETAIL_THUMBNAIL_MEDIA.wallpapers.sizes,
    imageWidth: RETAIL_THUMBNAIL_MEDIA.wallpapers.width,
    imageHeight: RETAIL_THUMBNAIL_MEDIA.wallpapers.height,
    imageAlt: 'Complimentary digital wallpapers',
    hoverSrc: RETAIL_THUMBNAILS.wallpapersHover,
    hoverSrcSet: RETAIL_THUMBNAIL_MEDIA.wallpapersHover.srcSet,
  },
  {
    id: 'b4-tools',
    title: 'B-4 Focus Tools',
    href: BMC_RESET_TOOLS_PATH,
    imageSrc: RETAIL_THUMBNAILS.b4Tools,
    imageSrcSet: RETAIL_THUMBNAIL_MEDIA.b4Tools.srcSet,
    imageSizes: RETAIL_THUMBNAIL_MEDIA.b4Tools.sizes,
    imageWidth: RETAIL_THUMBNAIL_MEDIA.b4Tools.width,
    imageHeight: RETAIL_THUMBNAIL_MEDIA.b4Tools.height,
    imageAlt: 'Complimentary B-4 Focus Tools',
    hoverSrc: RETAIL_THUMBNAILS.b4ToolsHover,
    hoverSrcSet: RETAIL_THUMBNAIL_MEDIA.b4ToolsHover.srcSet,
  },
];
