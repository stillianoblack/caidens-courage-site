/** Public Academy campaign artwork. Swap these entries when dedicated heritage Academy photography is supplied. */

export type AcademyCampaignImage = {
  src: string;
  srcSet: string;
  width: number;
  height: number;
  alt: string;
};

const HEROES = '/images/caidenscourage/Heros';

/** Temporary cinematic heritage photograph for the schools and districts Academy hero. */
export const ACADEMY_HERO_IMAGE: AcademyCampaignImage = {
  src: `${HEROES}/td_caiden_regular.webp`,
  srcSet: [
    `${HEROES}/td_caiden_regular_960.webp 960w`,
    `${HEROES}/td_caiden_regular_1440.webp 1440w`,
    `${HEROES}/td_caiden_regular_1920.webp 1920w`,
    `${HEROES}/td_caiden_regular.webp 2800w`,
  ].join(', '),
  width: 2800,
  height: 1600,
  alt: 'The creator seated beside illustrated Caiden in a heritage studio portrait',
};

/** Temporary Academy Discover campaign until dedicated ensemble photography is supplied. */
export const ACADEMY_DISCOVER_HERO_IMAGE: AcademyCampaignImage = {
  src: `${HEROES}/caiden_hertiage_livingroom.webp`,
  srcSet: [
    `${HEROES}/caiden_hertiage_livingroom_960.webp 960w`,
    `${HEROES}/caiden_hertiage_livingroom_1440.webp 1440w`,
    `${HEROES}/caiden_hertiage_livingroom_1920.webp 1920w`,
    `${HEROES}/caiden_hertiage_livingroom.webp 2800w`,
  ].join(', '),
  width: 2800,
  height: 1600,
  alt: 'Illustrated Caiden reading in a leather armchair in a heritage library',
};

export const ACADEMY_PHILOSOPHY_IMAGE: AcademyCampaignImage = {
  src: `${HEROES}/td_caiden_regular.webp`,
  srcSet: [
    `${HEROES}/td_caiden_regular_960.webp 960w`,
    `${HEROES}/td_caiden_regular_1440.webp 1440w`,
    `${HEROES}/td_caiden_regular_1920.webp 1920w`,
    `${HEROES}/td_caiden_regular.webp 2800w`,
  ].join(', '),
  width: 2800,
  height: 1600,
  alt: 'The creator seated beside illustrated Caiden in a heritage studio portrait',
};

export const ACADEMY_PROGRAMS_IMAGE: AcademyCampaignImage = {
  src: `${HEROES}/td_caiden_bike.webp`,
  srcSet: [
    `${HEROES}/td_caiden_bike_960.webp 960w`,
    `${HEROES}/td_caiden_bike_1440.webp 1440w`,
    `${HEROES}/td_caiden_bike_1920.webp 1920w`,
    `${HEROES}/td_caiden_bike.webp 2800w`,
  ].join(', '),
  width: 2800,
  height: 1600,
  alt: 'The creator seated on a bicycle beside illustrated Caiden',
};

/** Temporary navy textile header retained for legacy Academy campaign swaps. */
export const ACADEMY_DISCOVERY_HERO_IMAGE: AcademyCampaignImage = {
  src: `${HEROES}/academy_navy_textile.webp`,
  srcSet: [
    `${HEROES}/academy_navy_textile_960.webp 960w`,
    `${HEROES}/academy_navy_textile_1440.webp 1440w`,
    `${HEROES}/academy_navy_textile.webp 2400w`,
  ].join(', '),
  width: 2400,
  height: 1200,
  alt: 'Deep navy heritage textile',
};

/**
 * Future heritage Academy common-room campaign artwork.
 * Leave unset until original photography of Caiden, Miranda, Ezekiel and B-4 is supplied.
 */
export const ACADEMY_COMMON_ROOM_IMAGE: AcademyCampaignImage | null = null;

export const ACADEMY_FAMILY_IMAGE = {
  src: '/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_1.webp',
  width: 1167,
  height: 1366,
  alt: 'A boy in a cream cable knit holding Caiden Vale and the Focus Flame',
};

export const ACADEMY_EDUCATOR_IMAGE = {
  src: '/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_2.webp',
  width: 1167,
  height: 1366,
  alt: 'A girl in a burgundy cardigan holding Caiden Vale and the Focus Flame',
};
