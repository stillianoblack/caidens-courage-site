import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import StoreSeo from '../components/store/StoreSeo';
import {
  BOOKSTORE_KEYS,
  BUNDLE_ACTIVATION_DISCLOSURE,
  BUNDLE_CLAIM_WINDOW_NOTE,
  HARDCOVER_BUNDLE_UPGRADE_NOTE,
} from '../config/bookstoreCatalog';
import { PARENTS_PATH, SCHOOLS_PATH, STORE_CAIDEN_VALE_PATH, STORE_PATH } from '../config/courageRoutes';
import {
  STORE_CATALOG_ITEMS,
  STORE_EDITION_IMAGES,
  STORE_EDITION_KEYS,
  STORE_EDITION_LABELS,
  STORE_GALLERY_IMAGES,
  STORE_LIFESTYLE_IMAGE,
  STORE_REVIEWS,
} from '../config/storeCatalog';
import { useBookstoreCheckout } from '../hooks/useBookstoreCheckout';
import type { ResolvedBookstoreOffer } from '../lib/bookstoreOffers';
import '../styles/store-2027.css';

const INTRO =
  'A cinematic full-color fantasy adventure about courage, friendship, and discovering the hero within.';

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

function defaultEditionKey(byKey: Record<string, ResolvedBookstoreOffer>, requested: string | null) {
  if (requested && STORE_EDITION_KEYS.includes(requested as (typeof STORE_EDITION_KEYS)[number])) {
    return requested;
  }
  if (editionAvailable(byKey[BOOKSTORE_KEYS.hardcover])) return BOOKSTORE_KEYS.hardcover;
  return STORE_EDITION_KEYS.find((key) => editionAvailable(byKey[key])) || BOOKSTORE_KEYS.hardcover;
}

function purchaseLabel(offer: ResolvedBookstoreOffer | undefined) {
  if (!offer) return 'Purchase';
  if (offer.availability === 'preorder') return 'Order Now';
  return 'Purchase';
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
    byKey,
    loading,
    error,
    liveCheckoutOpen,
    previewCheckoutClosed,
    startCheckout,
  } = useBookstoreCheckout();
  const requested = params.get('edition');
  const [editionKey, setEditionKey] = useState(() => defaultEditionKey(byKey, requested));
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [useEditionImage, setUseEditionImage] = useState(true);

  useEffect(() => {
    if (!requested) return;
    setEditionKey(defaultEditionKey(byKey, requested));
    setUseEditionImage(true);
    setGalleryIndex(0);
  }, [requested, byKey]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  const selected = byKey[editionKey];
  const editionImage = STORE_EDITION_IMAGES[editionKey] || STORE_GALLERY_IMAGES[0];
  const galleryImage = STORE_GALLERY_IMAGES[galleryIndex] || STORE_GALLERY_IMAGES[0];
  const hero = useEditionImage ? editionImage : galleryImage;
  const bundle = editionKey === BOOKSTORE_KEYS.adventureBundle || editionKey === BOOKSTORE_KEYS.paperbackBundle;
  const hardcoverBundle = editionKey === BOOKSTORE_KEYS.adventureBundle;

  const jsonLd = useMemo(() => {
    const offers = STORE_EDITION_KEYS.map((key) => byKey[key]).filter(Boolean);
    return {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Caiden Vale and the Focus Flame',
      description: INTRO,
      image: `https://caidenscourage.com${editionImage.src}`,
      brand: { '@type': 'Brand', name: "Caiden's Courage" },
      offers: offers.map((offer) => ({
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
  }, [byKey, editionImage.src]);

  const chooseEdition = (key: string) => {
    setEditionKey(key);
    setUseEditionImage(true);
    setParams({ edition: key }, { replace: true });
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
      <main className="cc-store__inner">
        <div className="cc-store-pdp">
          <div>
            <div className="cc-store-pdp__photo">
              <img src={hero.src} alt={hero.alt} />
            </div>
            <div className="cc-store-pdp__thumbs" role="list" aria-label="Product gallery">
              {STORE_GALLERY_IMAGES.map((image, index) => (
                <button
                  key={image.src}
                  type="button"
                  className="cc-store-pdp__thumb"
                  aria-pressed={!useEditionImage && galleryIndex === index}
                  aria-label={`View ${image.alt}`}
                  onClick={() => {
                    setGalleryIndex(index);
                    setUseEditionImage(false);
                  }}
                >
                  <img src={image.src} alt="" />
                </button>
              ))}
            </div>
          </div>

          <div className="cc-store-pdp__copy">
            <p className="cc-store__kicker">The Courage Collection</p>
            <h1 className="cc-store__title">Caiden Vale and the Focus Flame</h1>
            {selected?.priceLabel ? <p className="cc-store-pdp__price">{selected.priceLabel}</p> : null}
            <p className="cc-store-pdp__intro">{INTRO}</p>

            {error ? (
              <p className="cc-store-status">
                Live catalog settings could not be loaded. Checkout stays closed until the catalog is available.
              </p>
            ) : null}
            {previewCheckoutClosed && !error ? (
              <p className="cc-store-status">Purchases are disabled in this preview.</p>
            ) : null}

            <div
              className="cc-store-editions"
              role="radiogroup"
              aria-label="Edition"
              onKeyDown={(event) => {
                if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) return;
                const target = event.target as HTMLElement;
                if (target.getAttribute('role') !== 'radio') return;
                event.preventDefault();
                const index = STORE_EDITION_KEYS.indexOf(editionKey as (typeof STORE_EDITION_KEYS)[number]);
                if (index < 0) return;
                const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
                const next = STORE_EDITION_KEYS[(index + (forward ? 1 : STORE_EDITION_KEYS.length - 1)) % STORE_EDITION_KEYS.length];
                chooseEdition(next);
                window.requestAnimationFrame(() => {
                  event.currentTarget.querySelector<HTMLButtonElement>(`[data-choice="${next}"]`)?.focus();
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

            <button
              type="button"
              className="cc-store-cta"
              disabled={!selected?.canCheckout || loading}
              onClick={() => selected && startCheckout(selected)}
            >
              {purchaseLabel(selected)}
            </button>
            {!loading && selected && !selected.canCheckout && liveCheckoutOpen ? (
              <p className="cc-store-status">Checkout is temporarily unavailable. Please try again shortly.</p>
            ) : null}

            <div className="cc-store-accordion">
              <details>
                <summary>Product Details</summary>
                <p>
                  Ages 8–12. Full-color graphic novel. 132 pages. Caiden never expected to discover a hidden world
                  filled with dragons, ancient guardians, and the mysterious Focus Flame.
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
                {bundle ? (
                  <p>
                    This bundle includes Focus Flame Academy access that starts when a parent activates it.
                    It does not start a paid membership. Academy membership remains a separate offering.{' '}
                    <Link className="cc-store-textlink" to={SCHOOLS_PATH}>Explore Focus Flame Academy</Link>
                    {' · '}
                    <Link className="cc-store-textlink" to={PARENTS_PATH}>Academy for families</Link>
                  </p>
                ) : (
                  <p>
                    Academy membership is sold separately from this edition. Bundle-included Academy access is
                    not the same as a paid membership.{' '}
                    <Link className="cc-store-textlink" to={SCHOOLS_PATH}>Explore Focus Flame Academy</Link>
                  </p>
                )}
              </details>
              <details>
                <summary>Shipping &amp; Returns</summary>
                <p>Shipping is added at checkout. Pre-orders are subject to fulfillment timelines communicated at purchase.</p>
                <p>
                  All sales are final unless otherwise stated, or as required by law. A separate published returns
                  policy is not listed on the site; refunds, if applicable, are handled by contacting us, as noted
                  in the{' '}
                  <Link className="cc-store-textlink" to="/terms">Terms of Service</Link>.
                </p>
              </details>
            </div>
          </div>
        </div>

        <figure className="cc-store-lifestyle">
          <img src={STORE_LIFESTYLE_IMAGE.src} alt={STORE_LIFESTYLE_IMAGE.alt} />
          <figcaption>Inspired by a real kid learning to find his focus.</figcaption>
        </figure>

        <section className="cc-store-academy" aria-labelledby="store-academy-heading">
          <h2 id="store-academy-heading">Focus Flame Academy</h2>
          <p>
            B-4 and Focus Flame Academy give kids games, activities, and guided practice.
            Academy membership is a separate offering. Bundle-included Academy access is not a paid membership
            and is not turned on from this page.
          </p>
          <p>
            <Link className="cc-store-textlink" to={SCHOOLS_PATH}>Explore Focus Flame Academy</Link>
          </p>
        </section>

        <section className="cc-store-reviews" aria-labelledby="store-reviews-heading">
          <h2 id="store-reviews-heading">What Families Are Saying</h2>
          {STORE_REVIEWS.map((review) => (
            <blockquote key={review.attribution} className="cc-store-review">
              <p>{review.quote}</p>
              <footer>{review.attribution}</footer>
            </blockquote>
          ))}
        </section>

        <section className="cc-store-related" aria-labelledby="store-related-heading">
          <h2 id="store-related-heading">Related</h2>
          <div className="cc-store-related__grid">
            {STORE_CATALOG_ITEMS.filter((item) => item.productKey !== editionKey).map((item) => (
              <Link key={item.id} to={item.href} className="cc-store-card">
                <div className="cc-store-card__media">
                  <img className="cc-store-card__image" src={item.imageSrc} alt={item.imageAlt} loading="lazy" />
                </div>
                <h3>{item.title}</h3>
              </Link>
            ))}
          </div>
          <p className="cc-store-note">
            <Link className="cc-store-textlink" to={STORE_PATH}>Back to the store</Link>
          </p>
        </section>
      </main>
      <CourageFooter navy />
    </div>
  );
}
