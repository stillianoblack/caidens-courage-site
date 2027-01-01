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

/** Shared Academy hallway photography for the Courage Club Create FAQ. */
export const COURAGE_CLUB_FAQ_IMAGE: CourageClubCampaignImage = {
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
