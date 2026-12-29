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

const CHARACTERS = [
  {
    name: 'Caiden',
    src: '/images/characters/HappyCaiden_1@caiden.webp',
    alt: 'Caiden, illustrated character from Caiden\'s Courage',
  },
  {
    name: 'Miranda',
    src: '/images/characters/miranda_photo_icon_game.webp',
    alt: 'Miranda character artwork',
  },
  {
    name: 'Ezekiel',
    src: '/images/characters/zeke_photo_icon_game.webp',
    alt: 'Ezekiel character artwork',
  },
  {
    name: 'Charlie',
    src: '/images/characters/charlieperk_photo_icon_game.webp',
    alt: 'Charlie character artwork',
  },
  {
    name: 'B-4',
    src: '/images/characters/B4_Robot_Hero.webp',
    alt: 'B-4 character artwork',
  },
  {
    name: 'Ollie Buck',
    src: '/images/characters/ollie_img_profile.webp',
    alt: 'Ollie Buck character artwork',
  },
] as const;

const Home: React.FC = () => {
  useHashScroll();

  useEffect(() => {
    document.title = "Caiden's Courage";
  }, []);

  return (
    <div className="cc-brand-2027 min-h-screen overflow-x-clip">
      <CourageHeader />

      <section className="cc-brand-hero" aria-labelledby="courage-hero-heading">
        <img
          className="cc-brand-hero__image"
          src={HERO_SRC}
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
            <Link to={STORY_PATH} className="cc-brand-btn cc-brand-btn--ghost">
              Explore the World
            </Link>
          </div>
        </div>
      </section>

      <section className="cc-brand-section cc-brand-collection" aria-labelledby="courage-collection-heading">
        <div className="cc-brand-section__inner">
          <h2 id="courage-collection-heading" className="cc-brand-section__heading">
            The Courage Collection
          </h2>
          <p className="cc-brand-section__intro">
            The graphic novel, companion editions, and bundles currently offered in the Courage store.
          </p>
          <CourageCollectionGrid />
        </div>
      </section>

      <section className="cc-brand-wear" aria-labelledby="wear-courage-heading">
        <img
          className="cc-brand-wear__image"
          src="/images/Caiden_Courage_Tshirt.webp"
          alt="Caiden's Courage graphic tee"
          loading="lazy"
          decoding="async"
        />
        <div className="cc-brand-wear__copy">
          <h2 id="wear-courage-heading">Wear Your Courage.</h2>
          <p>Courage apparel from the existing collection.</p>
        </div>
      </section>

      <section className="cc-brand-section cc-brand-academy" aria-labelledby="academy-heading">
        <div className="cc-brand-section__inner cc-brand-academy__layout">
          <div className="cc-brand-academy__media">
            <img
              src="/images/caidenscourage/How_It_Works/read_card_.webp"
              alt="A child reading Caiden Vale and the Focus Flame"
              loading="lazy"
              decoding="async"
            />
          </div>
          <div>
            <p className="cc-brand-kicker" style={{ color: '#123d30' }}>
              Focus Flame Academy
            </p>
            <h2 id="academy-heading">Different minds have extraordinary powers.</h2>
            <p>Building confidence, creativity and character through storytelling, learning and play.</p>
            <Link to={SCHOOLS_PATH} className="cc-brand-btn cc-brand-btn--navy">
              Discover the Academy
            </Link>
          </div>
        </div>
      </section>

      <section className="cc-brand-section cc-brand-world" aria-labelledby="world-heading">
        <div className="cc-brand-section__inner cc-brand-world__layout">
          <div>
            <p className="cc-brand-kicker">The World of Courage</p>
            <h2 id="world-heading">Beyond the Pages.</h2>
            <Link to={STORY_PATH} className="cc-brand-btn cc-brand-btn--ghost">
              Explore the Story
            </Link>
          </div>
          <div className="cc-brand-world__media">
            <img
              src="/images/TheOtherworld_img.webp"
              alt="Caiden, Charlie, and B-4 in the world beyond the pages"
              loading="lazy"
              decoding="async"
            />
          </div>
        </div>
      </section>

      <section className="cc-brand-section cc-brand-characters" aria-labelledby="characters-heading">
        <div className="cc-brand-section__inner">
          <h2 id="characters-heading">Meet the Characters</h2>
          <div className="cc-brand-characters__grid">
            {CHARACTERS.map((character) => (
              <Link key={character.name} to={STORY_CHARACTERS_PATH} className="cc-brand-character">
                <div className="cc-brand-character__media">
                  <img src={character.src} alt={character.alt} loading="lazy" decoding="async" />
                </div>
                <h3>{character.name}</h3>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="cc-brand-section cc-brand-club" aria-labelledby="courage-club-heading">
        <div className="cc-brand-section__inner">
          <h2 id="courage-club-heading">A world of extraordinary minds.</h2>
          <p>Join the Courage Club for stories, collection notes, and invitations from Caiden&apos;s world.</p>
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
