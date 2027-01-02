import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import CourageCampaignCaption from '../components/courage/CourageCampaignCaption';
import CourageCampaignImage from '../components/courage/CourageCampaignImage';
import StoreSeo from '../components/store/StoreSeo';
import OptionalContribution from '../components/store/OptionalContribution';
import {
  BOOKSTORE_KEYS,
  BUNDLE_ACTIVATION_DISCLOSURE,
  BUNDLE_CLAIM_WINDOW_NOTE,
  HARDCOVER_BUNDLE_UPGRADE_NOTE,
} from '../config/bookstoreCatalog';
import { PARENTS_PATH, STORE_CAIDEN_VALE_PATH, STORE_PATH } from '../config/courageRoutes';
import {
  STORE_CATALOG_ITEMS,
  STORE_EDITION_IMAGES,
  STORE_EDITION_KEYS,
  STORE_EDITION_LABELS,
  STORE_GALLERY_IMAGES,
  STORE_REVIEWS,
} from '../config/storeCatalog';
import { PDP_ACADEMY_IMAGE } from '../config/storeCampaigns';
import { useBookstoreCheckout } from '../hooks/useBookstoreCheckout';
import { useCourageFundCheckoutOpen } from '../hooks/useCourageFundCheckoutOpen';
import { resolveCheckoutEnvironment } from '../lib/checkoutEnvironment';
import { startCombinedContributionCheckout } from '../lib/courageFundCheckout';
import { parseCourageFundAmount } from '../lib/courageFundAmounts';
import { isCourageStorePreviewHost } from '../lib/courageStoreAccess';
import type { ResolvedBookstoreOffer } from '../lib/bookstoreOffers';
import '../styles/store-2027.css';
import '../styles/courage-fund.css';

const INTRO =
  'A cinematic full-color fantasy adventure about courage, friendship, and discovering the hero within.';

const PREVIEW_CHECKOUT_COPY = 'Purchases are disabled in this preview.';
const PRODUCTION_CHECKOUT_CLOSED_COPY = 'Checkout is temporarily unavailable. Please try again shortly.';
const CATALOG_UNAVAILABLE_COPY = 'Current prices and availability could not be confirmed. Checkout stays closed until they are available.';

function availabilityLabel(availability: string) {
  if (availability === 'in_stock') return 'In stock';
  if (availability === 'preorder') return 'Pre-order';
  if (availability === 'sold_out') return 'Sold out';
  if (availability === 'unavailable') return 'Unavailable';
  return availability.replace(/_/g, ' ');
}

function editionAvailable(offer: ResolvedBookstoreOffer | undefined) {
  return Boolean(offer && offer.availability !== 'sold_out' && offer.availability !== 'unavailable');
}

function requestedEditionKey(requested: string | null) {
  if (requested && STORE_EDITION_KEYS.includes(requested as (typeof STORE_EDITION_KEYS)[number])) {
    return requested;
  }
  return null;
}

function defaultEditionKey(byKey: Record<string, ResolvedBookstoreOffer>, requested: string | null) {
  const requestedKey = requestedEditionKey(requested);
  if (requestedKey) return requestedKey;
  if (editionAvailable(byKey[BOOKSTORE_KEYS.hardcover])) return BOOKSTORE_KEYS.hardcover;
  return STORE_EDITION_KEYS.find((key) => editionAvailable(byKey[key])) || BOOKSTORE_KEYS.hardcover;
}

function purchaseLabel(offer: ResolvedBookstoreOffer | undefined) {
  if (!offer) return 'Purchase';
  if (offer.availability === 'preorder') return 'Order Now';
  return 'Purchase';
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

function RelatedCard({
  href,
  src,
  srcSet,
  sizes,
  width,
  height,
  alt,
  hoverSrc,
  hoverCapable,
  title,
}: {
  href: string;
  src: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
  alt: string;
  hoverSrc?: string;
  hoverCapable: boolean;
  title: string;
}) {
  const [hoverReady, setHoverReady] = useState(false);
  const prepareHover = () => {
    if (hoverCapable && hoverSrc) setHoverReady(true);
  };

  return (
    <Link to={href} className="cc-brand-product" onMouseEnter={prepareHover} onFocus={prepareHover}>
      <div className="cc-brand-product__media">
        <img
          className="cc-brand-product__image"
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
            className="cc-brand-product__image cc-brand-product__image--hover cc-brand-product__image--framed"
            src={hoverSrc}
            alt=""
            aria-hidden="true"
            decoding="async"
          />
        ) : null}
      </div>
      <h3>{title}</h3>
    </Link>
  );
}

function includedItems(offer: ResolvedBookstoreOffer | undefined) {
  if (!offer) return [];
  if (offer.key === BOOKSTORE_KEYS.paperback || offer.key === BOOKSTORE_KEYS.hardcover) {
    return [...offer.details, 'Academy membership sold separately'];
  }
  return offer.details;
}

export default function StoreProductPage() {
  const [params, setParams] = useSearchParams();
  const {
    products,
    byKey,
    loading,
    error,
    liveCheckoutOpen,
    startCheckout,
  } = useBookstoreCheckout();
  const requested = params.get('edition');
  const [editionKey, setEditionKey] = useState(() => defaultEditionKey(byKey, requested));
  const [gallerySrc, setGallerySrc] = useState<string | null>(null);
  const [contributionCents, setContributionCents] = useState(0);
  const [contributionCustomMode, setContributionCustomMode] = useState(false);
  const [contributionCustomValue, setContributionCustomValue] = useState('');
  const [contributionPending, setContributionPending] = useState(false);
  const [contributionMessage, setContributionMessage] = useState<string | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const userChoseEdition = useRef(false);
  const previewHost = isCourageStorePreviewHost();
  const hoverCapable = useHoverCapable();
  const testCheckoutOpen = resolveCheckoutEnvironment().allowVerifiedTestCheckout;
  const fundCheckoutOpen = useCourageFundCheckoutOpen();

  useEffect(() => {
    if (requestedEditionKey(requested)) {
      setEditionKey(requested as string);
      setGallerySrc(null);
      return;
    }
    if (userChoseEdition.current || loading) return;
    setEditionKey(defaultEditionKey(byKey, null));
  }, [requested, byKey, loading]);

  useEffect(() => {
    if (requestedEditionKey(requested) || window.location.hash === '#purchase') {
      document.getElementById('purchase')?.scrollIntoView?.({ block: 'start' });
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [requested]);

  const selected = byKey[editionKey];
  const editionImage = STORE_EDITION_IMAGES[editionKey] || STORE_GALLERY_IMAGES[0];
  const galleryImage = STORE_GALLERY_IMAGES.find((image) => image.src === gallerySrc);
  const hero = galleryImage || editionImage;
  const bundle = editionKey === BOOKSTORE_KEYS.adventureBundle || editionKey === BOOKSTORE_KEYS.paperbackBundle;
  const hardcoverBundle = editionKey === BOOKSTORE_KEYS.adventureBundle;
  const thumbnails = [
    editionImage,
    ...STORE_GALLERY_IMAGES.filter((image) => image.src !== editionImage.src),
  ];
  const liveOffersReady = !loading && !error && STORE_EDITION_KEYS.every((key) => Boolean(products[key]));

  const jsonLd = useMemo(() => {
    const product = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Caiden Vale and the Focus Flame',
      description: INTRO,
      image: `https://caidenscourage.com${editionImage.src}`,
      brand: { '@type': 'Brand', name: "Caiden's Courage" },
    };
    if (!liveOffersReady) return product;
    return {
      ...product,
      offers: STORE_EDITION_KEYS.map((key) => byKey[key]).filter(Boolean).map((offer) => ({
        '@type': 'Offer',
        name: STORE_EDITION_LABELS[offer.key] || offer.title,
        priceCurrency: 'USD',
        price: offer.priceCents != null ? (offer.priceCents / 100).toFixed(2) : undefined,
        availability:
          offer.availability === 'in_stock'
            ? 'https://schema.org/InStock'
            : offer.availability === 'preorder'
              ? 'https://schema.org/PreOrder'
              : 'https://schema.org/OutOfStock',
        url: `https://caidenscourage.com${STORE_CAIDEN_VALE_PATH}?edition=${offer.key}`,
      })),
    };
  }, [byKey, editionImage.src, liveOffersReady]);

  const chooseEdition = (key: string) => {
    userChoseEdition.current = true;
    setEditionKey(key);
    setGallerySrc(null);
    setParams({ edition: key }, { replace: true });
  };

  const soldOut = selected?.availability === 'sold_out' || selected?.availability === 'unavailable';
  const customContribution = parseCourageFundAmount(contributionCustomValue);
  const selectedContributionCents = !fundCheckoutOpen
    ? 0
    : contributionCustomMode
      ? (customContribution.ok ? customContribution.cents : 0)
      : contributionCents;
  const contributionReady = !contributionCustomMode || customContribution.ok;
  const combinedCheckout = selectedContributionCents > 0;
  const purchaseDisabled = loading
    || !selected
    || soldOut
    || contributionPending
    || !contributionReady
    || (combinedCheckout ? !testCheckoutOpen || selected.priceCents == null || recipientName.trim().length < 2 : !selected.canCheckout);

  const beginCheckout = async () => {
    if (!selected || purchaseDisabled) return;
    setContributionMessage(null);
    if (!combinedCheckout) {
      startCheckout(selected);
      return;
    }
    setContributionPending(true);
    const result = await startCombinedContributionCheckout(selected.key, selectedContributionCents, recipientName.trim());
    if (!result.ok) setContributionMessage(result.message);
    setContributionPending(false);
  };

  return (
    <div className="cc-brand-2027 cc-store min-h-screen">
      <StoreSeo
        title="Caiden Vale and the Focus Flame | Caiden's Courage"
        description="Hardcover, paperback, and bundle editions of Caiden Vale and the Focus Flame."
        path={STORE_CAIDEN_VALE_PATH}
        image={editionImage.src}
        jsonLd={jsonLd}
      />
      <CourageHeader />
      <main>
        <div className="cc-store__inner">
          <div className="cc-store-pdp" id="purchase">
            <div>
              <div className="cc-store-pdp__photo">
                <img src={hero.src} alt={hero.alt} />
              </div>
              <div className="cc-store-pdp__thumbs" aria-label="Product gallery">
                {thumbnails.map((image) => {
                  const active = gallerySrc ? gallerySrc === image.src : image.src === editionImage.src;
                  return (
                    <button
                      key={image.src}
                      type="button"
                      className="cc-store-pdp__thumb"
                      aria-pressed={active}
                      aria-label={`View ${image.alt}`}
                      onClick={() => {
                        setGallerySrc(image.src === editionImage.src ? null : image.src);
                      }}
                    >
                      <img src={image.src} alt="" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="cc-store-pdp__copy">
              <p className="cc-store__kicker">The Courage Collection</p>
              <h1 className="cc-store__title">Caiden Vale and the Focus Flame</h1>
              {selected?.priceLabel ? <p className="cc-store-pdp__price">{selected.priceLabel}</p> : null}
              <p className="cc-store-pdp__intro">{INTRO}</p>

              {error ? <p className="cc-store-status">{CATALOG_UNAVAILABLE_COPY}</p> : null}

              <div
                className="cc-store-editions"
                role="radiogroup"
                aria-label="Edition"
                onKeyDown={(event) => {
                  if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) return;
                  const target = event.target as HTMLElement;
                  if (target.getAttribute('role') !== 'radio') return;
                  event.preventDefault();
                  const group = event.currentTarget;
                  const index = STORE_EDITION_KEYS.indexOf(editionKey as (typeof STORE_EDITION_KEYS)[number]);
                  if (index < 0) return;
                  const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
                  const next = STORE_EDITION_KEYS[(index + (forward ? 1 : STORE_EDITION_KEYS.length - 1)) % STORE_EDITION_KEYS.length];
                  chooseEdition(next);
                  window.requestAnimationFrame(() => {
                    group.querySelector<HTMLButtonElement>(`[data-choice="${next}"]`)?.focus();
                  });
                }}
              >
                {STORE_EDITION_KEYS.map((key) => {
                  const offer = byKey[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      className="cc-store-edition"
                      aria-checked={editionKey === key}
                      data-choice={key}
                      tabIndex={editionKey === key ? 0 : -1}
                      onClick={() => chooseEdition(key)}
                    >
                      <span>
                        {STORE_EDITION_LABELS[key]}
                        {key === BOOKSTORE_KEYS.adventureBundle ? <small>Premium upgrade</small> : null}
                      </span>
                      <span>{offer?.priceLabel || ''}</span>
                    </button>
                  );
                })}
              </div>

              {selected ? (
                <p className="cc-store-availability">{availabilityLabel(selected.availability)}</p>
              ) : null}

              {hardcoverBundle ? <p className="cc-store-note">{HARDCOVER_BUNDLE_UPGRADE_NOTE}</p> : null}
              {bundle ? <p className="cc-store-note">{BUNDLE_CLAIM_WINDOW_NOTE}</p> : null}
              {bundle ? <p className="cc-store-note">{BUNDLE_ACTIVATION_DISCLOSURE}</p> : null}

              {fundCheckoutOpen ? (
                <OptionalContribution
                  productTitle={selected?.title || 'Caiden Vale and the Focus Flame'}
                  productPriceCents={selected?.priceCents ?? null}
                  productPriceLabel={selected?.priceLabel ?? null}
                  contributionCents={selectedContributionCents}
                  customValue={contributionCustomValue}
                  customMode={contributionCustomMode}
                  onSelect={(cents) => {
                    setContributionCustomMode(false);
                    setContributionCustomValue('');
                    setContributionCents(cents);
                    setContributionMessage(null);
                  }}
                  onCustomMode={() => {
                    setContributionCustomMode(true);
                    setContributionCents(0);
                    setContributionMessage(null);
                  }}
                  onCustomValue={(value) => {
                    setContributionCustomMode(true);
                    setContributionCustomValue(value);
                    setContributionMessage(null);
                  }}
                  recipientName={recipientName}
                  onRecipientName={setRecipientName}
                />
              ) : null}

              <button
                type="button"
                className="cc-store-cta"
                disabled={purchaseDisabled}
                onClick={() => void beginCheckout()}
              >
                {contributionPending ? 'Starting checkout…' : purchaseLabel(selected)}
              </button>
              {previewHost && !liveCheckoutOpen && !error && !combinedCheckout ? (
                <p className="cc-store-status">{PREVIEW_CHECKOUT_COPY}</p>
              ) : null}
              {previewHost && combinedCheckout && testCheckoutOpen ? (
                <p className="cc-store-status">Contribution checkout stays in isolated test mode.</p>
              ) : null}
              {!previewHost && !loading && selected && !selected.canCheckout && !soldOut && !combinedCheckout ? (
                <p className="cc-store-status">{PRODUCTION_CHECKOUT_CLOSED_COPY}</p>
              ) : null}
              {combinedCheckout && !testCheckoutOpen ? (
                <p className="cc-store-status">Combined contribution checkout stays closed in this environment.</p>
              ) : null}
              {contributionMessage ? <p className="cc-store-status">{contributionMessage}</p> : null}

              <div className="cc-store-accordion">
                <details>
                  <summary>Product Details</summary>
                  {selected?.description ? <p>{selected.description}</p> : null}
                  <p>Ages 8–12. Full-color graphic novel. 132 pages.</p>
                  <p>
                    Caiden never expected to discover a hidden world filled with dragons, ancient guardians, and the mysterious Focus Flame.
                  </p>
                </details>
                <details>
                  <summary>What&apos;s Included</summary>
                  <ul>
                    {includedItems(selected).map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </details>
                <details>
                  <summary>Academy Access</summary>
                  <p>B-4 and Focus Flame Academy give kids games, activities, and guided practice.</p>
                  {bundle ? (
                    <p>
                      {BUNDLE_CLAIM_WINDOW_NOTE}{' '}
                      <Link className="cc-store-textlink" to={PARENTS_PATH}>Focus Flame Academy for families</Link>
                    </p>
                  ) : (
                    <p>
                      Academy membership is sold separately.{' '}
                      <Link className="cc-store-textlink" to={PARENTS_PATH}>Focus Flame Academy for families</Link>
                    </p>
                  )}
                </details>
                <details>
                  <summary>Shipping &amp; Returns</summary>
                  <p>Shipping is added at checkout.</p>
                  <p>Pre-orders are subject to fulfillment timelines that we will communicate at the time of purchase.</p>
                  <p>
                    All sales are final unless otherwise stated, or as required by law. Refunds, if applicable, will be
                    processed according to our refund policy (contact us for details), as noted in the{' '}
                    <Link className="cc-store-textlink" to="/terms">Terms of Service</Link>.
                  </p>
                </details>
              </div>
            </div>
          </div>
        </div>

        <section className="cc-brand-academy cc-store-academy-campaign" aria-labelledby="store-academy-heading">
          <CourageCampaignImage
            className="cc-brand-natural-image"
            {...PDP_ACADEMY_IMAGE}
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
            support="Inspired by a real kid learning to find his focus."
            actions={
              <Link to={PARENTS_PATH} className="cc-brand-btn cc-brand-btn--solid">
                Discover the Academy
              </Link>
            }
          />
        </section>

        <div className="cc-store__inner">
          <section className="cc-store-reviews" aria-labelledby="store-reviews-heading">
            <h2 id="store-reviews-heading">What Families Are Saying</h2>
            <div className="cc-store-reviews__grid">
              {STORE_REVIEWS.map((review) => (
                <blockquote key={review.attribution} className="cc-store-review">
                  <p>{review.quote}</p>
                  <footer>{review.attribution}</footer>
                </blockquote>
              ))}
            </div>
          </section>
        </div>

        <section className="cc-brand-collection cc-store-related" aria-labelledby="store-related-heading">
          <div className="cc-brand-retail">
            <h2 id="store-related-heading" className="cc-brand-section__heading">More from the collection</h2>
            <div className="cc-brand-grid">
              {STORE_CATALOG_ITEMS.filter((item) => item.productKey !== editionKey).map((item) => (
                <RelatedCard
                  key={item.id}
                  href={item.kind === 'edition' ? `${item.href}#purchase` : item.href}
                  src={item.imageSrc}
                  srcSet={item.imageSrcSet}
                  sizes={item.imageSizes}
                  width={item.imageWidth}
                  height={item.imageHeight}
                  alt={item.imageAlt}
                  hoverSrc={item.hoverSrc}
                  hoverCapable={hoverCapable}
                  title={item.title}
                />
              ))}
            </div>
            <p className="cc-store-note">
              <Link className="cc-store-textlink" to={STORE_PATH}>Back to the store</Link>
            </p>
          </div>
        </section>
      </main>
      <CourageFooter navy />
    </div>
  );
}
