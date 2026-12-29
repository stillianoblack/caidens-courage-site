import React from 'react';
import { Link } from 'react-router-dom';
import { BOOKSTORE_KEYS, BOOKSTORE_PRODUCTS } from '../../config/bookstoreCatalog';
import { STORY_BOOKS_PATH } from '../../config/courageRoutes';
import { useBookstoreProducts } from '../../hooks/useBookstoreProducts';
import { resolveBookstoreOffer } from '../../lib/bookstoreOffers';
import { productLinks } from '../../config/externalLinks';

const COLLECTION_KEYS = [
  BOOKSTORE_KEYS.hardcover,
  BOOKSTORE_KEYS.adventureBundle,
  BOOKSTORE_KEYS.paperback,
  BOOKSTORE_KEYS.paperbackBundle,
] as const;

const COLLECTION_IMAGES: Record<string, { src: string; alt: string }> = {
  [BOOKSTORE_KEYS.hardcover]: {
    src: '/images/backgrounds/caidenvale_book_hero.webp',
    alt: 'Caiden Vale and the Focus Flame hardcover graphic novel',
  },
  [BOOKSTORE_KEYS.adventureBundle]: {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/1_bookslide_video_1.webp',
    alt: 'Hardcover Courage collection with the graphic novel',
  },
  [BOOKSTORE_KEYS.paperback]: {
    src: '/images/Caiden-vale-book/Caiden-vale-book.webp',
    alt: 'Caiden Vale and the Focus Flame paperback graphic novel',
  },
  [BOOKSTORE_KEYS.paperbackBundle]: {
    src: '/images/Caiden-vale-book/BookPreview_CaidenVale/5_workbook_opened.webp',
    alt: 'Courage Companion Activity Workbook included with the paperback bundle',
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

export default function CourageCollectionGrid() {
  const { products, loading, error } = useBookstoreProducts();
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
            <div className="cc-brand-product__media">
              {image ? (
                <img src={image.src} alt={image.alt} loading="lazy" decoding="async" />
              ) : null}
            </div>
            <h3>{title}</h3>
            <p>
              {price ? price : 'Price on the store page'}
              {status ? ` · ${status}` : ''}
            </p>
          </Link>
        );
      })}
    </div>
  );
}
