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

export const STORE_BANNER_IMAGE = campaignImage(
  'caiden-me-pose_stool',
  [960, 1440, 1920],
  { width: 2800, height: 1600 },
  'The creator seated beside illustrated Caiden',
  '20261230',
);

/** Temporarily the library artwork; swap when dedicated store photography is supplied. */
export const STORE_ACADEMY_IMAGE = campaignImage(
  'caiden_hertiage_livingroom',
  [960, 1440, 1920],
  { width: 2800, height: 1600 },
  'Illustrated Caiden reading in a leather armchair in a heritage library',
  '20261230',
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
