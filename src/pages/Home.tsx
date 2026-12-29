import React, { Suspense, useEffect } from 'react';
import { Link } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import CourageCollectionGrid from '../components/courage/CourageCollectionGrid';
import CourageCharacterGrid from '../components/courage/CourageCharacterGrid';
import useHashScroll from '../hooks/useHashScroll';
import {
  SCHOOLS_PATH,
  STORY_BOOKS_PATH,
  STORY_CHARACTERS_PATH,
  STORY_PATH,
} from '../config/courageRoutes';

const CourageEmailSignup = React.lazy(() => import('../components/courage/CourageEmailSignup'));

const HERO_SRC = '/images/caidenscourage/Heros/heroimage_new_brand_caiden_1.webp';
const HERO_SRCSET = [
  '/images/caidenscourage/Heros/heroimage_new_brand_caiden_1_960.webp 960w',
  '/images/caidenscourage/Heros/heroimage_new_brand_caiden_1_1440.webp 1440w',
  '/images/caidenscourage/Heros/heroimage_new_brand_caiden_1_1920.webp 1920w',
  `${HERO_SRC} 2800w`,
].join(', ');

const BRAND_COLLAGE_SRC = '/images/caidenscourage/Heros/Caiden_brandsystem_cards-web.webp';
const BRAND_COLLAGE_SRCSET = [
  '/images/caidenscourage/Heros/Caiden_brandsystem_cards-web_960.webp 960w',
  '/images/caidenscourage/Heros/Caiden_brandsystem_cards-web_1440.webp 1440w',
  `${BRAND_COLLAGE_SRC} 1920w`,
].join(', ');

const WEAR_SRC = '/images/caidenscourage/Heros/wearyourcourage.webp';
const WEAR_SRCSET = [
  '/images/caidenscourage/Heros/wearyourcourage_960.webp 960w',
  `${WEAR_SRC} 1354w`,
].join(', ');

const BEYOND_SRC = '/images/caidenscourage/Heros/caiden_clippers.webp';
const BEYOND_SRCSET = [
  '/images/caidenscourage/Heros/caiden_clippers_960.webp 960w',
  '/images/caidenscourage/Heros/caiden_clippers_1440.webp 1440w',
  '/images/caidenscourage/Heros/caiden_clippers_1920.webp 1920w',
  `${BEYOND_SRC} 2800w`,
].join(', ');

const Home: React.FC = () => {
  useHashScroll();

  useEffect(() => {
    document.title = "Caiden's Courage";
  }, []);

  return (
    <div className="cc-brand-2027 min-h-screen">
      <CourageHeader />

      <section className="cc-brand-hero" aria-labelledby="courage-hero-heading">
        <img
          className="cc-brand-hero__image"
          src={HERO_SRC}
          srcSet={HERO_SRCSET}
          sizes="100vw"
          alt="The creator seated in an orange chair beside illustrated Caiden"
          width={2800}
          height={1600}
          {...{ fetchpriority: 'high' }}
          decoding="async"
        />
        <div className="cc-brand-hero__copy">
          <p className="cc-brand-kicker">2027 Campaign</p>
          <h1 id="courage-hero-heading">Courage Begins Within.</h1>
          <p className="cc-brand-hero__lede">For extraordinary minds and fearless hearts.</p>
          <div className="cc-brand-hero__actions">
            <Link to={STORY_BOOKS_PATH} className="cc-brand-btn cc-brand-btn--solid">
              Shop Now
            </Link>
            <Link to={STORY_PATH} className="cc-brand-link">
              Explore the World
            </Link>
          </div>
        </div>
      </section>

      <section className="cc-brand-collection" aria-labelledby="courage-collection-heading">
        <div className="cc-brand-retail">
          <h2 id="courage-collection-heading" className="sr-only">
            The Courage Collection
          </h2>
          <CourageCollectionGrid />
          <div className="cc-brand-shop-all">
            <Link to={STORY_BOOKS_PATH} className="cc-brand-btn cc-brand-btn--outline">
              Shop All
            </Link>
          </div>
        </div>
      </section>

      <section className="cc-brand-wear" aria-labelledby="wear-courage-heading">
        <img
          className="cc-brand-natural-image"
          src={WEAR_SRC}
          srcSet={WEAR_SRCSET}
          sizes="100vw"
          alt="A child walking toward elementary school wearing a navy Focus on Your Flame shirt"
          width={1354}
          height={761}
          loading="lazy"
          decoding="async"
        />
        <div className="cc-brand-wear__copy">
          <p className="cc-brand-kicker">The Collection</p>
          <h2 id="wear-courage-heading">Wear Your Courage.</h2>
        </div>
      </section>

      <section className="cc-brand-academy" aria-labelledby="academy-heading">
        <img
          className="cc-brand-natural-image"
          src={BRAND_COLLAGE_SRC}
          srcSet={BRAND_COLLAGE_SRCSET}
          sizes="100vw"
          alt="Courage brand collage of student artwork, characters, and campaign cards"
          width={1920}
          height={1357}
          loading="lazy"
          decoding="async"
        />
        <div className="cc-brand-editorial">
          <p className="cc-brand-kicker cc-brand-kicker--ink">Focus Flame Academy</p>
          <h2 id="academy-heading">Different minds have extraordinary powers.</h2>
          <p>Building confidence, creativity and character through storytelling, learning and play.</p>
          <Link to={SCHOOLS_PATH} className="cc-brand-btn cc-brand-btn--outline">
            Discover the Academy
          </Link>
        </div>
      </section>

      <section className="cc-brand-world" aria-labelledby="world-heading">
        <img
          className="cc-brand-natural-image"
          src={BEYOND_SRC}
          srcSet={BEYOND_SRCSET}
          sizes="100vw"
          alt="Illustrated Caiden dribbling past a Clippers defender on a professional basketball court"
          width={2800}
          height={1600}
          loading="lazy"
          decoding="async"
        />
        <div className="cc-brand-world__copy">
          <p className="cc-brand-kicker">The World of Courage</p>
          <h2 id="world-heading">Beyond the Pages.</h2>
          <Link to={STORY_PATH} className="cc-brand-btn cc-brand-btn--solid">
            Explore the Story
          </Link>
        </div>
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

      <CourageFooter />
    </div>
  );
};

export default Home;
