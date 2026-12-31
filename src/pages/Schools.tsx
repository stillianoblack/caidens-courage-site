import React, { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import CourageCampaignCaption from '../components/courage/CourageCampaignCaption';
import CourageCampaignImage from '../components/courage/CourageCampaignImage';
import { ACADEMY_HERO_IMAGE } from '../config/academyCampaigns';
import { SCHOOLS_PAGE } from '../config/personaPages';
import { BRAVE_MIND_CLUB_PATH, BMC_RESET_TOOLS_PATH } from '../config/courageRoutes';
import useHashScroll from '../hooks/useHashScroll';
import { trackContactFormStarted, trackContactFormSubmitted, trackCtaClick, trackSalesFunnel } from '../lib/analytics';
import '../styles/academy-2027.css';

const PILOT_IMAGE = '/images/camp-courage/stackworksheets.webp';

const PILOT_RECEIVE = [
  'Guided SEL activities for ages 7–12',
  'Printable classroom resources',
  'Facilitator support materials',
  'Flexible implementation options',
] as const;

const TEACHER_RESOURCES = [
  'Printable activities',
  'SEL discussion questions',
  'Focus reset tools',
  'Reflection prompts',
  'Facilitator guide',
] as const;

function PilotRequestForm({ idPrefix = 'schools-pilot' }: { idPrefix?: string }) {
  const navigate = useNavigate();

  return (
    <form
      className="cc-academy-form"
      onSubmit={(e) => {
        e.preventDefault();
        trackContactFormSubmitted('/schools#pilot');
        trackSalesFunnel('pilot_interest_clicked', { source_page: '/schools#pilot' });
        navigate('/contact?subject=Caiden%27s%20Courage%20for%20Schools%20Pilot');
      }}
    >
      {(['Name', 'Email', 'Organization', 'Role'] as const).map((label) => (
        <div key={label}>
          <label htmlFor={`${idPrefix}-${label.toLowerCase()}`}>{label}</label>
          <input
            id={`${idPrefix}-${label.toLowerCase()}`}
            type={label === 'Email' ? 'email' : 'text'}
            name={label.toLowerCase()}
            placeholder={label === 'Email' ? 'you@school.org' : undefined}
            onFocus={() => trackContactFormStarted('/schools#pilot')}
          />
        </div>
      ))}
      <div>
        <label htmlFor={`${idPrefix}-message`}>Message</label>
        <textarea
          id={`${idPrefix}-message`}
          name="message"
          rows={4}
          placeholder="Tell us about your school, camp, or program…"
        />
      </div>
      <button type="submit" className="cc-brand-btn cc-academy-btn">
        Request Pilot Information
      </button>
      <p className="cc-academy-form__note">
        Or email us at{' '}
        <a href="mailto:stills@caidenscourage.com">stills@caidenscourage.com</a>
      </p>
    </form>
  );
}

export default function SchoolsPage() {
  useHashScroll();
  const pricingViewedRef = useRef(false);
  const page = SCHOOLS_PAGE;

  useEffect(() => {
    document.title = page.documentTitle;
  }, [page.documentTitle]);

  useEffect(() => {
    const pricingSection = document.getElementById('pricing');
    if (!pricingSection || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (pricingViewedRef.current) return;
        if (entries.some((entry) => entry.isIntersecting)) {
          pricingViewedRef.current = true;
          trackSalesFunnel('pricing_viewed');
          observer.disconnect();
        }
      },
      { threshold: 0.35 },
    );

    observer.observe(pricingSection);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="cc-brand-2027 cc-academy min-h-screen">
      <CourageHeader />
      <main>
        <section className="cc-brand-hero cc-brand-hero--mobile-editorial cc-academy-hero" aria-labelledby="academy-hero-heading">
          <CourageCampaignImage
            className="cc-brand-hero__image"
            {...ACADEMY_HERO_IMAGE}
            sizes="100vw"
            {...{ fetchpriority: 'high' }}
            decoding="async"
          />
          <CourageCampaignCaption
            overlay
            tone="light"
            eyebrow={page.eyebrow}
            heading="Extraordinary minds belong here."
            headingAs="h1"
            headingId="academy-hero-heading"
            support={page.heroSubtitle}
            actions={
              <>
                <Link
                  to={page.primaryCta.href}
                  className="cc-brand-btn cc-brand-btn--solid"
                  onClick={() => trackCtaClick(page.primaryCta.label, page.primaryCta.href)}
                >
                  {page.primaryCta.label}
                </Link>
                <Link
                  to={page.secondaryCta.href}
                  className="cc-brand-link"
                  onClick={() => trackCtaClick(page.secondaryCta.label, page.secondaryCta.href)}
                >
                  {page.secondaryCta.label}
                </Link>
              </>
            }
          />
        </section>

        <section className="cc-academy-philosophy" aria-labelledby="academy-philosophy-heading">
          <p className="cc-brand-kicker cc-brand-kicker--ink">Focus Flame Academy</p>
          <h2 id="academy-philosophy-heading">{page.intro}</h2>
        </section>

        <section id="who-its-for" className="cc-academy-section cc-academy-section--khaki" aria-labelledby="academy-audience-heading">
          <div className="cc-academy-shell">
            <p className="cc-brand-kicker cc-brand-kicker--ink">Who it&apos;s for</p>
            <h2 id="academy-audience-heading">Built for the people who guide extraordinary minds.</h2>
            <ul className="cc-academy-audience">
              {page.whoItsFor.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </section>

        <section id="benefits" className="cc-academy-section" aria-labelledby="academy-benefits-heading">
          <div className="cc-academy-shell">
            <p className="cc-brand-kicker cc-brand-kicker--ink">Learning experience</p>
            <h2 id="academy-benefits-heading">Benefits</h2>
            <ul className="cc-academy-included">
              {page.benefits.map((benefit) => (
                <li key={benefit}>{benefit}</li>
              ))}
            </ul>
          </div>
        </section>

        <section id="whats-included" className="cc-academy-section cc-academy-section--khaki" aria-labelledby="academy-included-heading">
          <div className="cc-academy-shell">
            <p className="cc-brand-kicker cc-brand-kicker--ink">Program details</p>
            <h2 id="academy-included-heading">What&apos;s included</h2>
            <ul className="cc-academy-included">
              {page.whatsIncluded.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </section>

        <section id="pricing" className="cc-academy-section" aria-labelledby="academy-pricing-heading">
          <div className="cc-academy-shell">
            <p className="cc-brand-kicker cc-brand-kicker--ink">School and district licensing</p>
            <h2 id="academy-pricing-heading">Pricing</h2>
            <div className="cc-academy-pricing">
              {page.pricing.map((tier) => (
                <article key={tier.title} className={`cc-academy-plan${tier.featured ? ' cc-academy-plan--featured' : ''}`}>
                  <h3>{tier.title}</h3>
                  <p className="cc-academy-plan__price">{tier.price}</p>
                  {tier.includes?.length ? (
                    <ul>
                      {tier.includes.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : null}
                  {tier.cta ? (
                    <Link
                      to={tier.cta.href}
                      className="cc-brand-btn cc-academy-btn"
                      onClick={() => trackCtaClick(tier.cta!.label, tier.cta!.href)}
                    >
                      {tier.cta.label}
                    </Link>
                  ) : null}
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="cc-academy-section cc-academy-section--khaki" aria-labelledby="academy-pilot-heading">
          <div className="cc-academy-shell">
            <p className="cc-brand-kicker cc-brand-kicker--ink">School pilot</p>
            <h2 id="academy-pilot-heading">{page.howItWorksTitle}</h2>
            <div className="cc-academy-groups">
              {(page.howItWorks ?? []).map((item) => (
                <details key={item.question} className="cc-academy-detail">
                  <summary>{item.question}</summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section id="pilot" className="cc-academy-section" aria-labelledby="academy-enroll-heading">
          <div className="cc-academy-shell cc-academy-enroll">
            <div>
              <p className="cc-brand-kicker cc-brand-kicker--ink">Pilot enrollment</p>
              <h2 id="academy-enroll-heading">Now Enrolling Classroom &amp; Community Pilots</h2>
              <p className="cc-academy-lead">
                Bring Focus Flame Academy to your school, classroom, counseling group, camp, or youth program with guided
                SEL experiences and story-powered learning tools.
              </p>
              <h3>What you&apos;ll receive</h3>
              <ul className="cc-academy-included">
                {PILOT_RECEIVE.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <figure className="cc-academy-pilot-figure">
                <img
                  src={PILOT_IMAGE}
                  alt="Printable Caiden's Courage classroom SEL worksheets"
                  loading="lazy"
                  decoding="async"
                />
              </figure>
            </div>
            <PilotRequestForm />
          </div>
        </section>

        <section id="teacher-resources" className="cc-academy-section cc-academy-section--khaki" aria-labelledby="academy-resources-heading">
          <div className="cc-academy-shell">
            <p className="cc-brand-kicker cc-brand-kicker--ink">Educator resources</p>
            <h2 id="academy-resources-heading">Teacher resources and training</h2>
            <p className="cc-academy-lead">
              Ready-to-use tools for classrooms, counseling groups, and small-group facilitation.
            </p>
            <ul className="cc-academy-included">
              {TEACHER_RESOURCES.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <div className="cc-academy-resource-links">
              <Link to={`${BRAVE_MIND_CLUB_PATH}?type=teacher-pack`} className="cc-brand-btn cc-academy-btn">
                Browse printable resources
              </Link>
              <Link to="/teachers" className="cc-brand-link cc-academy-text-link">
                View Teacher Portal offer
              </Link>
              <Link to={BMC_RESET_TOOLS_PATH} className="cc-brand-link cc-academy-text-link">
                B-4 reset tools
              </Link>
            </div>
            <div id="training-guides" className="cc-academy-training">
              <h3>Training &amp; guides</h3>
              <p>Simple guidance for using Caiden&apos;s Courage tools at home and in the classroom.</p>
              <Link to="/training-guides" className="cc-brand-btn cc-academy-btn">
                View training &amp; guides
              </Link>
            </div>
          </div>
        </section>
      </main>
      <CourageFooter navy />
    </div>
  );
}
