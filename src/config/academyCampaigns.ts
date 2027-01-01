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

const LIBRARY_VERSION = '20270101';

/** Temporary Academy Discover campaign until dedicated ensemble photography is supplied. */
export const ACADEMY_DISCOVER_HERO_IMAGE: AcademyCampaignImage = {
  src: `${HEROES}/caiden_hertiage_livingroom.webp?v=${LIBRARY_VERSION}`,
  srcSet: [
    `${HEROES}/caiden_hertiage_livingroom_960.webp?v=${LIBRARY_VERSION} 960w`,
    `${HEROES}/caiden_hertiage_livingroom_1440.webp?v=${LIBRARY_VERSION} 1440w`,
    `${HEROES}/caiden_hertiage_livingroom_1920.webp?v=${LIBRARY_VERSION} 1920w`,
    `${HEROES}/caiden_hertiage_livingroom.webp?v=${LIBRARY_VERSION} 2800w`,
  ].join(', '),
  width: 2800,
  height: 1600,
  alt: 'Illustrated Caiden reading in a leather armchair in a heritage library',
};

/** Shared Academy FAQ photography for Discover, Families, Educators, and Programs. */
export const ACADEMY_FAQ_IMAGE: AcademyCampaignImage = {
  src: `${HEROES}/inside-ffa-caiden-miranda-half.webp?v=20270101`,
  srcSet: [
    `${HEROES}/inside-ffa-caiden-miranda-half_720.webp?v=20270101 720w`,
    `${HEROES}/inside-ffa-caiden-miranda-half_1080.webp?v=20270101 1080w`,
    `${HEROES}/inside-ffa-caiden-miranda-half.webp?v=20270101 1442w`,
  ].join(', '),
  width: 1442,
  height: 1600,
  alt: 'Illustrated Caiden and Miranda walking together in a heritage academy hallway',
};

export const ACADEMY_PHILOSOPHY_IMAGE: AcademyCampaignImage = ACADEMY_FAQ_IMAGE;

export const ACADEMY_PROGRAMS_IMAGE: AcademyCampaignImage = {
  src: '/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_2.webp',
  srcSet: '/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_2.webp 1167w',
  width: 1167,
  height: 1366,
  alt: 'A girl in a burgundy cardigan holding Caiden Vale and the Focus Flame',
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
  src: `${HEROES}/caiden-forfamilies-heritage.webp?v=20270101`,
  srcSet: [
    `${HEROES}/caiden-forfamilies-heritage_720.webp?v=20270101 720w`,
    `${HEROES}/caiden-forfamilies-heritage.webp?v=20270101 1086w`,
  ].join(', '),
  width: 1086,
  height: 1448,
  alt: 'Illustrated Caiden reading Caiden Vale and the Focus Flame with a parent',
};

export const ACADEMY_EDUCATOR_IMAGE = {
  src: `${HEROES}/UncleT-foreducator-heritage.webp?v=20270101`,
  srcSet: [
    `${HEROES}/UncleT-foreducator-heritage_720.webp?v=20270101 720w`,
    `${HEROES}/UncleT-foreducator-heritage.webp?v=20270101 1086w`,
  ].join(', '),
  width: 1086,
  height: 1448,
  alt: 'Uncle T guiding a student through a Focus Flame Academy workbook',
};
