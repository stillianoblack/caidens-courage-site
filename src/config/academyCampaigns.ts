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
