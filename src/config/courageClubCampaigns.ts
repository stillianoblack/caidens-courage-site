/** Temporary Courage Club campaign artwork. Swap these entries when dedicated heritage photography is supplied. */

const HEROES = '/images/caidenscourage/Heros';

export type CourageClubCampaignImage = {
  src: string;
  srcSet: string;
  width: number;
  height: number;
  alt: string;
};

/** Panoramic heritage lifestyle banner featuring children together with the book. */
export const COURAGE_CLUB_BANNER_IMAGE: CourageClubCampaignImage = {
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

/** Temporary FAQ photograph. Replace this entry when the dedicated heritage campaign image is supplied. */
export const COURAGE_CLUB_FAQ_IMAGE: CourageClubCampaignImage = {
  src: `${HEROES}/td_caiden_bike.webp?v=20261230`,
  srcSet: [
    `${HEROES}/td_caiden_bike_960.webp?v=20261230 960w`,
    `${HEROES}/td_caiden_bike_1440.webp?v=20261230 1440w`,
    `${HEROES}/td_caiden_bike_1920.webp?v=20261230 1920w`,
    `${HEROES}/td_caiden_bike.webp?v=20261230 2800w`,
  ].join(', '),
  width: 2800,
  height: 1600,
  alt: 'The creator seated on a bicycle beside illustrated Caiden',
};
