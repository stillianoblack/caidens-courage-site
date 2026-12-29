import React, { Suspense, useEffect } from 'react';
import { Link } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import CourageCollectionGrid from '../components/courage/CourageCollectionGrid';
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
  `${HERO_SRC} 1920w`,
].join(', ');

const CHARACTERS = [
  {
    name: 'Caiden',
    src: '/images/caidenscourage/Game-Hub/characters/caiden-hotspot.webp',
    alt: 'Caiden, illustrated character from Caiden\'s Courage',
  },
  {
    name: 'Miranda',
    src: '/images/caidenscourage/Game-Hub/characters/miranda-hotspot.webp',
    alt: 'Miranda character artwork',
  },
  {
    name: 'Ezekiel',
    src: '/images/caidenscourage/Game-Hub/characters/zeke-hotspot.webp',
    alt: 'Ezekiel character artwork',
  },
  {
    name: 'Charlie',
    src: '/images/caidenscourage/Game-Hub/characters/charlie-hotspot.webp',
    alt: 'Charlie character artwork',
  },
] as const;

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
          width={1920}
          height={1080}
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

      <section className="cc-brand-campaign cc-brand-wear" aria-labelledby="wear-courage-heading">
        <img
          className="cc-brand-campaign__image"
          src="/images/caidenscourage/wearbles/tshirt_grid_image_3.webp"
          alt="Caiden's Courage graphic tees photographed on a wood table"
          loading="lazy"
          decoding="async"
        />
        <div className="cc-brand-campaign__copy">
          <p className="cc-brand-kicker">The Collection</p>
          <h2 id="wear-courage-heading">Wear Your Courage.</h2>
        </div>
      </section>

      <section className="cc-brand-campaign cc-brand-academy" aria-labelledby="academy-heading">
        <img
          className="cc-brand-campaign__image"
          src="/images/Caiden-vale-book/BookPreview_CaidenVale/focus_flame_academy.webp"
          alt="Focus Flame Academy open on a laptop in a quiet study"
          loading="lazy"
          decoding="async"
        />
        <div className="cc-brand-campaign__copy">
          <p className="cc-brand-kicker">Focus Flame Academy</p>
          <h2 id="academy-heading">Different minds have extraordinary powers.</h2>
          <p>Building confidence, creativity and character.</p>
          <Link to={SCHOOLS_PATH} className="cc-brand-btn cc-brand-btn--solid">
            Discover the Academy
          </Link>
        </div>
      </section>

      <section className="cc-brand-campaign cc-brand-world" aria-labelledby="world-heading">
        <img
          className="cc-brand-campaign__image"
          src="/images/heroes/hero-bg_img_2.webp"
          alt="Caiden moving through a storm of clouds, light, and floating objects"
          loading="lazy"
          decoding="async"
        />
        <div className="cc-brand-campaign__copy">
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
          <div className="cc-brand-characters__grid">
            {CHARACTERS.map((character) => (
              <Link key={character.name} to={STORY_CHARACTERS_PATH} className="cc-brand-character">
                <img src={character.src} alt={character.alt} loading="lazy" decoding="async" />
                <h3>{character.name}</h3>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="cc-brand-club" aria-labelledby="courage-club-heading">
        <div className="cc-brand-club__inner">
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
