import { BOOKSTORE_KEYS } from './bookstoreCatalog';
import { PARENTS_PATH, STORE_CAIDEN_VALE_PATH } from './courageRoutes';

export type StoreCategoryId = 'publishing' | 'academy' | 'apparel' | 'collectibles';

export type StoreCatalogItem = {
  id: string;
  category: StoreCategoryId;
  kind: 'edition' | 'academy';
  productKey?: string;
  title: string;
  href: string;
  imageSrc: string;
  imageAlt: string;
  hoverSrc?: string;
};

const HOLDING_B4_2 = '/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_2.webp';
const HOLDING_B4_1 = '/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_1.webp';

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
    imageSrc: '/images/Caiden-vale-book/BookPreview_CaidenVale/1_bookslide_video_1.webp',
    imageAlt: 'Hardcover Caiden Vale and the Focus Flame resting on a leather chair',
    hoverSrc: HOLDING_B4_2,
  },
  {
    id: 'hardcover-bundle',
    category: 'publishing',
    kind: 'edition',
    productKey: BOOKSTORE_KEYS.adventureBundle,
    title: 'Hardcover Bundle',
    href: `${STORE_CAIDEN_VALE_PATH}?edition=${BOOKSTORE_KEYS.adventureBundle}`,
    imageSrc: '/images/Caiden-vale-book/BookPreview_CaidenVale/hardbackbundle.webp',
    imageAlt: 'Hardcover Courage bundle with the graphic novel, workbook, and character pieces',
    hoverSrc: HOLDING_B4_1,
  },
  {
    id: 'paperback',
    category: 'publishing',
    kind: 'edition',
    productKey: BOOKSTORE_KEYS.paperback,
    title: 'Paperback',
    href: `${STORE_CAIDEN_VALE_PATH}?edition=${BOOKSTORE_KEYS.paperback}`,
    imageSrc: '/images/Caiden-vale-book/BookPreview_CaidenVale/2_bookslide_opened_2.webp',
    imageAlt: 'Opened paperback graphic novel on a leather ottoman',
    hoverSrc: HOLDING_B4_2,
  },
  {
    id: 'paperback-bundle',
    category: 'publishing',
    kind: 'edition',
    productKey: BOOKSTORE_KEYS.paperbackBundle,
    title: 'Paperback Bundle',
    href: `${STORE_CAIDEN_VALE_PATH}?edition=${BOOKSTORE_KEYS.paperbackBundle}`,
    imageSrc: '/images/Caiden-vale-book/BookPreview_CaidenVale/5_workbook_opened.webp',
    imageAlt: 'Courage Companion Activity Workbook included with the paperback bundle',
    hoverSrc: HOLDING_B4_1,
  },
  {
    id: 'academy',
    category: 'academy',
    kind: 'academy',
    title: 'Focus Flame Academy',
    href: PARENTS_PATH,
    imageSrc: '/images/Caiden-vale-book/BookPreview_CaidenVale/focus_flame_academy.webp',
    imageAlt: 'Focus Flame Academy open on a laptop in a quiet study',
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
  src: '/images/caidenscourage/Heros/caiden_hertiage_livingroom.webp?v=20261230',
  srcSet: [
    '/images/caidenscourage/Heros/caiden_hertiage_livingroom_960.webp?v=20261230 960w',
    '/images/caidenscourage/Heros/caiden_hertiage_livingroom_1440.webp?v=20261230 1440w',
    '/images/caidenscourage/Heros/caiden_hertiage_livingroom_1920.webp?v=20261230 1920w',
    '/images/caidenscourage/Heros/caiden_hertiage_livingroom.webp?v=20261230 2800w',
  ].join(', '),
  sizes: '100vw',
  alt: 'Illustrated Caiden reading in a leather armchair in a heritage library',
};

export function publishedStoreCategories() {
  return STORE_CATEGORIES.filter((category) =>
    STORE_CATALOG_ITEMS.some((item) => item.category === category.id),
  );
}
