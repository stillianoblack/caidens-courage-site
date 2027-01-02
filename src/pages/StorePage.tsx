import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import CourageCampaignCaption from '../components/courage/CourageCampaignCaption';
import CourageCampaignImage from '../components/courage/CourageCampaignImage';
import EditorialSectionNav from '../components/courage/EditorialSectionNav';
import StoreSeo from '../components/store/StoreSeo';
import { STORE_PATH, SUPPORT_PATH } from '../config/courageRoutes';
import {
  STORE_ACADEMY_IMAGE,
  STORE_APPAREL_IMAGE,
  STORE_BANNER_IMAGE,
  STORE_MEMBERSHIP_IMAGE,
  showStoreApparelPreview,
  showStorePurposeQuote,
} from '../config/storeCampaigns';
import { COURAGE_CLUB_PATH, PARENTS_PATH, SCHOOLS_PATH } from '../config/courageRoutes';
import { COMPLIMENTARY_COLLECTION_CARDS } from '../config/complimentaryResources';
import { ENABLE_PUBLIC_ARCHITECTURE_PREVIEW } from '../config/publicArchitecturePreview';
import {
  publishedStoreCategories,
  STORE_CATALOG_ITEMS,
} from '../config/storeCatalog';
import { useBookstoreCheckout } from '../hooks/useBookstoreCheckout';
import { isCourageStorePreviewHost } from '../lib/courageStoreAccess';
import '../styles/store-landing.css';
import '../styles/resource-detail.css';
import '../styles/editorial-nav.css';
import '../styles/courage-fund.css';

/**
 * Storefront collection headings. Only collections with catalog items render.
 * Future collections (stickers and stationery, companion workbooks, apparel,
 * collectibles, new publishing releases) appear here once their products exist
 * in the commerce catalog.
 */
const COLLECTION_HEADINGS: Partial<Record<string, string>> = {
  publishing: 'The Essentials',
};

const STORE_NAV = [
  { id: 'essentials', label: 'Essentials', href: '#essentials' },
  { id: 'complimentary', label: 'Complimentary', href: '#complimentary' },
  { id: 'support', label: 'Support', to: SUPPORT_PATH },
] as const;

function availabilityLabel(availability: string) {
  if (availability === 'in_stock') return 'In stock';
  if (availability === 'preorder') return 'Pre-order';
  if (availability === 'sold_out') return 'Sold out';
  if (availability === 'unavailable') return 'Unavailable';
  return availability.replace(/_/g, ' ');
}

function useHoverCapable() {
  const [hoverCapable, setHoverCapable] = useState(false);

  useEffect(() => {
    const media = window.matchMedia?.('(hover: hover) and (pointer: fine)');
    if (!media) return undefined;
    const update = () => setHoverCapable(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return hoverCapable;
}

function StoreCard({
  href,
  src,
  srcSet,
  sizes,
  width,
  height,
  alt,
  hoverSrc,
  hoverSrcSet,
  hoverCapable,
  imageClassName,
  hoverImageClassName,
  framedHover = true,
  children,
}: {
  href: string;
  src: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
  alt: string;
  hoverSrc?: string;
  hoverSrcSet?: string;
  hoverCapable: boolean;
  imageClassName?: string;
  hoverImageClassName?: string;
  framedHover?: boolean;
  children: React.ReactNode;
}) {
  const [hoverReady, setHoverReady] = useState(false);
  const prepareHover = () => {
    if (hoverCapable && hoverSrc) setHoverReady(true);
  };

  return (
    <Link to={href} className="cc-brand-product" onMouseEnter={prepareHover} onFocus={prepareHover}>
      <div className="cc-brand-product__media">
        <img
          className={`cc-brand-product__image${imageClassName ? ` ${imageClassName}` : ''}`}
          src={src}
          srcSet={srcSet}
          sizes={sizes}
          width={width}
          height={height}
          alt={alt}
          loading="lazy"
          decoding="async"
        />
        {hoverCapable && hoverReady && hoverSrc ? (
          <img
            className={`cc-brand-product__image cc-brand-product__image--hover${framedHover ? ' cc-brand-product__image--framed' : ''}${hoverImageClassName ? ` ${hoverImageClassName}` : ''}`}
            src={hoverSrc}
            srcSet={hoverSrcSet}
            sizes={sizes}
            width={width}
            height={height}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
          />
        ) : null}
      </div>
      {children}
    </Link>
  );
}

export default function StorePage() {
  const { byKey, loading, error } = useBookstoreCheckout();
  const { search, hash } = useLocation();
  const hoverCapable = useHoverCapable();
  const previewHost = isCourageStorePreviewHost();
  const showApparel = showStoreApparelPreview(search, previewHost);
  const showPurposeQuote = showStorePurposeQuote(previewHost);
  const academy = STORE_CATALOG_ITEMS.find((item) => item.kind === 'academy');
  const collections = publishedStoreCategories().filter((category) => category.id !== 'academy');

  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [hash]);

  return (
    <div className="cc-brand-2027 cc-storefront min-h-screen">
      <StoreSeo
        title="Store | Caiden's Courage"
        description="The Courage Shop: hardcover, paperback, and bundle editions of Caiden Vale and the Focus Flame, with Focus Flame Academy for families."
        path={STORE_PATH}
      />
      <CourageHeader />
      <main>
        <EditorialSectionNav
          items={ENABLE_PUBLIC_ARCHITECTURE_PREVIEW ? [...STORE_NAV] : STORE_NAV.filter((item) => item.id !== 'complimentary')}
          ariaLabel="Store sections"
        />
        <section
          className="cc-brand-hero cc-brand-hero--mobile-editorial cc-storefront-banner"
          aria-labelledby="store-banner-heading"
        >
          <CourageCampaignImage
            className="cc-brand-hero__image"
            {...STORE_BANNER_IMAGE}
            sizes="100vw"
            {...{ fetchpriority: 'high' }}
            decoding="async"
          />
          <CourageCampaignCaption
            overlay
            tone="light"
            eyebrow="Caiden's Courage"
            heading="The Courage Shop."
            headingAs="h1"
            headingId="store-banner-heading"
            support="A little courage goes a long way."
          />
        </section>

        {collections.map((category) => (
          <section
            key={category.id}
            id={category.id === 'publishing' ? 'essentials' : undefined}
            className="cc-brand-collection"
            aria-labelledby={`store-${category.id}`}
          >
            <div className="cc-brand-retail">
              <h2 id={`store-${category.id}`} className="cc-brand-section__heading">{COLLECTION_HEADINGS[category.id] || category.label}</h2>
              {error ? (
                <p className="cc-storefront__status">
                  Current prices could not be confirmed. The amounts below are from the published catalog.
                </p>
              ) : null}
              <div className="cc-brand-grid" aria-busy={loading}>
                {STORE_CATALOG_ITEMS.filter((item) => item.category === category.id).map((item) => {
                  const offer = item.productKey ? byKey[item.productKey] : null;
                  const price = offer?.priceLabel;
                  const status = offer ? availabilityLabel(offer.availability) : null;
                  return (
                    <StoreCard
                      key={item.id}
                      href={item.href}
                      src={item.imageSrc}
                      srcSet={item.imageSrcSet}
                      sizes={item.imageSizes}
                      width={item.imageWidth}
                      height={item.imageHeight}
                      alt={item.imageAlt}
                      hoverSrc={item.hoverSrc}
                      hoverCapable={hoverCapable}
                    >
                      <h3>{item.title}</h3>
                      <p>
                        {price
                          ? `${price}${status ? ` · ${status}` : ''}`
                          : status || 'See edition details'}
                      </p>
                    </StoreCard>
                  );
                })}
              </div>
            </div>
          </section>
        ))}

        {ENABLE_PUBLIC_ARCHITECTURE_PREVIEW ? (
          <section id="complimentary" className="cc-brand-collection" aria-labelledby="store-complimentary">
            <div className="cc-brand-retail">
              <h2 id="store-complimentary" className="cc-brand-section__heading">Complimentary Resources</h2>
              <div className="cc-brand-grid">
                {COMPLIMENTARY_COLLECTION_CARDS.map((item) => (
                  <StoreCard
                    key={item.id}
                    href={item.href}
                    src={item.imageSrc}
                    srcSet={item.imageSrcSet}
                    sizes={item.imageSizes}
                    width={item.imageWidth}
                    height={item.imageHeight}
                    alt={item.imageAlt}
                    hoverSrc={item.hoverSrc}
                    hoverSrcSet={item.hoverSrcSet}
                    hoverCapable={hoverCapable}
                    framedHover={false}
                    imageClassName="cc-brand-product__image--complimentary"
                    hoverImageClassName="cc-brand-product__image--complimentary-hover"
                  >
                    <h3>{item.title}</h3>
                    <p>Complimentary</p>
                  </StoreCard>
                ))}
              </div>
              <Link to={COURAGE_CLUB_PATH} className="cc-brand-link cc-storefront-complimentary__all">
                View All
              </Link>
            </div>
          </section>
        ) : null}

        {academy ? (
          <section className="cc-brand-academy" aria-labelledby="store-academy-heading">
            <CourageCampaignImage
              className="cc-brand-natural-image"
              {...STORE_ACADEMY_IMAGE}
              sizes="100vw"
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
              headingId="store-academy-heading"
              actions={
                <Link to={academy.href} className="cc-brand-btn cc-brand-btn--solid">
                  Discover the Academy
                </Link>
              }
            />
          </section>
        ) : null}

        {showPurposeQuote ? (
          <section className="cc-store-purpose" aria-labelledby="store-purpose-heading">
            <p className="cc-brand-kicker cc-brand-kicker--ink">The Purpose Behind Courage</p>
            <h2 id="store-purpose-heading">Every extraordinary mind deserves to be understood.</h2>
            <blockquote>
              <p>
                “I wanted my nephew to see that the very things that made him different could also become his greatest
                strengths. Caiden's Courage grew from that belief.”
              </p>
              <footer>
                <cite>Tarus D. Stills</cite>
                <span>Creator of Caiden's Courage</span>
              </footer>
            </blockquote>
            <div className="cc-store-purpose__cta">
              <Link to={SUPPORT_PATH} className="cc-courage-fund-btn">
                Support the Courage Mission
              </Link>
            </div>
          </section>
        ) : null}

        <section className="cc-store-membership" aria-labelledby="store-membership-heading">
          <div className="cc-store-membership__media">
            <img
              src={STORE_MEMBERSHIP_IMAGE.src}
              srcSet={STORE_MEMBERSHIP_IMAGE.srcSet}
              width={STORE_MEMBERSHIP_IMAGE.width}
              height={STORE_MEMBERSHIP_IMAGE.height}
              alt={STORE_MEMBERSHIP_IMAGE.alt}
              loading="lazy"
              decoding="async"
            />
          </div>
          <div className="cc-store-membership__copy">
            <p className="cc-brand-kicker cc-brand-kicker--ink">Focus Flame Academy</p>
            <h2 id="store-membership-heading">Focus Flame Academy.</h2>
            <p>A world of stories, games and guided adventures for extraordinary minds.</p>
            <div className="cc-store-membership__actions">
              <Link to={PARENTS_PATH} className="cc-brand-btn cc-store-btn--navy">
                Explore Membership
              </Link>
              <Link to={SCHOOLS_PATH} className="cc-brand-link cc-store-membership__schools">
                For Schools &amp; Educators
              </Link>
            </div>
          </div>
        </section>

        {showApparel ? (
          <section className="cc-brand-wear" aria-labelledby="store-apparel-heading">
            <CourageCampaignImage
              className="cc-brand-natural-image"
              {...STORE_APPAREL_IMAGE}
              sizes="100vw"
              loading="lazy"
              decoding="async"
            />
            <CourageCampaignCaption
              overlay
              tone="light"
              eyebrow="Coming Soon"
              heading="Wear Your Courage."
              headingId="store-apparel-heading"
            />
          </section>
        ) : null}
      </main>
      <CourageFooter navy />
    </div>
  );
}
