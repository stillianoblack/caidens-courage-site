import React, { Suspense, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import CourageCollectionGrid from '../components/courage/CourageCollectionGrid';
import CourageCharacterGrid from '../components/courage/CourageCharacterGrid';
import CourageHomeGallery from '../components/courage/CourageHomeGallery';
import CourageCampaignCaption from '../components/courage/CourageCampaignCaption';
import CourageCampaignImage, { CourageMobileImage } from '../components/courage/CourageCampaignImage';
import CourageImaginationModal from '../components/courage/CourageImaginationModal';
import useHashScroll from '../hooks/useHashScroll';
import {
  SCHOOLS_PATH,
  STORE_PATH,
  STORY_CHARACTERS_PATH,
  STORY_PATH,
} from '../config/courageRoutes';
import { ENABLE_DEVELOPMENT_PREVIEWS } from '../config/developmentPreview';

const CourageEmailSignup = React.lazy(() => import('../components/courage/CourageEmailSignup'));

const HERO_SRC = '/images/caidenscourage/Heros/caiden-me-pose_stool.webp?v=20261230';
const HERO_SRCSET = [
  '/images/caidenscourage/Heros/caiden-me-pose_stool_960.webp?v=20261230 960w',
  '/images/caidenscourage/Heros/caiden-me-pose_stool_1440.webp?v=20261230 1440w',
  '/images/caidenscourage/Heros/caiden-me-pose_stool_1920.webp?v=20261230 1920w',
  `${HERO_SRC} 2800w`,
].join(', ');

const ORIGIN_SRC = '/images/caidenscourage/Heros/td_caiden_bike.webp?v=20261230';
const ORIGIN_SRCSET = [
  '/images/caidenscourage/Heros/td_caiden_bike_960.webp?v=20261230 960w',
  '/images/caidenscourage/Heros/td_caiden_bike_1440.webp?v=20261230 1440w',
  '/images/caidenscourage/Heros/td_caiden_bike_1920.webp?v=20261230 1920w',
  `${ORIGIN_SRC} 2800w`,
].join(', ');

const MINDS_SRC = '/images/caidenscourage/Heros/inside-ffa-caiden-miranda.webp?v=20261231';
const MINDS_SRCSET = [
  '/images/caidenscourage/Heros/inside-ffa-caiden-miranda_960.webp?v=20261231 960w',
  '/images/caidenscourage/Heros/inside-ffa-caiden-miranda_1440.webp?v=20261231 1440w',
  '/images/caidenscourage/Heros/inside-ffa-caiden-miranda_1920.webp?v=20261231 1920w',
  `${MINDS_SRC} 2800w`,
].join(', ');

const WEAR_SRC = '/images/caidenscourage/Heros/wearyourcourage_sweaterupdate.webp';
const WEAR_SRCSET = [
  '/images/caidenscourage/Heros/wearyourcourage_sweaterupdate_960.webp 960w',
  '/images/caidenscourage/Heros/wearyourcourage_sweaterupdate_1440.webp 1440w',
  '/images/caidenscourage/Heros/wearyourcourage_sweaterupdate_1920.webp 1920w',
  `${WEAR_SRC} 3036w`,
].join(', ');

const BEYOND_SRC = '/images/caidenscourage/Heros/caiden-basketball-heritage.webp?v=20270101';
const BEYOND_SRCSET = [
  '/images/caidenscourage/Heros/caiden-basketball-heritage_960.webp?v=20270101 960w',
  '/images/caidenscourage/Heros/caiden-basketball-heritage_1440.webp?v=20270101 1440w',
  '/images/caidenscourage/Heros/caiden-basketball-heritage_1920.webp?v=20270101 1920w',
  `${BEYOND_SRC} 2800w`,
].join(', ');
const BEYOND_ALT = 'Illustrated Caiden dribbling a basketball in a heritage gymnasium';

// Optional mobile-only artwork. Unset entries fall back to the desktop image.
// When adding `hero`, also set `mobileHero` in the preload script in public/index.html.
const MOBILE_IMAGES: Partial<Record<'hero' | 'wear' | 'minds' | 'beyond' | 'origin', CourageMobileImage>> = {};

// Mobile hero exploration, pending creative approval: ?hero=a (overlay) or ?hero=b (editorial).
const getMobileHeroTreatment = (search: string) => {
  if (!ENABLE_DEVELOPMENT_PREVIEWS) return '';
  const option = new URLSearchParams(search).get('hero');
  return option === 'a' ? ' cc-brand-hero--mobile-overlay' : ' cc-brand-hero--mobile-editorial';
};

const Home: React.FC = () => {
  useHashScroll();
  const { search } = useLocation();
  const storeHref = search ? `${STORE_PATH}${search}` : STORE_PATH;
  const [imaginationOpen, setImaginationOpen] = useState(false);

  useEffect(() => {
    document.title = "Caiden's Courage — Courage Begins Within";
  }, []);

  return (
    <div className="cc-brand-2027 min-h-screen">
      <CourageHeader />

      <section className={`cc-brand-hero${getMobileHeroTreatment(search)}`} aria-labelledby="courage-hero-heading">
        <CourageCampaignImage
          mobile={MOBILE_IMAGES.hero}
          className="cc-brand-hero__image"
          src={HERO_SRC}
          srcSet={HERO_SRCSET}
          sizes="100vw"
          alt="The creator seated beside illustrated Caiden"
          width={2800}
          height={1600}
          {...{ fetchpriority: 'high' }}
          decoding="async"
        />
        <CourageCampaignCaption
          overlay
          tone="light"
          eyebrow="2027 Campaign"
          heading="Courage Begins Within."
          headingAs="h1"
          headingId="courage-hero-heading"
          support="For extraordinary minds and fearless hearts."
          actions={
            <>
              <Link to={storeHref} className="cc-brand-btn cc-brand-btn--solid">
                Shop Now
              </Link>
              <Link to={STORY_PATH} className="cc-brand-link">
                Explore the World
              </Link>
            </>
          }
        />
      </section>

      <section className="cc-brand-collection" aria-labelledby="courage-collection-heading">
        <div className="cc-brand-retail">
          <h2 id="courage-collection-heading" className="sr-only">
            The Courage Collection
          </h2>
          <CourageCollectionGrid />
          <div className="cc-brand-shop-all">
            <Link to={storeHref} className="cc-brand-btn cc-brand-btn--outline">
              Shop All
            </Link>
          </div>
        </div>
      </section>

      <section className="cc-brand-wear" aria-labelledby="wear-courage-heading">
        <CourageCampaignImage
          mobile={MOBILE_IMAGES.wear}
          className="cc-brand-natural-image"
          src={WEAR_SRC}
          srcSet={WEAR_SRCSET}
          sizes="100vw"
          alt="Heritage navy knitwear with gold Courage embroidery and original Caiden artwork"
          width={3036}
          height={1707}
          loading="lazy"
          decoding="async"
        />
        <CourageCampaignCaption
          overlay
          tone="light"
          eyebrow="The Collection"
          heading="Wear Your Courage."
          headingId="wear-courage-heading"
        />
      </section>

      <section className="cc-brand-academy" aria-labelledby="academy-heading">
        <CourageCampaignImage
          mobile={MOBILE_IMAGES.minds}
          className="cc-brand-natural-image"
          src={MINDS_SRC}
          srcSet={MINDS_SRCSET}
          sizes="100vw"
          alt="Illustrated Caiden and Miranda walking together through a sunlit academy hallway"
          width={2800}
          height={1600}
          loading="lazy"
          decoding="async"
        />
        <CourageCampaignCaption
          overlay
          tone="light"
          eyebrow="Focus Flame Academy"
          heading={
            <>
              Different minds have
              <br className="cc-brand-caption__desktop-break" />
              {' '}
              extraordinary powers.
            </>
          }
          headingId="academy-heading"
          support="Inspired by a real kid learning to find his focus."
          actions={
            <Link to={SCHOOLS_PATH} className="cc-brand-btn cc-brand-btn--solid">
              Discover the Academy
            </Link>
          }
        />
      </section>

      <section className="cc-brand-world" aria-labelledby="world-heading">
        <CourageCampaignImage
          mobile={MOBILE_IMAGES.beyond}
          className="cc-brand-natural-image"
          src={BEYOND_SRC}
          srcSet={BEYOND_SRCSET}
          sizes="100vw"
          alt={BEYOND_ALT}
          width={2800}
          height={1600}
          loading="lazy"
          decoding="async"
        />
        <CourageCampaignCaption
          overlay
          tone="light"
          eyebrow="The World of Courage"
          heading="Beyond the Pages."
          headingId="world-heading"
          support="Where imagination meets the real world."
          actions={
            <button
              type="button"
              className="cc-brand-btn cc-brand-btn--solid"
              onClick={() => setImaginationOpen(true)}
            >
              Behind the Imagination
            </button>
          }
        />
      </section>

      <section className="cc-brand-origin" aria-labelledby="origin-heading">
        <CourageCampaignImage
          mobile={MOBILE_IMAGES.origin}
          className="cc-brand-natural-image"
          src={ORIGIN_SRC}
          srcSet={ORIGIN_SRCSET}
          sizes="100vw"
          alt="The creator seated on a bicycle beside illustrated Caiden"
          width={2800}
          height={1600}
          loading="lazy"
          decoding="async"
        />
        <CourageCampaignCaption
          overlay
          tone="light"
          eyebrow="Behind the Brand"
          heading="Every Courage Has a Story."
          headingId="origin-heading"
          support="Inspired by a real kid learning to find his focus."
          actions={
            <Link to="/mission" className="cc-brand-btn cc-brand-btn--solid">
              Discover Our Story
            </Link>
          }
        />
      </section>

      <section className="cc-brand-characters" aria-labelledby="characters-heading">
        <div className="cc-brand-retail">
          <h2 id="characters-heading" className="cc-brand-section__heading">
            Meet the Characters
          </h2>
          <CourageCharacterGrid />
          <div className="cc-brand-shop-all">
            <Link to={STORY_CHARACTERS_PATH} className="cc-brand-btn cc-brand-btn--outline">
              See All Characters
            </Link>
          </div>
        </div>
      </section>

      <CourageHomeGallery />

      <section className="cc-brand-club" aria-labelledby="courage-club-heading">
        <div className="cc-brand-club__inner">
          <p className="cc-brand-kicker">The Courage Club</p>
          <h2 id="courage-club-heading">A world of extraordinary minds.</h2>
          <p>New adventures, exclusive collections and stories from the world of Courage.</p>
          <Suspense fallback={null}>
            <CourageEmailSignup />
          </Suspense>
        </div>
      </section>

      <CourageFooter navy />
      <CourageImaginationModal
        open={imaginationOpen}
        onClose={() => setImaginationOpen(false)}
        imageSrc={BEYOND_SRC}
        imageSrcSet={BEYOND_SRCSET}
        imageAlt={BEYOND_ALT}
        imageWidth={2800}
        imageHeight={1600}
      />
    </div>
  );
};

export default Home;
