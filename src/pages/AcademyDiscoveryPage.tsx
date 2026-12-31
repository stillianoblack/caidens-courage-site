import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import SchoolPilotRequestForm from '../components/courage/SchoolPilotRequestForm';
import {
  ACADEMY_COMMON_ROOM_IMAGE,
  ACADEMY_EDUCATOR_IMAGE,
  ACADEMY_FAMILY_IMAGE,
} from '../config/academyCampaigns';
import { CAMPS_PAGE, PARENTS_PAGE, SCHOOLS_PAGE, TEACHERS_PAGE, type PersonaPageConfig, type PersonaPricingTier } from '../config/personaPages';
import {
  B4_GUIDE_PATH,
  BMC_RESET_TOOLS_PATH,
  COURAGE_CLUB_PATH,
  FOCUS_FLAME_LAB_PATH,
  GAMES_PATH,
} from '../config/courageRoutes';
import useHashScroll from '../hooks/useHashScroll';
import { paymentLinkCheckoutAllowed } from '../lib/checkoutEnvironment';
import { trackCtaClick } from '../lib/analytics';
import '../styles/academy-2027.css';
import '../styles/academy-discovery.css';

const AUDIENCES = [
  { id: 'families', label: 'Families', page: PARENTS_PAGE },
  { id: 'teachers', label: 'Teachers', page: TEACHERS_PAGE },
  { id: 'camps', label: 'Camps & Community Programs', page: CAMPS_PAGE },
  { id: 'schools', label: 'Schools & Districts', page: SCHOOLS_PAGE },
] as const;

type AudienceId = (typeof AUDIENCES)[number]['id'];

const LEARNING_GROUPS = [
  {
    title: 'Story-powered learning',
    copy: PARENTS_PAGE.intro,
  },
  {
    title: 'Emotional awareness',
    copy: 'Help students build emotional language through story, discussion, and reflection.',
  },
  {
    title: 'Focus and reflection',
    copy: TEACHERS_PAGE.howItWorks?.[2]?.answer ?? TEACHERS_PAGE.intro,
  },
  {
    title: 'Creative activities',
    copy: CAMPS_PAGE.intro,
  },
  {
    title: 'Family learning experiences',
    copy: PARENTS_PAGE.heroSubtitle,
  },
  {
    title: 'Classroom resources',
    copy: TEACHERS_PAGE.intro,
  },
  {
    title: 'Educator support',
    copy: 'Educators receive discussion guides, lesson plans, printable activities, and classroom-ready SEL prompts.',
  },
  {
    title: 'School and community implementation',
    copy: SCHOOLS_PAGE.intro,
  },
] as const;

function audienceFromHash(hash: string): AudienceId {
  const value = hash.replace('#', '');
  if (value === 'teachers' || value === 'camps' || value === 'schools' || value === 'families') return value;
  if (value === 'pilot' || value === 'pricing') return 'schools';
  return 'families';
}

function PricingCard({ tier }: { tier: PersonaPricingTier }) {
  const checkoutOpen = paymentLinkCheckoutAllowed();
  const stripe = Boolean(tier.cta?.external || tier.cta?.href.startsWith('http'));
  const closed = stripe && !checkoutOpen;

  return (
    <article className={`cc-academy-plan${tier.featured ? ' cc-academy-plan--featured' : ''}`}>
      <h3>{tier.title}</h3>
      <p className="cc-academy-plan__price">{tier.price}</p>
      {tier.description ? <p className="cc-academy-plan__description">{tier.description}</p> : null}
      {tier.includes?.length ? (
        <ul>
          {tier.includes.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      {tier.licenseNote ? <p className="cc-academy-plan__note">{tier.licenseNote}</p> : null}
      {tier.launchOffer ? <p className="cc-academy-plan__note">{tier.launchOffer}</p> : null}
      {tier.notes?.map((note) => (
        <p key={note} className="cc-academy-plan__note">{note}</p>
      ))}
      {tier.cta ? (
        closed ? (
          <p className="cc-academy-plan__note">Checkout is closed in this preview. The existing {tier.title} destination is preserved for production.</p>
        ) : stripe ? (
          <a
            className="cc-brand-btn cc-academy-btn"
            href={tier.cta.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackCtaClick(tier.cta!.label, tier.cta!.href)}
          >
            {tier.cta.label}
          </a>
        ) : (
          <Link
            className="cc-brand-btn cc-academy-btn"
            to={tier.cta.href}
            onClick={() => trackCtaClick(tier.cta!.label, tier.cta!.href)}
          >
            {tier.cta.label}
          </Link>
        )
      ) : null}
    </article>
  );
}

function AudiencePanel({ page }: { page: PersonaPageConfig }) {
  return (
    <div className="cc-academy-audience-panel">
      <p className="cc-academy-lead">{page.heroSubtitle}</p>
      <ul className="cc-academy-included">
        {page.whoItsFor.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {page.pricingFooterNotes?.map((note) => (
        <p key={note} className="cc-academy-lead">{note}</p>
      ))}
      <div className="cc-academy-pricing">
        {page.pricing.map((tier) => (
          <PricingCard key={tier.title} tier={tier} />
        ))}
      </div>
    </div>
  );
}

export default function AcademyDiscoveryPage() {
  useHashScroll(88);
  const { hash } = useLocation();
  const [audience, setAudience] = useState<AudienceId>(() => audienceFromHash(hash));
  const active = useMemo(() => AUDIENCES.find((item) => item.id === audience) ?? AUDIENCES[0], [audience]);

  useEffect(() => {
    document.title = "Focus Flame Academy | Caiden's Courage";
  }, []);

  useEffect(() => {
    setAudience(audienceFromHash(hash));
  }, [hash]);

  return (
    <div className="cc-brand-2027 cc-academy cc-academy-discovery min-h-screen">
      <CourageHeader />
      <main>
        <section className="cc-academy-editorial-hero" aria-labelledby="academy-discovery-heading">
          <div className="cc-academy-editorial-hero__intro">
            <p className="cc-brand-kicker cc-brand-kicker--ink">Focus Flame Academy</p>
            <h1 id="academy-discovery-heading">Extraordinary minds belong here.</h1>
            <p>Discover your strengths. Find your focus. Become who you are.</p>
          </div>
          {ACADEMY_COMMON_ROOM_IMAGE ? (
            <figure className="cc-academy-editorial-hero__campaign">
              <img
                src={ACADEMY_COMMON_ROOM_IMAGE.src}
                srcSet={ACADEMY_COMMON_ROOM_IMAGE.srcSet}
                width={ACADEMY_COMMON_ROOM_IMAGE.width}
                height={ACADEMY_COMMON_ROOM_IMAGE.height}
                alt={ACADEMY_COMMON_ROOM_IMAGE.alt}
              />
            </figure>
          ) : (
            <>
              <article className="cc-academy-editorial-hero__audience">
                <img
                  src={ACADEMY_FAMILY_IMAGE.src}
                  width={ACADEMY_FAMILY_IMAGE.width}
                  height={ACADEMY_FAMILY_IMAGE.height}
                  alt={ACADEMY_FAMILY_IMAGE.alt}
                />
                <div>
                  <p className="cc-brand-kicker cc-brand-kicker--ink">For Families</p>
                  <h2>Courage begins at home.</h2>
                  <a className="cc-brand-btn cc-academy-btn" href="#families">Explore Memberships</a>
                </div>
              </article>
              <article className="cc-academy-editorial-hero__audience">
                <img
                  src={ACADEMY_EDUCATOR_IMAGE.src}
                  width={ACADEMY_EDUCATOR_IMAGE.width}
                  height={ACADEMY_EDUCATOR_IMAGE.height}
                  alt={ACADEMY_EDUCATOR_IMAGE.alt}
                />
                <div>
                  <p className="cc-brand-kicker cc-brand-kicker--ink">For Educators</p>
                  <h2>Inspire extraordinary minds.</h2>
                  <a className="cc-brand-btn cc-academy-btn" href="#teachers">Explore Programs</a>
                </div>
              </article>
            </>
          )}
        </section>

        <section className="cc-academy-philosophy" aria-labelledby="academy-philosophy-heading">
          <p className="cc-brand-kicker cc-brand-kicker--ink">Our Philosophy</p>
          <h2 id="academy-philosophy-heading">Different minds have extraordinary powers.</h2>
          <p>Storytelling, creativity and emotional awareness come together through meaningful learning experiences.</p>
        </section>

        <section id="offerings" className="cc-academy-section" aria-labelledby="academy-offerings-heading">
          <div className="cc-academy-shell">
            <h2 id="academy-offerings-heading">Find your Academy experience.</h2>
            <div className="cc-academy-tabs" role="tablist" aria-label="Academy audiences">
              {AUDIENCES.map((item) => (
                <a
                  key={item.id}
                  id={item.id}
                  role="tab"
                  aria-selected={audience === item.id}
                  className={audience === item.id ? 'is-active' : undefined}
                  href={`#${item.id}`}
                  onClick={() => setAudience(item.id)}
                >
                  {item.label}
                </a>
              ))}
            </div>
            <div id="families-panel" hidden={audience !== 'families'}>
              {audience === 'families' ? <AudiencePanel page={PARENTS_PAGE} /> : null}
            </div>
            <div hidden={audience !== 'teachers'}>
              {audience === 'teachers' ? <AudiencePanel page={TEACHERS_PAGE} /> : null}
            </div>
            <div hidden={audience !== 'camps'}>
              {audience === 'camps' ? <AudiencePanel page={CAMPS_PAGE} /> : null}
            </div>
            <div hidden={audience !== 'schools'}>
              {audience === 'schools' ? <AudiencePanel page={SCHOOLS_PAGE} /> : null}
            </div>
            <p className="cc-academy-lead">{active.page.intro}</p>
          </div>
        </section>

        <section className="cc-academy-section cc-academy-section--khaki" aria-labelledby="academy-learning-heading">
          <div className="cc-academy-shell">
            <p className="cc-brand-kicker cc-brand-kicker--ink">The Academy experience</p>
            <h2 id="academy-learning-heading">Learning through story, focus, and reflection.</h2>
            <div className="cc-academy-groups">
              {LEARNING_GROUPS.map((group) => (
                <details key={group.title} className="cc-academy-detail">
                  <summary>{group.title}</summary>
                  <p>{group.copy}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section id="pilot" className="cc-academy-section" aria-labelledby="academy-enroll-heading">
          <div className="cc-academy-shell cc-academy-enroll">
            <div>
              <p className="cc-brand-kicker cc-brand-kicker--ink">School and district inquiries</p>
              <h2 id="academy-enroll-heading">Now Enrolling Classroom &amp; Community Pilots</h2>
              <p className="cc-academy-lead">
                Bring Focus Flame Academy to your school, classroom, counseling group, camp, or youth program with guided
                SEL experiences and story-powered learning tools.
              </p>
              <p className="cc-academy-lead">
                Camp sample guides remain available through the Courage Club resource library.
              </p>
              <Link className="cc-brand-link cc-academy-text-link" to={`${COURAGE_CLUB_PATH}?type=teacher-pack`}>
                View sample materials
              </Link>
            </div>
            <SchoolPilotRequestForm idPrefix="academy-pilot" />
          </div>
        </section>

        <section id="resources" className="cc-academy-section cc-academy-section--khaki" aria-labelledby="academy-resources-heading">
          <div className="cc-academy-shell">
            <p className="cc-brand-kicker cc-brand-kicker--ink">Educator resources</p>
            <h2 id="academy-resources-heading">Teacher resources and training</h2>
            <div className="cc-academy-resource-links">
              <Link to={`${COURAGE_CLUB_PATH}?type=teacher-pack`} className="cc-brand-btn cc-academy-btn">Browse printable resources</Link>
              <Link to="/teachers" className="cc-brand-link cc-academy-text-link">View Teacher Portal offer</Link>
              <Link to={BMC_RESET_TOOLS_PATH} className="cc-brand-link cc-academy-text-link">B-4 reset tools</Link>
              <Link to="/training-guides" className="cc-brand-btn cc-academy-btn">View training &amp; guides</Link>
            </div>
          </div>
        </section>

        <section className="cc-academy-section" aria-labelledby="academy-club-heading">
          <div className="cc-academy-shell">
            <p className="cc-brand-kicker cc-brand-kicker--ink">The Courage Club</p>
            <h2 id="academy-club-heading">Made for minds that wander.</h2>
            <p className="cc-academy-lead">Free creative resources for extraordinary minds.</p>
            <div className="cc-academy-club-cards">
              <Link to={`${COURAGE_CLUB_PATH}#create`} className="cc-academy-club-card">
                <img src="/downloads/thumbnails/coloring-pages/Caiden_CaidensCourage_ColoringBook.jpg" alt="" />
                <h3>Create</h3>
                <p>Coloring pages, wallpapers, and creative activities.</p>
              </Link>
              <Link to={`${COURAGE_CLUB_PATH}#practice`} className="cc-academy-club-card">
                <img src="/downloads/thumbnails/sel-worksheets/SELWorkshet_B-4Scan.jpg" alt="" />
                <h3>Practice</h3>
                <p>SEL worksheets, B-4 Focus Tools, and reflection activities.</p>
              </Link>
              <Link to={`${COURAGE_CLUB_PATH}#play`} className="cc-academy-club-card">
                <img src="/images/characters/B4_Robot_Hero.webp" alt="" />
                <h3>Play</h3>
                <p>B-4 Guide, Focus Flame Adventures, and existing games.</p>
              </Link>
            </div>
            <div className="cc-academy-club-cta">
              <Link to={COURAGE_CLUB_PATH} className="cc-brand-btn cc-academy-btn">Explore the Courage Club</Link>
            </div>
            <p className="cc-academy-play-links">
              <Link to={B4_GUIDE_PATH}>B-4 Guide</Link>
              <Link to={FOCUS_FLAME_LAB_PATH}>Focus Flame Adventures</Link>
              <Link to={GAMES_PATH}>Games</Link>
            </p>
          </div>
        </section>
      </main>
      <CourageFooter navy />
    </div>
  );
}
