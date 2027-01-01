import { ENABLE_PUBLIC_ARCHITECTURE_PREVIEW } from './publicArchitecturePreview';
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
  { id: 'classroom-creations', label: 'Classroom Creations' },
  { id: 'creative-courage', label: 'Creative Courage' },
  { id: 'seasonal-adventures', label: 'Seasonal Adventures' },
];

const GALLERY_ASSET_VERSION = '20261231';
const GALLERY_IMAGE_SIZE = { width: 2400, height: 3000 };

function galleryAsset(filename: string): string {
  return `/images/courage-gallery/${filename}?v=${GALLERY_ASSET_VERSION}`;
}

/**
 * Public editorial gallery catalog.
 * Existing Academy student-gallery records are intentionally excluded.
 * These Season of Courage entries use the supplied heritage-framed artwork.
 */
export const COURAGE_GALLERY_ARTWORK: CourageGalleryArtwork[] = [
  {
    id: 'season-courage-coloring-1',
    title: 'Season of Courage coloring 01',
    collection: 'season-of-courage',
    defaultImage: {
      src: galleryAsset('caiden_seasoncourage_coloring_1.webp'),
      alt: 'Completed Season of Courage coloring page with B-4, a Christmas tree, and Caiden',
      ...GALLERY_IMAGE_SIZE,
    },
    processImage: {
      src: galleryAsset('caiden_seasoncourage_coloring_1_hover.webp'),
      alt: 'A child coloring a Season of Courage page at a classroom desk',
      ...GALLERY_IMAGE_SIZE,
    },
    displayOrder: 1,
    publicationStatus: 'approved',
    published: true,
    featured: true,
  },
  {
    id: 'season-courage-coloring-2',
    title: 'Season of Courage coloring 02',
    collection: 'season-of-courage',
    defaultImage: {
      src: galleryAsset('caiden_seasoncourage_coloring_2.webp'),
      alt: 'Completed Season of Courage coloring page with B-4, a Christmas tree, and Caiden holding an ornament',
      ...GALLERY_IMAGE_SIZE,
    },
    processImage: {
      src: galleryAsset('caiden_seasoncourage_coloring_2_hover.webp'),
      alt: 'A child coloring a Season of Courage page at a classroom desk',
      ...GALLERY_IMAGE_SIZE,
    },
    displayOrder: 2,
    publicationStatus: 'approved',
    published: true,
    featured: true,
  },
];

export function isCourageGalleryArtworkDisplayable(artwork: CourageGalleryArtwork): boolean {
  if (artwork.publicationStatus === 'approved' && artwork.published) return true;
  return artwork.publicationStatus === 'development-placeholder' && ENABLE_PUBLIC_ARCHITECTURE_PREVIEW;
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
