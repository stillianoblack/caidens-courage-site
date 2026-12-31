import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import StoreSeo from '../components/store/StoreSeo';
import { STORE_PATH } from '../config/courageRoutes';
import {
  publishedStoreCategories,
  STORE_CATALOG_ITEMS,
} from '../config/storeCatalog';
import { useBookstoreCheckout } from '../hooks/useBookstoreCheckout';
import '../styles/store-2027.css';

function availabilityLabel(availability: string) {
  if (availability === 'in_stock') return 'In stock';
  if (availability === 'preorder') return 'Pre-order';
  if (availability === 'sold_out') return 'Sold out';
  if (availability === 'unavailable') return 'Unavailable';
  return availability.replace(/_/g, ' ');
}

function StoreCardMedia({
  src,
  alt,
  hoverSrc,
}: {
  src: string;
  alt: string;
  hoverSrc?: string;
}) {
  const [hoverReady, setHoverReady] = useState(false);
  return (
    <div
      className="cc-store-card__media"
      onMouseEnter={() => hoverSrc && setHoverReady(true)}
      onFocus={() => hoverSrc && setHoverReady(true)}
    >
      <img className="cc-store-card__image" src={src} alt={alt} loading="lazy" decoding="async" />
      {hoverReady && hoverSrc ? (
        <img className="cc-store-card__image cc-store-card__image--hover" src={hoverSrc} alt="" aria-hidden="true" decoding="async" />
      ) : null}
    </div>
  );
}

export default function StorePage() {
  const { byKey, loading, error } = useBookstoreCheckout();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  return (
    <div className="cc-brand-2027 cc-store min-h-screen">
      <StoreSeo
        title="Store | Caiden's Courage"
        description="Hardcover, paperback, and bundle editions of Caiden Vale and the Focus Flame, with Focus Flame Academy as a separate offering."
        path={STORE_PATH}
      />
      <CourageHeader />
      <main>
        <header className="cc-store__hero">
          <div className="cc-store__inner">
            <p className="cc-store__kicker">The Courage Collection</p>
            <h1>Store</h1>
            <p className="cc-store__lede">
              The graphic novel and companion editions, presented with the live catalog.
            </p>
            {error ? (
              <p className="cc-store-status">
                Live catalog settings could not be loaded. Prices below use the published catalog until the live settings return.
              </p>
            ) : null}
          </div>
        </header>

        {publishedStoreCategories().map((category) => (
          <section key={category.id} className="cc-store__section" aria-labelledby={`store-${category.id}`}>
            <div className="cc-store__inner">
              <h2 id={`store-${category.id}`}>{category.label}</h2>
              <div
                className={category.id === 'academy' ? 'cc-store__grid cc-store__grid--single' : 'cc-store__grid'}
                aria-busy={loading}
              >
                {STORE_CATALOG_ITEMS.filter((item) => item.category === category.id).map((item) => {
                  const offer = item.productKey ? byKey[item.productKey] : null;
                  const price = offer?.priceLabel;
                  const status = offer ? availabilityLabel(offer.availability) : item.kind === 'academy' ? 'Educational experience' : null;
                  return (
                    <Link key={item.id} to={item.href} className="cc-store-card">
                      <StoreCardMedia src={item.imageSrc} alt={item.imageAlt} hoverSrc={item.hoverSrc} />
                      <h3>{item.title}</h3>
                      <p>
                        {item.kind === 'academy'
                          ? 'Membership is a separate offering'
                          : price
                            ? `${price}${status ? ` · ${status}` : ''}`
                            : status || 'See edition details'}
                      </p>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>
        ))}
      </main>
      <CourageFooter navy />
    </div>
  );
}
