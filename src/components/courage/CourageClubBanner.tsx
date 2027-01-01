import React from 'react';
import CourageCampaignCaption from './CourageCampaignCaption';
import CourageCampaignImage from './CourageCampaignImage';
import { COURAGE_CLUB_BANNER_IMAGE } from '../../config/courageClubCampaigns';

export default function CourageClubBanner() {
  return (
    <section
      className="cc-brand-hero cc-brand-hero--mobile-editorial cc-club-banner"
      aria-labelledby="courage-club-heading"
    >
      <CourageCampaignImage
        className="cc-brand-hero__image"
        {...COURAGE_CLUB_BANNER_IMAGE}
        sizes="100vw"
        decoding="async"
      />
      <CourageCampaignCaption
        overlay
        tone="light"
        eyebrow="The Courage Club"
        heading="Imagination Begins Here."
        headingAs="h1"
        headingId="courage-club-heading"
        support="A world of creativity and discovery."
      />
    </section>
  );
}
