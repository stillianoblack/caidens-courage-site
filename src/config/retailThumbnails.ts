/**
 * Powder blue retail thumbnails shown at rest on the homepage collection,
 * The Courage Shop and More from the Collection. Hover states keep the
 * existing cinematic heritage photography.
 *
 * Display derivatives sit beside the original 2400px masters. Components
 * request the derivative that matches the card size; masters stay available
 * for large displays.
 */
const THUMBNAILS = '/images/caidenscourage/store%20thumbnails';

export const RETAIL_CARD_SIZES = '(max-width: 1023px) 50vw, 20vw';
export const RETAIL_THUMBNAIL_WIDTH = 2400;
export const RETAIL_THUMBNAIL_HEIGHT = 3000;

function retailStem(file: string): string {
  return file.replace(/\.webp$/i, '');
}

export function retailThumbnailSrc(file: string): string {
  return `${THUMBNAILS}/${retailStem(file)}_800.webp`;
}

export function retailThumbnailSrcSet(file: string): string {
  const stem = retailStem(file);
  return [
    `${THUMBNAILS}/${stem}_480.webp 480w`,
    `${THUMBNAILS}/${stem}_800.webp 800w`,
    `${THUMBNAILS}/${stem}_1200.webp 1200w`,
    `${THUMBNAILS}/${file} 2400w`,
  ].join(', ');
}

export function retailThumbnailMedia(file: string) {
  return {
    src: retailThumbnailSrc(file),
    srcSet: retailThumbnailSrcSet(file),
    sizes: RETAIL_CARD_SIZES,
    width: RETAIL_THUMBNAIL_WIDTH,
    height: RETAIL_THUMBNAIL_HEIGHT,
  };
}

export const RETAIL_THUMBNAIL_MEDIA = {
  hardcover: retailThumbnailMedia('hardbackbook_store_thumbnail.webp'),
  hardcoverBundle: retailThumbnailMedia('hardbackbook_bundle_store_thumbnail.webp'),
  paperback: retailThumbnailMedia('papernackbook_store_thumbnail.webp'),
  paperbackBundle: retailThumbnailMedia('papernackbook_bundle_store_thumbnail.webp'),
  academy: retailThumbnailMedia('focusflameacademy_store_thumbnail.webp'),
  coloring: retailThumbnailMedia('coloringpage_complimentary.webp'),
  coloringHover: retailThumbnailMedia('coloringpage_complimentary_hover.webp'),
  worksheets: retailThumbnailMedia('selworksheet_complimentary.webp'),
  wallpapers: retailThumbnailMedia('wallpaper_complimentary.webp'),
  b4Tools: retailThumbnailMedia('b_4_complimentary.webp'),
  worksheetsHover: retailThumbnailMedia('selworksheet_complimentary_hover.webp'),
  wallpapersHover: retailThumbnailMedia('wallpaper_complimentary_hover.webp'),
  b4ToolsHover: retailThumbnailMedia('b_4_complimentary_hover.webp'),
} as const;

export const RETAIL_THUMBNAILS = {
  hardcover: RETAIL_THUMBNAIL_MEDIA.hardcover.src,
  hardcoverBundle: RETAIL_THUMBNAIL_MEDIA.hardcoverBundle.src,
  paperback: RETAIL_THUMBNAIL_MEDIA.paperback.src,
  paperbackBundle: RETAIL_THUMBNAIL_MEDIA.paperbackBundle.src,
  academy: RETAIL_THUMBNAIL_MEDIA.academy.src,
  coloring: RETAIL_THUMBNAIL_MEDIA.coloring.src,
  coloringHover: RETAIL_THUMBNAIL_MEDIA.coloringHover.src,
  worksheets: RETAIL_THUMBNAIL_MEDIA.worksheets.src,
  wallpapers: RETAIL_THUMBNAIL_MEDIA.wallpapers.src,
  b4Tools: RETAIL_THUMBNAIL_MEDIA.b4Tools.src,
  worksheetsHover: RETAIL_THUMBNAIL_MEDIA.worksheetsHover.src,
  wallpapersHover: RETAIL_THUMBNAIL_MEDIA.wallpapersHover.src,
  b4ToolsHover: RETAIL_THUMBNAIL_MEDIA.b4ToolsHover.src,
} as const;
