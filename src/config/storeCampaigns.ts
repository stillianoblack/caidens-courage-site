/** Editorial campaign artwork for the /store landing page. */

const HEROES = '/images/caidenscourage/Heros';

export type StoreCampaignImage = {
  src: string;
  srcSet: string;
  width: number;
  height: number;
  alt: string;
};

function campaignImage(
  name: string,
  widths: number[],
  size: { width: number; height: number },
  alt: string,
  version = '',
): StoreCampaignImage {
  const query = version ? `?v=${version}` : '';
  const src = `${HEROES}/${name}.webp${query}`;
  return {
    src,
    srcSet: [...widths.map((w) => `${HEROES}/${name}_${w}.webp${query} ${w}w`), `${src} ${size.width}w`].join(', '),
    ...size,
    alt,
  };
}

/** Panoramic store banner: the two heritage holding photographs on navy bookcloth. */
export const STORE_BANNER_IMAGE: StoreCampaignImage = {
  src: `${HEROES}/courage_heritage_banner.webp`,
  srcSet: [
    `${HEROES}/courage_heritage_banner_960.webp 960w`,
    `${HEROES}/courage_heritage_banner_1920.webp 1920w`,
    `${HEROES}/courage_heritage_banner.webp 3840w`,
  ].join(', '),
  width: 3840,
  height: 960,
  alt: 'A boy and a girl in heritage knitwear, each holding Caiden Vale and the Focus Flame',
};

/** Temporary heritage lifestyle photograph for the store membership feature. */
export const STORE_MEMBERSHIP_IMAGE: StoreCampaignImage = {
  src: '/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_1.webp',
  srcSet: '/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_1.webp 1167w',
  width: 1167,
  height: 1366,
  alt: 'A boy in a cream cable knit holding Caiden Vale and the Focus Flame',
};

/**
 * Proposed store quote. Shown on isolated previews until the wording is approved.
 */
export function showStorePurposeQuote(previewHost: boolean) {
  return previewHost;
}

/** Temporarily the library artwork; swap when dedicated store photography is supplied. */
export const STORE_ACADEMY_IMAGE = campaignImage(
  'caiden_hertiage_livingroom',
  [960, 1440, 1920],
  { width: 2800, height: 1600 },
  'Illustrated Caiden reading in a leather armchair in a heritage library',
  '20270101',
);

export const STORE_APPAREL_IMAGE = campaignImage(
  'caiden_brand_sweater_3',
  [960, 1440],
  { width: 1920, height: 1080 },
  'Heritage navy knitwear with gold Courage embroidery and original Caiden artwork',
);

/**
 * Product detail campaign. Temporarily shares the library artwork; swap this entry
 * when dedicated book craftsmanship and reading photography is supplied.
 */
export const PDP_ACADEMY_IMAGE = STORE_ACADEMY_IMAGE;

/** Creative review only: /store?apparel=preview on development and preview hosts. */
export function showStoreApparelPreview(search: string, previewHost: boolean) {
  return previewHost && new URLSearchParams(search).get('apparel') === 'preview';
}
