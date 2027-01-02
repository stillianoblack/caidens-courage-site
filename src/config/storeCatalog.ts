import { BOOKSTORE_KEYS } from './bookstoreCatalog';
import { PARENTS_PATH, STORE_CAIDEN_VALE_PATH } from './courageRoutes';
import { RETAIL_THUMBNAIL_MEDIA, RETAIL_THUMBNAILS } from './retailThumbnails';

export type StoreCategoryId = 'publishing' | 'academy' | 'apparel' | 'collectibles';

export type StoreCatalogItem = {
  id: string;
  category: StoreCategoryId;
  kind: 'edition' | 'academy';
  productKey?: string;
  title: string;
  href: string;
  imageSrc: string;
  imageSrcSet?: string;
  imageSizes?: string;
  imageWidth?: number;
  imageHeight?: number;
  imageAlt: string;
  hoverSrc?: string;
};


export const STORE_CATEGORIES: { id: StoreCategoryId; label: string }[] = [
  { id: 'publishing', label: 'Publishing' },
  { id: 'academy', label: 'Focus Flame Academy' },
  { id: 'apparel', label: 'Apparel' },
  { id: 'collectibles', label: 'Collectibles' },
];

/** Live Courage storefront items. Empty categories stay unpublished. */
export const STORE_CATALOG_ITEMS: StoreCatalogItem[] = [
  {
    id: 'hardcover',
    category: 'publishing',
    kind: 'edition',
    productKey: BOOKSTORE_KEYS.hardcover,
    title: 'Hardcover',
    href: `${STORE_CAIDEN_VALE_PATH}?edition=${BOOKSTORE_KEYS.hardcover}`,
    imageSrc: RETAIL_THUMBNAILS.hardcover,
    imageSrcSet: RETAIL_THUMBNAIL_MEDIA.hardcover.srcSet,
    imageSizes: RETAIL_THUMBNAIL_MEDIA.hardcover.sizes,
    imageWidth: RETAIL_THUMBNAIL_MEDIA.hardcover.width,
    imageHeight: RETAIL_THUMBNAIL_MEDIA.hardcover.height,
    imageAlt: 'Hardcover Caiden Vale and the Focus Flame resting on a leather chair',
    hoverSrc: '/images/Caiden-vale-book/BookPreview_CaidenVale/1_bookslide_video_1.webp',
  },
  {
    id: 'hardcover-bundle',
    category: 'publishing',
    kind: 'edition',
    productKey: BOOKSTORE_KEYS.adventureBundle,
    title: 'Hardcover Bundle',
    href: `${STORE_CAIDEN_VALE_PATH}?edition=${BOOKSTORE_KEYS.adventureBundle}`,
    imageSrc: RETAIL_THUMBNAILS.hardcoverBundle,
    imageSrcSet: RETAIL_THUMBNAIL_MEDIA.hardcoverBundle.srcSet,
    imageSizes: RETAIL_THUMBNAIL_MEDIA.hardcoverBundle.sizes,
    imageWidth: RETAIL_THUMBNAIL_MEDIA.hardcoverBundle.width,
    imageHeight: RETAIL_THUMBNAIL_MEDIA.hardcoverBundle.height,
    imageAlt: 'Hardcover Courage bundle with the graphic novel, workbook, and character pieces',
    hoverSrc: '/images/Caiden-vale-book/BookPreview_CaidenVale/hardbackbundle.webp',
  },
  {
    id: 'paperback',
    category: 'publishing',
    kind: 'edition',
    productKey: BOOKSTORE_KEYS.paperback,
    title: 'Paperback',
    href: `${STORE_CAIDEN_VALE_PATH}?edition=${BOOKSTORE_KEYS.paperback}`,
    imageSrc: RETAIL_THUMBNAILS.paperback,
    imageSrcSet: RETAIL_THUMBNAIL_MEDIA.paperback.srcSet,
    imageSizes: RETAIL_THUMBNAIL_MEDIA.paperback.sizes,
    imageWidth: RETAIL_THUMBNAIL_MEDIA.paperback.width,
    imageHeight: RETAIL_THUMBNAIL_MEDIA.paperback.height,
    imageAlt: 'Opened paperback graphic novel on a leather ottoman',
    hoverSrc: '/images/Caiden-vale-book/BookPreview_CaidenVale/2_bookslide_opened_2.webp',
  },
  {
    id: 'paperback-bundle',
    category: 'publishing',
    kind: 'edition',
    productKey: BOOKSTORE_KEYS.paperbackBundle,
    title: 'Paperback Bundle',
    href: `${STORE_CAIDEN_VALE_PATH}?edition=${BOOKSTORE_KEYS.paperbackBundle}`,
    imageSrc: RETAIL_THUMBNAILS.paperbackBundle,
    imageSrcSet: RETAIL_THUMBNAIL_MEDIA.paperbackBundle.srcSet,
    imageSizes: RETAIL_THUMBNAIL_MEDIA.paperbackBundle.sizes,
    imageWidth: RETAIL_THUMBNAIL_MEDIA.paperbackBundle.width,
    imageHeight: RETAIL_THUMBNAIL_MEDIA.paperbackBundle.height,
    imageAlt: 'Courage Companion Activity Workbook included with the paperback bundle',
    hoverSrc: '/images/Caiden-vale-book/BookPreview_CaidenVale/5_workbook_opened.webp',
  },
  {
    id: 'academy',
    category: 'academy',
    kind: 'academy',
    title: 'Focus Flame Academy',
    href: PARENTS_PATH,
    imageSrc: RETAIL_THUMBNAILS.academy,
    imageSrcSet: RETAIL_THUMBNAIL_MEDIA.academy.srcSet,
    imageSizes: RETAIL_THUMBNAIL_MEDIA.academy.sizes,
    imageWidth: RETAIL_THUMBNAIL_MEDIA.academy.width,
    imageHeight: RETAIL_THUMBNAIL_MEDIA.academy.height,
    imageAlt: 'Focus Flame Academy open on a laptop in a quiet study',
    hoverSrc: '/images/Caiden-vale-book/BookPreview_CaidenVale/focus_flame_academy.webp',
  },
];

export const STORE_EDITION_KEYS = [
  BOOKSTORE_KEYS.hardcover,
  BOOKSTORE_KEYS.adventureBundle,
  BOOKSTORE_KEYS.paperback,
  BOOKSTORE_KEYS.paperbackBundle,
] as const;

export const STORE_EDITION_LABELS: Record<string, string> = {
  [BOOKSTORE_KEYS.hardcover]: 'Hardcover',
  [BOOKSTORE_KEYS.adventureBundle]: 'Hardcover Bundle',
  [BOOKSTORE_KEYS.paperback]: 'Paperback',
  [BOOKSTORE_KEYS.paperbackBundle]: 'Paperback Bundle',
};

export const STORE_EDITION_IMAGES: Record<string, { src: string; alt: string }> = {
  [BOOKSTORE_KEYS.hardcover]: {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/1_bookslide_video_1.webp',
    alt: 'Hardcover Caiden Vale and the Focus Flame resting on a leather chair',
  },
  [BOOKSTORE_KEYS.adventureBundle]: {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/hardbackbundle.webp',
    alt: 'Hardcover Courage bundle with the graphic novel, workbook, and character pieces',
  },
  [BOOKSTORE_KEYS.paperback]: {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/2_bookslide_opened_2.webp',
    alt: 'Opened paperback graphic novel on a leather ottoman',
  },
  [BOOKSTORE_KEYS.paperbackBundle]: {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/5_workbook_opened.webp',
    alt: 'Courage Companion Activity Workbook included with the paperback bundle',
  },
};

export const STORE_GALLERY_IMAGES = [
  {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/1_bookslide_video_1.webp',
    alt: 'Caiden Vale and the Focus Flame: hardcover graphic novel cover',
  },
  {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/2_bookslide_opened_2.webp',
    alt: 'Caiden Vale and the Focus Flame: interior spread',
  },
  {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/3_workbook_video.webp',
    alt: 'Courage Companion Activity Workbook cover',
  },
  {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/4_coloring_pages_mobile.webp',
    alt: 'Caiden Vale coloring pages and maze activity',
  },
  {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/5_workbook_opened.webp',
    alt: 'Courage Companion Activity Workbook opened pages',
  },
  {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/6_slide_mobile.webp',
    alt: 'Focus Flight Simulator Online on a phone',
  },
] as const;

export const STORE_REVIEWS = [
  {
    quote: 'My child finally saw themselves in a character. That alone made this worth it.',
    attribution: 'Parent of a 9-year-old',
  },
  {
    quote: "This opened up conversations about focus and feelings we couldn't have before.",
    attribution: '3rd Grade Teacher',
  },
  {
    quote:
      "I met a kid at Barnes & Noble who couldn't wait to read this. He picked it up on his own and asked if he could start right there.",
    attribution: 'From a Barnes & Noble moment',
  },
  {
    quote:
      "My son is self-taught and loves to draw, and seeing your work made him light up. He immediately wanted to know how it was made and couldn't stop asking questions. It's rare to find something that sparks both creativity and confidence like this.",
    attribution: 'Parent of a 10-year-old',
  },
] as const;

export const STORE_LIFESTYLE_IMAGE = {
  src: '/images/caidenscourage/Heros/caiden_hertiage_livingroom.webp?v=20270101',
  srcSet: [
    '/images/caidenscourage/Heros/caiden_hertiage_livingroom_960.webp?v=20270101 960w',
    '/images/caidenscourage/Heros/caiden_hertiage_livingroom_1440.webp?v=20270101 1440w',
    '/images/caidenscourage/Heros/caiden_hertiage_livingroom_1920.webp?v=20270101 1920w',
    '/images/caidenscourage/Heros/caiden_hertiage_livingroom.webp?v=20270101 2800w',
  ].join(', '),
  sizes: '100vw',
  alt: 'Illustrated Caiden reading in a leather armchair in a heritage library',
};

export function publishedStoreCategories() {
  return STORE_CATEGORIES.filter((category) =>
    STORE_CATALOG_ITEMS.some((item) => item.category === category.id),
  );
}
