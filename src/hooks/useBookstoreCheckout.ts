import { useCallback, useMemo, useState } from 'react';
import { BOOKSTORE_PRODUCTS } from '../config/bookstoreCatalog';
import { productLinks } from '../config/externalLinks';
import { useBookstoreProducts } from './useBookstoreProducts';
import { paymentLinkCheckoutAllowed } from '../lib/checkoutEnvironment';
import { resolveBookstoreOffer, type ResolvedBookstoreOffer } from '../lib/bookstoreOffers';
import { startBookstoreCheckout, startDigitalBookstoreCheckout } from '../lib/bookstoreCheckout';
import type { CommerceProduct } from '../types/commerce';

export type BookstoreCheckoutState = {
  products: Record<string, CommerceProduct>;
  loading: boolean;
  error: Error | null;
  offers: ResolvedBookstoreOffer[];
  byKey: Record<string, ResolvedBookstoreOffer>;
  liveCheckoutOpen: boolean;
  previewCheckoutClosed: boolean;
  digitalMessage: string | null;
  digitalPending: boolean;
  startCheckout: (offer: ResolvedBookstoreOffer) => void;
};

export function useBookstoreCheckout(): BookstoreCheckoutState {
  const { products, loading, error } = useBookstoreProducts();
  const [digitalMessage, setDigitalMessage] = useState<string | null>(null);
  const [digitalPending, setDigitalPending] = useState(false);
  const kindleEnvUrl = process.env.REACT_APP_KINDLE_PRODUCT_URL;
  const liveCheckoutOpen = paymentLinkCheckoutAllowed();

  const offers = useMemo(
    () =>
      BOOKSTORE_PRODUCTS.map((definition) =>
        resolveBookstoreOffer(definition, products[definition.key] ?? null, {
          paperbackFallbackLink: productLinks.paperback,
          kindleEnvUrl,
          checkoutLocked: loading,
        }),
      ),
    [products, loading, kindleEnvUrl],
  );
  const byKey = useMemo(
    () => Object.fromEntries(offers.map((offer) => [offer.key, offer])),
    [offers],
  );

  const startDigitalCheckout = useCallback(async () => {
    setDigitalMessage(null);
    setDigitalPending(true);
    try {
      const result = await startDigitalBookstoreCheckout();
      if (!result.ok) setDigitalMessage(result.message);
    } finally {
      setDigitalPending(false);
    }
  }, []);

  const startCheckout = useCallback(
    (offer: ResolvedBookstoreOffer) => {
      startBookstoreCheckout(offer, () => {
        void startDigitalCheckout();
      });
    },
    [startDigitalCheckout],
  );

  return {
    products,
    loading,
    error,
    offers,
    byKey,
    liveCheckoutOpen,
    previewCheckoutClosed: !liveCheckoutOpen,
    digitalMessage,
    digitalPending,
    startCheckout,
  };
}
