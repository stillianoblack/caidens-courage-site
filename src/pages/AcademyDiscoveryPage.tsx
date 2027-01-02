import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import EditorialSectionNav from '../components/courage/EditorialSectionNav';
import PublicDocumentRedirect from '../components/courage/PublicDocumentRedirect';
import PublicPageSeo from '../components/courage/PublicPageSeo';
import SchoolPilotRequestForm from '../components/courage/SchoolPilotRequestForm';
import {
  ACADEMY_DISCOVER_HERO_IMAGE,
  ACADEMY_EDUCATOR_IMAGE,
  ACADEMY_FAMILY_IMAGE,
  ACADEMY_PHILOSOPHY_IMAGE,
  ACADEMY_PROGRAMS_IMAGE,
} from '../config/academyCampaigns';
import {
  ACADEMY_HASH_DESTINATIONS,
  ACADEMY_NAV,
  ACADEMY_SEO,
  academyAudienceFromPath,
} from '../config/academyDiscovery';
import { CAMPS_PAGE, PARENTS_PAGE, SCHOOLS_PAGE, TEACHERS_PAGE, type PersonaPageConfig, type PersonaPricingTier } from '../config/personaPages';
import {
  ACADEMY_EDUCATORS_PATH,
  ACADEMY_FAMILIES_PATH,
  ACADEMY_PATH,
  ACADEMY_PROGRAMS_PATH,
  BMC_RESET_TOOLS_PATH,
  COURAGE_CLUB_PATH,
} from '../config/courageRoutes';
import { paymentLinkCheckoutAllowed } from '../lib/checkoutEnvironment';
import { trackCtaClick } from '../lib/analytics';
import useEditorialStickyOffset from '../hooks/useEditorialStickyOffset';
import useEditorialStickyRoot from '../hooks/useEditorialStickyRoot';
import '../styles/academy-2027.css';
import '../styles/academy-discovery.css';
import '../styles/editorial-nav.css';
import '../styles/editorial-hero.css';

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
      {page.benefits?.length ? (
        <ul className="cc-academy-included">
          {page.benefits.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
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

function AcademyDiscoverHero() {
  return (
    <section className="cc-academy-discover-hero" aria-labelledby="academy-discovery-heading">
      <img
        className="cc-academy-discover-hero__image"
        src={ACADEMY_DISCOVER_HERO_IMAGE.src}
        srcSet={ACADEMY_DISCOVER_HERO_IMAGE.srcSet}
        sizes="100vw"
        width={ACADEMY_DISCOVER_HERO_IMAGE.width}
        height={ACADEMY_DISCOVER_HERO_IMAGE.height}
        alt={ACADEMY_DISCOVER_HERO_IMAGE.alt}
      />
      <div className="cc-academy-discover-hero__caption">
        <p className="cc-brand-kicker">Focus Flame Academy</p>
        <h1 id="academy-discovery-heading">Extraordinary minds belong here.</h1>
        <p>Discover your strengths. Find your focus. Become who you are.</p>
      </div>
    </section>
  );
}

function AcademyAudiencePhoto({
  to,
  image,
  eyebrow,
  heading,
  action,
}: {
  to: string;
  image: { src: string; srcSet?: string; width: number; height: number; alt: string };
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

function AcademyAudienceCards() {
  return (
    <section
      className="cc-academy-audience-cards cc-academy-editorial-hero--caption-overlay"
      aria-label="Academy audiences"
    >
      <AcademyAudiencePhoto
        to={ACADEMY_FAMILIES_PATH}
        image={ACADEMY_FAMILY_IMAGE}
        eyebrow="For Families"
        heading="Courage begins at home."
        action="Explore Memberships"
      />
      <AcademyAudiencePhoto
        to={ACADEMY_EDUCATORS_PATH}
        image={ACADEMY_EDUCATOR_IMAGE}
        eyebrow="For Educators"
        heading="Inspire extraordinary minds."
        action="Explore Programs"
      />
      <AcademyAudiencePhoto
        to={ACADEMY_PROGRAMS_PATH}
        image={ACADEMY_PROGRAMS_IMAGE}
        eyebrow="For Programs"
        heading="Grow stronger together."
        action="Explore Programs"
      />
    </section>
  );
}

function AcademySplit({
  image,
  khaki,
  labelledBy,
  children,
}: {
  image: { src: string; srcSet?: string; width: number; height: number; alt: string };
  khaki?: boolean;
  labelledBy: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`cc-academy-section cc-academy-split${khaki ? ' cc-academy-section--khaki' : ''}`}
      aria-labelledby={labelledBy}
    >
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

export default function AcademyDiscoveryPage() {
  const location = useLocation();
  const audience = academyAudienceFromPath(location.pathname);
  const seo = audience ? ACADEMY_SEO[audience] : ACADEMY_SEO.overview;

  useEditorialStickyRoot();
  useEditorialStickyOffset();

  useEffect(() => {
    if (audience !== 'programs' || location.hash !== '#pilot') return undefined;
    const timeoutId = window.setTimeout(() => {
      const target = document.getElementById('pilot');
      if (!target) return;
      const top = target.getBoundingClientRect().top + window.scrollY - 120;
      window.scrollTo({ top, behavior: 'smooth' });
    }, 150);
    return () => window.clearTimeout(timeoutId);
  }, [audience, location.hash]);

  if (!audience) {
    return <PublicDocumentRedirect to={ACADEMY_PATH} />;
  }

  if (audience === 'overview' && location.hash) {
    const destination = ACADEMY_HASH_DESTINATIONS[location.hash.replace('#', '')];
    if (destination && destination !== ACADEMY_PATH) {
      return <PublicDocumentRedirect to={destination} />;
    }
  }

  const navActiveId = audience === 'overview' ? 'discover' : audience;

  return (
    <div className="cc-brand-2027 cc-academy cc-academy-discovery min-h-screen">
      <PublicPageSeo title={seo.title} description={seo.description} path={seo.path} />
      <CourageHeader />
      <main>
        <EditorialSectionNav
          items={[...ACADEMY_NAV]}
          ariaLabel="Academy sections"
          activeId={navActiveId}
        />

        {audience === 'overview' ? (
          <>
            <AcademyDiscoverHero />
            <AcademyAudienceCards />
            <section className="cc-academy-section cc-academy-philosophy-split" aria-labelledby="academy-philosophy-heading">
              <div className="cc-academy-philosophy-split__media">
                <img
                  src={ACADEMY_PHILOSOPHY_IMAGE.src}
                  srcSet={ACADEMY_PHILOSOPHY_IMAGE.srcSet}
                  sizes="(max-width: 767px) 100vw, 46vw"
                  width={ACADEMY_PHILOSOPHY_IMAGE.width}
                  height={ACADEMY_PHILOSOPHY_IMAGE.height}
                  alt={ACADEMY_PHILOSOPHY_IMAGE.alt}
                />
              </div>
              <div className="cc-academy-philosophy-split__copy">
                <p className="cc-brand-kicker cc-brand-kicker--ink">Our Philosophy</p>
                <h2 id="academy-philosophy-heading">Different minds have extraordinary powers.</h2>
                <p className="cc-academy-lead">
                  Storytelling, creativity and emotional awareness come together through meaningful learning experiences.
                </p>
                <h3 id="academy-learning-heading">Learning through story, focus, and reflection.</h3>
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
          </>
        ) : null}

        {audience === 'families' ? (
          <AcademySplit
            khaki
            labelledBy="academy-families-heading"
            image={ACADEMY_FAMILY_IMAGE}
          >
            <p className="cc-brand-kicker cc-brand-kicker--ink">Families</p>
            <h1 id="academy-families-heading">Find your Academy experience.</h1>
            <AudiencePanel page={PARENTS_PAGE} />
            <p className="cc-academy-lead">{PARENTS_PAGE.intro}</p>
            {PARENTS_PAGE.whatsIncluded?.length ? (
              <ul className="cc-academy-included">
                {PARENTS_PAGE.whatsIncluded.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
            <div className="cc-academy-resource-links">
              <Link to={PARENTS_PAGE.primaryCta.href} className="cc-brand-btn cc-academy-btn">{PARENTS_PAGE.primaryCta.label}</Link>
              <Link to={`${COURAGE_CLUB_PATH}?type=coloring`} className="cc-brand-link cc-academy-text-link">Family learning tools</Link>
            </div>
          </AcademySplit>
        ) : null}

        {audience === 'educators' ? (
          <AcademySplit
            labelledBy="academy-educators-heading"
            image={ACADEMY_EDUCATOR_IMAGE}
          >
            <p className="cc-brand-kicker cc-brand-kicker--ink">Educators</p>
            <h1 id="academy-educators-heading">Teacher memberships and classroom resources.</h1>
            <AudiencePanel page={TEACHERS_PAGE} />
            <p className="cc-academy-lead">{TEACHERS_PAGE.intro}</p>
            <div className="cc-academy-resource-links">
              <Link to={`${COURAGE_CLUB_PATH}?type=teacher-pack`} className="cc-brand-btn cc-academy-btn">Browse printable resources</Link>
              <Link to={BMC_RESET_TOOLS_PATH} className="cc-brand-link cc-academy-text-link">B-4 reset tools</Link>
              <Link to="/training-guides" className="cc-brand-btn cc-academy-btn">View training &amp; guides</Link>
            </div>
          </AcademySplit>
        ) : null}

        {audience === 'programs' ? (
          <>
            <AcademySplit
              khaki
              labelledBy="academy-programs-heading"
              image={ACADEMY_PROGRAMS_IMAGE}
            >
              <p className="cc-brand-kicker cc-brand-kicker--ink">Programs</p>
              <h1 id="academy-programs-heading">Camps, schools, and community programs.</h1>
              <h2 className="cc-academy-subhead">Camps &amp; Community Programs</h2>
              <AudiencePanel page={CAMPS_PAGE} />
              <p className="cc-academy-lead">{CAMPS_PAGE.intro}</p>
              <h2 className="cc-academy-subhead">Schools &amp; Districts</h2>
              <AudiencePanel page={SCHOOLS_PAGE} />
              <p className="cc-academy-lead">{SCHOOLS_PAGE.intro}</p>
            </AcademySplit>
            <div id="pilot" className="cc-academy-shell cc-academy-enroll">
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
          </>
        ) : null}

        {audience === 'resources' ? (
          <section className="cc-academy-section cc-academy-resources" aria-labelledby="academy-club-heading">
            <h1 id="academy-club-heading" className="sr-only">Academy Resources</h1>
            <div className="cc-academy-resource-grid">
              <Link to={`${COURAGE_CLUB_PATH}#create`} className="cc-academy-club-card">
                <span className="cc-academy-club-card__media">
                  <img src="/downloads/thumbnails/coloring-pages/Caiden_CaidensCourage_ColoringBook.jpg" alt="" />
                </span>
                <h2>Create</h2>
                <p>Coloring pages, wallpapers, and creative activities.</p>
              </Link>
              <Link to={`${COURAGE_CLUB_PATH}#practice`} className="cc-academy-club-card">
                <span className="cc-academy-club-card__media">
                  <img src="/downloads/thumbnails/sel-worksheets/SELWorkshet_B-4Scan.jpg" alt="" />
                </span>
                <h2>Practice</h2>
                <p>SEL worksheets, B-4 Focus Tools, and reflection activities.</p>
              </Link>
              <Link to={`${COURAGE_CLUB_PATH}#play`} className="cc-academy-club-card">
                <span className="cc-academy-club-card__media">
                  <img src="/images/characters/B4_Robot_Hero.webp" alt="" />
                </span>
                <h2>Play</h2>
                <p>Guided play experiences from the Courage Club.</p>
              </Link>
            </div>
          </section>
        ) : null}
      </main>
      <CourageFooter navy />
    </div>
  );
}
