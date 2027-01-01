import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import EditorialSectionNav from '../components/courage/EditorialSectionNav';
import PublicPageSeo from '../components/courage/PublicPageSeo';
import {
  STORY_BOOKS_IMAGE,
  STORY_CAIDEN_VALE_IMAGE,
  STORY_CHARACTERS_IMAGE,
  STORY_DISCOVER_HERO_IMAGE,
  type StoryCampaignImage,
} from '../config/storyCampaigns';
import { STORY_NAV, STORY_SEO, storyTabFromPath } from '../config/storyDiscovery';
import {
  STORE_PATH,
  STORY_BOOKS_INTRO_PATH,
  STORY_CAIDEN_VALE_PATH,
  STORY_CHARACTERS_INTRO_PATH,
  STORY_CHARACTERS_PATH,
  STORY_PATH,
} from '../config/courageRoutes';
import { STORE_CATALOG_ITEMS } from '../config/storeCatalog';
import { CAIDEN_VALE_SITE_ORIGIN } from '../config/valeLinks';
import useEditorialStickyOffset from '../hooks/useEditorialStickyOffset';
import useEditorialStickyRoot from '../hooks/useEditorialStickyRoot';
import '../styles/academy-2027.css';
import '../styles/academy-discovery.css';
import '../styles/editorial-nav.css';
import '../styles/editorial-hero.css';
import '../styles/story-discovery.css';

const STORY_SYNOPSIS =
  'Eleven-year-old Caiden has always felt out of step with the world around him. But when a mysterious flame awakens and draws him into the hidden realm of Caiden Vale, the qualities that once made him feel different become the very strengths he needs to survive. With a loyal companion at his side and darkness closing in, Caiden must learn to trust himself, protect both worlds, and discover the courage already burning within him.';

const STORY_CHARACTERS = [
  {
    name: 'Caiden',
    bio: "Curious, creative, and brave in ways he doesn't always recognize yet. Caiden learns that what makes him different can also make him powerful—especially when others need help.",
  },
  {
    name: 'Miranda',
    bio: 'Miranda sees patterns, clues, and details that help the team solve problems. Her missions help kids build reading comprehension, vocabulary, observation, and confidence.',
  },
  {
    name: 'Ezekiel',
    bio: 'Zeke helps you join in, share the spotlight, repair friendships, and lead with kindness — one brave social move at a time.',
  },
  {
    name: 'Charlie',
    bio: 'Charlie Perk brings science-based missions that teach observation, testing ideas, evidence, and problem solving — with humor that stays smart and kid-friendly.',
  },
  {
    name: 'B-4',
    bio: 'Part guide, part gadget, part best friend. B-4 helps Caiden stay grounded, spot patterns, and make bold choices—especially when the world gets loud.',
  },
] as const;

function withSearch(path: string, search: string) {
  if (!search) return path;
  const query = search.startsWith('?') ? search.slice(1) : search;
  return path.includes('?') ? `${path}&${query}` : `${path}?${query}`;
}

function StoryDiscoverHero() {
  return (
    <section className="cc-academy-discover-hero" aria-labelledby="story-discovery-heading">
      <img
        className="cc-academy-discover-hero__image"
        src={STORY_DISCOVER_HERO_IMAGE.src}
        srcSet={STORY_DISCOVER_HERO_IMAGE.srcSet}
        sizes="100vw"
        width={STORY_DISCOVER_HERO_IMAGE.width}
        height={STORY_DISCOVER_HERO_IMAGE.height}
        alt={STORY_DISCOVER_HERO_IMAGE.alt}
      />
      <div className="cc-academy-discover-hero__caption">
        <p className="cc-brand-kicker">The World of Courage</p>
        <h1 id="story-discovery-heading">Every adventure begins within.</h1>
        <p>Discover a world of courage, friendship and extraordinary minds.</p>
      </div>
    </section>
  );
}

function StoryCampaignPhoto({
  to,
  image,
  eyebrow,
  heading,
  action,
}: {
  to: string;
  image: StoryCampaignImage;
  eyebrow: string;
  heading: string;
  action: string;
}) {
  return (
    <Link to={to} className="cc-academy-editorial-hero__audience cc-academy-editorial-hero__audience--overlay">
      <span className="cc-academy-editorial-hero__photo-clip">
        <img
          src={image.src}
          srcSet={image.srcSet}
          sizes="(max-width: 767px) 100vw, 33vw"
          width={image.width}
          height={image.height}
          alt={image.alt}
        />
      </span>
      <div className="cc-academy-editorial-hero__caption">
        <p className="cc-brand-kicker">{eyebrow}</p>
        <h2>{heading}</h2>
        <span className="cc-academy-editorial-hero__action">{action}</span>
      </div>
    </Link>
  );
}

function StoryCampaignCards() {
  return (
    <section
      className="cc-academy-audience-cards cc-academy-editorial-hero--caption-overlay"
      aria-label="Story destinations"
    >
      <StoryCampaignPhoto
        to={STORY_CAIDEN_VALE_PATH}
        image={STORY_CAIDEN_VALE_IMAGE}
        eyebrow="The Story World"
        heading="Discover Caiden Vale."
        action="Explore the World"
      />
      <StoryCampaignPhoto
        to={STORY_CHARACTERS_INTRO_PATH}
        image={STORY_CHARACTERS_IMAGE}
        eyebrow="Extraordinary Minds"
        heading="Meet the characters."
        action="Discover Their Stories"
      />
      <StoryCampaignPhoto
        to={STORY_BOOKS_INTRO_PATH}
        image={STORY_BOOKS_IMAGE}
        eyebrow="The Courage Collection"
        heading="Every courage has a story."
        action="Explore the Books"
      />
    </section>
  );
}

function StorySplit({
  image,
  labelledBy,
  children,
}: {
  image: StoryCampaignImage;
  labelledBy: string;
  children: React.ReactNode;
}) {
  return (
    <section className="cc-academy-section cc-academy-split" aria-labelledby={labelledBy}>
      <div className="cc-academy-split__media">
        <img
          src={image.src}
          srcSet={image.srcSet}
          sizes="(max-width: 767px) 100vw, 46vw"
          width={image.width}
          height={image.height}
          alt={image.alt}
        />
      </div>
      <div className="cc-academy-split__copy">{children}</div>
    </section>
  );
}

export default function StoryHub() {
  const location = useLocation();
  const tab = storyTabFromPath(location.pathname);
  const seo = tab ? STORY_SEO[tab] : STORY_SEO.discover;
  const search = location.search;

  useEditorialStickyRoot();
  useEditorialStickyOffset();

  if (!tab) {
    return <Navigate to={STORY_PATH} replace />;
  }

  return (
    <div className="cc-brand-2027 cc-academy cc-academy-discovery cc-story-discovery min-h-screen">
      <PublicPageSeo title={seo.title} description={seo.description} path={seo.path} />
      <CourageHeader />
      <main>
        <EditorialSectionNav
          items={[...STORY_NAV]}
          ariaLabel="Story sections"
          activeId={tab}
        />

        {tab === 'discover' ? (
          <>
            <StoryDiscoverHero />
            <StoryCampaignCards />
          </>
        ) : null}

        {tab === 'caiden-vale' ? (
          <StorySplit image={STORY_CAIDEN_VALE_IMAGE} labelledBy="story-vale-heading">
            <p className="cc-brand-kicker cc-brand-kicker--ink">The Story World</p>
            <h1 id="story-vale-heading">Discover Caiden Vale.</h1>
            <p className="cc-academy-lead">
              Caiden Vale is the fictional universe behind Caiden&apos;s Courage: a hidden realm of adventure, friendship, and extraordinary minds.
            </p>
            <p className="cc-academy-lead">{STORY_SYNOPSIS}</p>
            <p className="cc-academy-lead">
              The Focus Flame awakens the courage already burning within, turning what once felt different into the strength needed to protect both worlds.
            </p>
            <div className="cc-academy-resource-links">
              <a
                className="cc-brand-btn cc-academy-btn"
                href={CAIDEN_VALE_SITE_ORIGIN}
                target="_blank"
                rel="noopener noreferrer"
              >
                Explore Caiden Vale
              </a>
            </div>
          </StorySplit>
        ) : null}

        {tab === 'characters' ? (
          <StorySplit image={STORY_CHARACTERS_IMAGE} labelledBy="story-characters-heading">
            <p className="cc-brand-kicker cc-brand-kicker--ink">Extraordinary Minds</p>
            <h1 id="story-characters-heading">Meet the characters.</h1>
            <p className="cc-academy-lead">
              From Caiden and B-4 to the friends who help brave minds find their flame, every character has a purpose in the adventure.
            </p>
            <ul className="cc-story-character-list">
              {STORY_CHARACTERS.map((character) => (
                <li key={character.name}>
                  <h2>{character.name}</h2>
                  <p>{character.bio}</p>
                </li>
              ))}
            </ul>
            <div className="cc-academy-resource-links">
              <Link to={STORY_CHARACTERS_PATH} className="cc-brand-btn cc-academy-btn">
                Discover Their Stories
              </Link>
            </div>
          </StorySplit>
        ) : null}

        {tab === 'books' ? (
          <StorySplit image={STORY_BOOKS_IMAGE} labelledBy="story-books-heading">
            <p className="cc-brand-kicker cc-brand-kicker--ink">The Courage Collection</p>
            <h1 id="story-books-heading">Every courage has a story.</h1>
            <p className="cc-academy-lead">{STORY_SYNOPSIS}</p>
            <p className="cc-academy-lead">
              Caiden Vale and the Focus Flame is the graphic novel adventure that introduces the Focus Flame, the hidden world, and the courage to become who you are.
            </p>
            <div className="cc-academy-resource-links">
              <Link to={withSearch(STORE_PATH, search)} className="cc-brand-btn cc-academy-btn">
                Shop the Collection
              </Link>
            </div>
            <ul className="cc-story-edition-list">
              {STORE_CATALOG_ITEMS.filter((item) => item.kind === 'edition').map((item) => (
                <li key={item.id}>
                  <Link to={withSearch(item.href, search)}>{item.title}</Link>
                </li>
              ))}
            </ul>
          </StorySplit>
        ) : null}
      </main>
      <CourageFooter navy />
    </div>
  );
}
