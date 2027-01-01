/** Temporary Story campaign artwork. Swap these entries when dedicated Story photography is supplied. */

export type StoryCampaignImage = {
  src: string;
  srcSet?: string;
  width: number;
  height: number;
  alt: string;
};

const HEROES = '/images/caidenscourage/Heros';

/** Temporary cinematic story-world hero until dedicated Discover artwork is supplied. */
export const STORY_DISCOVER_HERO_IMAGE: StoryCampaignImage = {
  src: '/images/backgrounds/background_caidensworld_img.jpg',
  width: 4195,
  height: 1754,
  alt: 'Caiden, B-4, and companions gathered in the Caiden Vale story world',
};

export const STORY_CAIDEN_VALE_IMAGE: StoryCampaignImage = {
  src: '/images/caidenscourage/Choose_your_path/caidenvale_card_1.webp',
  width: 2304,
  height: 1296,
  alt: 'Caiden falling through a swirling portal with B-4 in the Caiden Vale story world',
};

export const STORY_CHARACTERS_IMAGE: StoryCampaignImage = {
  src: `${HEROES}/different_minds_extraordinary_1920.webp`,
  srcSet: [
    `${HEROES}/different_minds_extraordinary_960.webp 960w`,
    `${HEROES}/different_minds_extraordinary_1440.webp 1440w`,
    `${HEROES}/different_minds_extraordinary_1920.webp 1920w`,
  ].join(', '),
  width: 1920,
  height: 1097,
  alt: 'Caiden and friends standing together in a snowy story-world forest',
};

export const STORY_BOOKS_IMAGE: StoryCampaignImage = {
  src: '/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_1.webp',
  width: 1167,
  height: 1366,
  alt: 'A boy in a cream cable knit holding Caiden Vale and the Focus Flame',
};
