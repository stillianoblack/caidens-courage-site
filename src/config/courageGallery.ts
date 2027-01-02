import { ENABLE_DEVELOPMENT_PREVIEWS } from './developmentPreview';
import { COURAGE_CLUB_GALLERY_PATH } from './courageRoutes';

export type CourageGalleryPublicationStatus =
  | 'approved'
  | 'pending'
  | 'rejected'
  | 'development-placeholder';

export type CourageGalleryCollectionId =
  | 'season-of-courage'
  | 'classroom-creations'
  | 'creative-courage'
  | 'seasonal-adventures';

export type CourageGalleryImage = {
  src: string;
  srcSet?: string;
  sizes?: string;
  alt: string;
  width: number;
  height: number;
};

export type CourageGalleryArtwork = {
  id: string;
  title: string;
  collection: CourageGalleryCollectionId;
  defaultImage: CourageGalleryImage;
  processImage?: CourageGalleryImage;
  attribution?: string;
  caption?: string;
  displayOrder: number;
  publicationStatus: CourageGalleryPublicationStatus;
  published: boolean;
  featured?: boolean;
};

export type CourageGalleryCollection = {
  id: CourageGalleryCollectionId;
  label: string;
};

export const COURAGE_GALLERY_COLLECTIONS: CourageGalleryCollection[] = [
  { id: 'season-of-courage', label: 'Season of Courage' },
  { id: 'classroom-creations', label: 'Classroom Collection' },
  { id: 'creative-courage', label: 'Creative Courage' },
  { id: 'seasonal-adventures', label: 'Seasonal Adventures' },
];

const GALLERY_ASSET_VERSION = '20261231';
const GALLERY_IMAGE_SIZE = { width: 2400, height: 3000 };

function galleryAsset(filename: string): string {
  return `/images/courage-gallery/${filename}?v=${GALLERY_ASSET_VERSION}`;
}

const GALLERY_DISPLAY_WIDTHS = [480, 800, 1200] as const;
const GALLERY_CARD_SIZES = '(max-width: 767px) 88vw, 320px';

function galleryDisplayAsset(filename: string): string {
  const stem = filename.replace(/\.webp$/i, '');
  return galleryAsset(`${stem}_800.webp`);
}

function gallerySrcSet(filename: string): string {
  const stem = filename.replace(/\.webp$/i, '');
  return [
    ...GALLERY_DISPLAY_WIDTHS.map((width) => `${galleryAsset(`${stem}_${width}.webp`)} ${width}w`),
    `${galleryAsset(filename)} 2400w`,
  ].join(', ');
}

function galleryImage(filename: string, alt: string): CourageGalleryImage {
  return {
    src: galleryDisplayAsset(filename),
    srcSet: gallerySrcSet(filename),
    sizes: GALLERY_CARD_SIZES,
    alt,
    ...GALLERY_IMAGE_SIZE,
  };
}

const CLASSROOM_WIDTHS = [480, 960, 1600] as const;

function classroomStem(filename: string): string {
  return filename.replace(/\.webp$/i, '');
}

function classroomAsset(filename: string): string {
  return `/images/courage-gallery/classroom-preview/${classroomStem(filename)}_960.webp?v=${GALLERY_ASSET_VERSION}`;
}

function classroomSrcSet(filename: string): string {
  const stem = classroomStem(filename);
  return CLASSROOM_WIDTHS
    .map((width) => `/images/courage-gallery/classroom-preview/${stem}_${width}.webp?v=${GALLERY_ASSET_VERSION} ${width}w`)
    .join(', ');
}

/** Classroom artwork stays unpublished until written publication permission is confirmed. */
export function classroomGalleryPublicationOpen(): boolean {
  return false;
}

function classroomArtwork(
  id: string,
  title: string,
  filename: string,
  displayOrder: number,
): CourageGalleryArtwork {
  return {
    id,
    title,
    collection: 'classroom-creations',
    caption: 'Classroom Collection',
    defaultImage: {
      src: classroomAsset(filename),
      srcSet: classroomSrcSet(filename),
      sizes: '(max-width: 700px) 92vw, (max-width: 1100px) 45vw, 280px',
      alt: `${title} character coloring page with a heritage navy frame`,
      ...GALLERY_IMAGE_SIZE,
    },
    displayOrder,
    publicationStatus: 'pending',
    published: false,
  };
}

/**
 * Public editorial gallery catalog.
 * Existing Academy student-gallery records are intentionally excluded.
 * Season of Courage entries use the supplied heritage-framed artwork.
 * Classroom Collection entries use character names only. No student names,
 * ages, or locations are recorded. Written publication permission for these
 * classroom images has not been confirmed in the repository.
 */
export const COURAGE_GALLERY_ARTWORK: CourageGalleryArtwork[] = [
  {
    id: 'season-courage-coloring-1',
    title: 'Season of Courage coloring 01',
    collection: 'season-of-courage',
    defaultImage: galleryImage(
      'caiden_seasoncourage_coloring_1.webp',
      'Completed Season of Courage coloring page with B-4, a Christmas tree, and Caiden',
    ),
    processImage: galleryImage(
      'caiden_seasoncourage_coloring_1_hover.webp',
      'A child coloring a Season of Courage page at a classroom desk',
    ),
    displayOrder: 1,
    publicationStatus: 'approved',
    published: true,
    featured: true,
  },
  {
    id: 'season-courage-coloring-2',
    title: 'Season of Courage coloring 02',
    collection: 'season-of-courage',
    defaultImage: galleryImage(
      'caiden_seasoncourage_coloring_2.webp',
      'Completed Season of Courage coloring page with B-4, a Christmas tree, and Caiden holding an ornament',
    ),
    processImage: galleryImage(
      'caiden_seasoncourage_coloring_2_hover.webp',
      'A child coloring a Season of Courage page at a classroom desk',
    ),
    displayOrder: 2,
    publicationStatus: 'approved',
    published: true,
    featured: true,
  },
  classroomArtwork('classroom-miranda-coloring-1', 'Miranda', 'miranda_coloring_1_3x.webp', 3),
  classroomArtwork('classroom-caiden-coloring-1', 'Caiden', 'caiden_coloring_1_3x.webp', 4),
  classroomArtwork('classroom-ollie-buck-coloring-1', 'Ollie Buck', 'ollie_buck_coloring_1_3x.webp', 5),
  classroomArtwork('classroom-b4-coloring-1', 'B-4', 'b_4_coloring_1_3x.webp', 6),
  classroomArtwork('classroom-miranda-coloring-2', 'Miranda', 'miranda_coloring_2_3x.webp', 7),
  classroomArtwork('classroom-caiden-coloring-2', 'Caiden', 'caiden_coloring_2_3x.webp', 8),
  classroomArtwork('classroom-ollie-buck-coloring-2', 'Ollie Buck', 'ollie_buck_coloring_2_3x.webp', 9),
  classroomArtwork('classroom-b4-coloring-2', 'B-4', 'b_4_coloring_2_3x.webp', 10),
];

export function isCourageGalleryArtworkDisplayable(artwork: CourageGalleryArtwork): boolean {
  if (artwork.collection === 'classroom-creations') return classroomGalleryPublicationOpen();
  if (artwork.publicationStatus === 'approved' && artwork.published) return true;
  return artwork.publicationStatus === 'development-placeholder' && ENABLE_DEVELOPMENT_PREVIEWS;
}

export function listDisplayableCourageGalleryArtwork(
  collection?: CourageGalleryCollectionId | 'all',
): CourageGalleryArtwork[] {
  return COURAGE_GALLERY_ARTWORK
    .filter(isCourageGalleryArtworkDisplayable)
    .filter((artwork) => !collection || collection === 'all' || artwork.collection === collection)
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

export function listPublishedCourageGalleryCollections(): CourageGalleryCollection[] {
  const displayable = listDisplayableCourageGalleryArtwork();
  return COURAGE_GALLERY_COLLECTIONS.filter((collection) =>
    displayable.some((artwork) => artwork.collection === collection.id),
  );
}

export function listFeaturedCourageGalleryArtwork(limit = 2): CourageGalleryArtwork[] {
  const displayable = listDisplayableCourageGalleryArtwork();
  const featured = displayable.filter((artwork) => artwork.featured);
  return (featured.length ? featured : displayable).slice(0, limit);
}

export function getDisplayableCourageGalleryArtwork(id: string): CourageGalleryArtwork | undefined {
  return listDisplayableCourageGalleryArtwork().find((artwork) => artwork.id === id);
}

export function courageGalleryArtworkPath(id: string): string {
  return `${COURAGE_CLUB_GALLERY_PATH}/${id}`;
}

export function courageGalleryCollectionPath(collection?: CourageGalleryCollectionId | 'all'): string {
  if (!collection || collection === 'all') return COURAGE_CLUB_GALLERY_PATH;
  return `${COURAGE_CLUB_GALLERY_PATH}?collection=${collection}`;
}

export function courageGalleryCollectionFromSearch(search: string): CourageGalleryCollectionId | 'all' {
  const value = new URLSearchParams(search).get('collection');
  const published = listPublishedCourageGalleryCollections();
  if (value && published.some((collection) => collection.id === value)) {
    return value as CourageGalleryCollectionId;
  }
  return 'all';
}
