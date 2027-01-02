import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BOOKSTORE_KEYS, BOOKSTORE_PRODUCTS } from '../../config/bookstoreCatalog';
import { SCHOOLS_PATH, STORE_CAIDEN_VALE_PATH } from '../../config/courageRoutes';
import { useBookstoreProducts } from '../../hooks/useBookstoreProducts';
import { resolveBookstoreOffer } from '../../lib/bookstoreOffers';
import { productLinks } from '../../config/externalLinks';
import { RETAIL_THUMBNAIL_MEDIA } from '../../config/retailThumbnails';

const COLLECTION_KEYS = [
  BOOKSTORE_KEYS.hardcover,
  BOOKSTORE_KEYS.adventureBundle,
  BOOKSTORE_KEYS.paperback,
  BOOKSTORE_KEYS.paperbackBundle,
] as const;

const CINEMATIC = '/images/Caiden-vale-book/BookPreview_CaidenVale';

const COLLECTION_IMAGES: Record<
  string,
  {
    src: string;
    srcSet: string;
    sizes: string;
    width: number;
    height: number;
    alt: string;
    hoverSrc?: string;
    framed?: boolean;
  }
> = {
  [BOOKSTORE_KEYS.hardcover]: {
    ...RETAIL_THUMBNAIL_MEDIA.hardcover,
    alt: 'Hardcover Caiden Vale and the Focus Flame resting on a leather chair',
    hoverSrc: `${CINEMATIC}/1_bookslide_video_1.webp`,
    framed: true,
  },
  [BOOKSTORE_KEYS.adventureBundle]: {
    ...RETAIL_THUMBNAIL_MEDIA.hardcoverBundle,
    alt: 'Hardcover Courage bundle with the graphic novel, workbook, and character pieces',
    hoverSrc: `${CINEMATIC}/hardbackbundle.webp`,
    framed: true,
  },
  [BOOKSTORE_KEYS.paperback]: {
    ...RETAIL_THUMBNAIL_MEDIA.paperback,
    alt: 'Opened paperback graphic novel on a leather ottoman',
    hoverSrc: `${CINEMATIC}/2_bookslide_opened_2.webp`,
    framed: true,
  },
  [BOOKSTORE_KEYS.paperbackBundle]: {
    ...RETAIL_THUMBNAIL_MEDIA.paperbackBundle,
    alt: 'Courage Companion Activity Workbook included with the paperback bundle',
    hoverSrc: `${CINEMATIC}/5_workbook_opened.webp`,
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
  srcSet,
  sizes,
  width,
  height,
  alt,
  hoverSrc,
  framed,
  hoverCapable,
}: {
  src: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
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
      className="cc-brand-product__media"
      onMouseEnter={prepareHover}
      onFocus={prepareHover}
    >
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
          className={`cc-brand-product__image cc-brand-product__image--hover${framed ? ' cc-brand-product__image--framed' : ''}`}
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
  const { search } = useLocation();
  const hoverCapable = useHoverCapable();
  const attribution = search.startsWith('?') ? `&${search.slice(1)}` : '';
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
          <Link
            key={definition.key}
            to={`${STORE_CAIDEN_VALE_PATH}?edition=${definition.key}${attribution}`}
            className="cc-brand-product"
          >
            {image ? (
              <ProductMedia
                src={image.src}
                srcSet={image.srcSet}
                sizes={image.sizes}
                width={image.width}
                height={image.height}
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
          src={RETAIL_THUMBNAIL_MEDIA.academy.src}
          srcSet={RETAIL_THUMBNAIL_MEDIA.academy.srcSet}
          sizes={RETAIL_THUMBNAIL_MEDIA.academy.sizes}
          width={RETAIL_THUMBNAIL_MEDIA.academy.width}
          height={RETAIL_THUMBNAIL_MEDIA.academy.height}
          alt="Focus Flame Academy open on a laptop in a quiet study"
          hoverSrc={`${CINEMATIC}/focus_flame_academy.webp`}
          framed
          hoverCapable={hoverCapable}
        />
        <h3>Focus Flame Academy</h3>
        <p>Educational experience</p>
      </Link>
    </div>
  );
}
