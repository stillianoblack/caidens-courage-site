import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BOOKSTORE_KEYS, BOOKSTORE_PRODUCTS } from '../../config/bookstoreCatalog';
import { SCHOOLS_PATH, STORY_BOOKS_PATH } from '../../config/courageRoutes';
import { useBookstoreProducts } from '../../hooks/useBookstoreProducts';
import { resolveBookstoreOffer } from '../../lib/bookstoreOffers';
import { productLinks } from '../../config/externalLinks';

const COLLECTION_KEYS = [
  BOOKSTORE_KEYS.hardcover,
  BOOKSTORE_KEYS.adventureBundle,
  BOOKSTORE_KEYS.paperback,
  BOOKSTORE_KEYS.paperbackBundle,
] as const;

const HOLDING_B4_2 = '/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_2.webp';
const HOLDING_B4_1 = '/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_1.webp';

const COLLECTION_IMAGES: Record<
  string,
  { src: string; alt: string; hoverSrc?: string; framed?: boolean }
> = {
  [BOOKSTORE_KEYS.hardcover]: {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/1_bookslide_video_1.webp',
    alt: 'Hardcover Caiden Vale and the Focus Flame resting on a leather chair',
    hoverSrc: HOLDING_B4_2,
    framed: true,
  },
  [BOOKSTORE_KEYS.adventureBundle]: {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/hardbackbundle.webp',
    alt: 'Hardcover Courage bundle with the graphic novel, workbook, and character pieces',
    hoverSrc: HOLDING_B4_1,
    framed: true,
  },
  [BOOKSTORE_KEYS.paperback]: {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/2_bookslide_opened_2.webp',
    alt: 'Opened paperback graphic novel on a leather ottoman',
    hoverSrc: HOLDING_B4_2,
    framed: true,
  },
  [BOOKSTORE_KEYS.paperbackBundle]: {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/5_workbook_opened.webp',
    alt: 'Courage Companion Activity Workbook included with the paperback bundle',
    hoverSrc: HOLDING_B4_1,
    framed: true,
  },
};

const COLLECTION_TITLES: Record<string, string> = {
  [BOOKSTORE_KEYS.hardcover]: 'Hardcover',
  [BOOKSTORE_KEYS.adventureBundle]: 'Hardcover Bundle',
  [BOOKSTORE_KEYS.paperback]: 'Paperback',
  [BOOKSTORE_KEYS.paperbackBundle]: 'Paperback Bundle',
};

function availabilityLabel(availability: string) {
  if (availability === 'in_stock') return 'In stock';
  if (availability === 'preorder') return 'Pre-order';
  if (availability === 'sold_out') return 'Sold out';
  if (availability === 'coming_soon') return 'Coming soon';
  return availability.replace(/_/g, ' ');
}

function useHoverCapable() {
  const [hoverCapable, setHoverCapable] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(hover: hover) and (pointer: fine)');
    const update = () => setHoverCapable(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return hoverCapable;
}

function ProductMedia({
  src,
  alt,
  hoverSrc,
  framed,
  hoverCapable,
}: {
  src: string;
  alt: string;
  hoverSrc?: string;
  framed?: boolean;
  hoverCapable: boolean;
}) {
  const [hoverReady, setHoverReady] = useState(false);

  const prepareHover = () => {
    if (hoverCapable && hoverSrc) setHoverReady(true);
  };

  return (
    <div
      className={`cc-brand-product__media${framed ? ' cc-brand-product__media--framed' : ''}`}
      onMouseEnter={prepareHover}
      onFocus={prepareHover}
    >
      <img className="cc-brand-product__image" src={src} alt={alt} loading="lazy" decoding="async" />
      {hoverCapable && hoverReady && hoverSrc ? (
        <img
          className="cc-brand-product__image cc-brand-product__image--hover"
          src={hoverSrc}
          alt=""
          aria-hidden="true"
          decoding="async"
        />
      ) : null}
    </div>
  );
}

export default function CourageCollectionGrid() {
  const { products, loading, error } = useBookstoreProducts();
  const hoverCapable = useHoverCapable();
  const definitions = COLLECTION_KEYS.map((key) => BOOKSTORE_PRODUCTS.find((product) => product.key === key)).filter(
    (product): product is (typeof BOOKSTORE_PRODUCTS)[number] => Boolean(product),
  );

  return (
    <div className="cc-brand-grid" aria-busy={loading}>
      {definitions.map((definition) => {
        const offer = resolveBookstoreOffer(definition, products[definition.key] ?? null, {
          paperbackFallbackLink: productLinks.paperback,
          checkoutLocked: loading,
        });
        const image = COLLECTION_IMAGES[definition.key];
        const title = COLLECTION_TITLES[definition.key] || offer.title;
        const price = offer.priceLabel;
        const status = error ? availabilityLabel(definition.defaultAvailability) : availabilityLabel(offer.availability);

        return (
          <Link key={definition.key} to={STORY_BOOKS_PATH} className="cc-brand-product">
            {image ? (
              <ProductMedia
                src={image.src}
                alt={image.alt}
                hoverSrc={image.hoverSrc}
                framed={image.framed}
                hoverCapable={hoverCapable}
              />
            ) : null}
            <h3>{title}</h3>
            <p>
              {price ? price : 'Price on the store page'}
              {status ? ` · ${status}` : ''}
            </p>
          </Link>
        );
      })}

      <Link to={SCHOOLS_PATH} className="cc-brand-product">
        <ProductMedia
          src="/images/Caiden-vale-book/BookPreview_CaidenVale/focus_flame_academy.webp"
          alt="Focus Flame Academy open on a laptop in a quiet study"
          framed
          hoverCapable={hoverCapable}
        />
        <h3>Focus Flame Academy</h3>
        <p>Educational experience</p>
      </Link>
    </div>
  );
}
