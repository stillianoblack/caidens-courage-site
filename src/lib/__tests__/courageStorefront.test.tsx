import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PilotAccessProvider } from '../../components/courage/PilotAccessProvider';
import BookstoreOffers from '../../components/bookstore/BookstoreOffers';
import CourageStoreGate from '../../components/store/CourageStoreGate';
import { BOOKSTORE_KEYS, VERIFIED_HARDCOVER_PAYMENT_LINK } from '../../config/bookstoreCatalog';
import { STORE_CATALOG_ITEMS, STORE_EDITION_KEYS } from '../../config/storeCatalog';
import { startBookstoreCheckout } from '../bookstoreCheckout';
import StorePage from '../../pages/StorePage';
import StoreProductPage from '../../pages/StoreProductPage';
import type { CommerceProduct } from '../../types/commerce';
import { productLinks } from '../../config/externalLinks';

const mockCheckoutAllowed = jest.fn(() => false);
const mockStoreEnabled = jest.fn(() => true);
const mockPreviewHost = jest.fn(() => true);

const mockBookstoreProducts: { products: Record<string, CommerceProduct>; loading: boolean; error: Error | null } = {
  products: {},
  loading: false,
  error: null,
};

jest.mock('../../hooks/useBookstoreProducts', () => ({
  useBookstoreProducts: () => mockBookstoreProducts,
}));

jest.mock('../checkoutEnvironment', () => {
  const actual = jest.requireActual('../checkoutEnvironment');
  return {
    ...actual,
    paymentLinkCheckoutAllowed: () => mockCheckoutAllowed(),
  };
});

jest.mock('../courageStoreAccess', () => {
  const actual = jest.requireActual('../courageStoreAccess');
  return {
    ...actual,
    isCourageStorefrontEnabled: () => mockStoreEnabled(),
    isCourageStorePreviewHost: () => mockPreviewHost(),
  };
});

function serverProduct(overrides: Partial<CommerceProduct>): CommerceProduct {
  return {
    id: '1',
    key: 'paperback',
    title: 'Paperback Edition',
    displayPriceCents: 3000,
    currency: 'usd',
    paymentLinkUrl: productLinks.paperback,
    stripeProductId: null,
    stripePriceId: null,
    isActive: true,
    createdAt: '',
    updatedAt: '',
    catalogExtended: true,
    subtitle: null,
    description: null,
    availability: 'preorder',
    fulfillmentType: 'physical',
    sortOrder: 30,
    isFeatured: false,
    digitalSalesEnabled: false,
    kindleProductUrl: null,
    ...overrides,
  };
}

function storeTree(ui: React.ReactElement, route = '/') {
  return (
    <MemoryRouter initialEntries={[route]}>
      <PilotAccessProvider>{ui}</PilotAccessProvider>
    </MemoryRouter>
  );
}

function renderStore(ui: React.ReactElement, route = '/') {
  return render(storeTree(ui, route));
}

function liveCatalog() {
  mockBookstoreProducts.products = {
    paperback: serverProduct({ key: 'paperback', displayPriceCents: 3000, availability: 'preorder' }),
    hardcover: serverProduct({
      key: 'hardcover',
      title: 'Hardcover Edition',
      displayPriceCents: 4999,
      availability: 'preorder',
      paymentLinkUrl: null,
    }),
    courage_adventure_paperback_bundle: serverProduct({
      key: 'courage_adventure_paperback_bundle',
      displayPriceCents: 5999,
      availability: 'preorder',
      paymentLinkUrl: null,
    }),
    courage_adventure_bundle: serverProduct({
      key: 'courage_adventure_bundle',
      displayPriceCents: 7599,
      availability: 'preorder',
      paymentLinkUrl: null,
    }),
  };
}

describe('courage store host access', () => {
  test('enables the store on Courage, localhost, and previews, and not on Vale', () => {
    const actual = jest.requireActual('../courageStoreAccess') as typeof import('../courageStoreAccess');
    expect(actual.isCourageStorefrontEnabled('caidenscourage.com', false)).toBe(true);
    expect(actual.isCourageStorefrontEnabled('localhost', false)).toBe(true);
    expect(actual.isCourageStorefrontEnabled('deploy-preview-12.netlify.app', true)).toBe(true);
    expect(actual.isCourageStorefrontEnabled('caidenvale.com', true)).toBe(false);
    expect(actual.isCourageStorefrontEnabled('www.caidenvale.com', false)).toBe(false);
  });
});

describe('shared bookstore checkout', () => {
  test('keeps the Vale purchase experience on the extracted checkout path', () => {
    mockCheckoutAllowed.mockReturnValue(true);
    liveCatalog();
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);
    render(
      <MemoryRouter>
        <BookstoreOffers />
      </MemoryRouter>,
    );

    expect(screen.getByRole('radio', { name: 'Hardcover From $49.99' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Get the Hardcover Bundle' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Hardcover Edition' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pre-order Hardcover' }));
    expect(open).toHaveBeenCalledWith(VERIFIED_HARDCOVER_PAYMENT_LINK, '_blank', 'noopener,noreferrer');
    expect(screen.getByRole('radio', { name: 'Digital $15.99' })).toBeInTheDocument();
    open.mockRestore();
  });

  test('does not start checkout when the offer cannot check out', () => {
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);
    startBookstoreCheckout(
      {
        key: 'hardcover',
        title: 'Hardcover',
        priceCents: 4999,
        priceLabel: '$49.99',
        description: '',
        details: [],
        featured: false,
        availability: 'preorder',
        cta: 'Pre-order Hardcover',
        canCheckout: false,
        paymentLink: VERIFIED_HARDCOVER_PAYMENT_LINK,
        checkoutMode: 'payment_link',
        kindleProductUrl: null,
        legacy: false,
      },
      () => undefined,
    );
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });
});

describe('courage editorial store', () => {
  beforeEach(() => {
    mockCheckoutAllowed.mockReturnValue(false);
    mockStoreEnabled.mockReturnValue(true);
    mockPreviewHost.mockReturnValue(true);
    mockBookstoreProducts.products = {};
    mockBookstoreProducts.error = null;
    mockBookstoreProducts.loading = false;
  });

  test('lists live catalog editions and academy, and hides digital', () => {
    liveCatalog();
    renderStore(<StorePage />);

    expect(screen.getByRole('heading', { name: 'Store' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Hardcover Caiden Vale and the Focus Flame resting on a leather chair/ })).toHaveAttribute(
      'href',
      '/store/caiden-vale?edition=hardcover',
    );
    expect(screen.getByText('$49.99 · Pre-order')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'Focus Flame Academy' }).length).toBeGreaterThan(0);
    expect(screen.getByText('Educational experience')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Focus Flame Academy open on a laptop/ })).toHaveAttribute('href', '/parents');
    expect(screen.queryByText('Digital Edition')).not.toBeInTheDocument();
    expect(STORE_CATALOG_ITEMS.some((item) => item.productKey === BOOKSTORE_KEYS.digitalEdition)).toBe(false);
    expect(STORE_EDITION_KEYS).not.toContain(BOOKSTORE_KEYS.digitalEdition);
  });

  test('defaults the product page to hardcover and honors a card edition', () => {
    liveCatalog();
    const first = renderStore(<StoreProductPage />, '/store/caiden-vale');

    expect(screen.getByRole('heading', { name: 'Caiden Vale and the Focus Flame' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Hardcover \$49.99/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Premium upgrade')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Digital/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Order Now' })).toBeDisabled();
    expect(screen.getByText('Purchases are disabled in this preview.')).toBeInTheDocument();
    first.unmount();

    renderStore(<StoreProductPage />, '/store/caiden-vale?edition=paperback');
    expect(screen.getByRole('radio', { name: /Paperback \$30/ })).toHaveAttribute('aria-checked', 'true');
  });

  test('opens approved hardcover checkout from the editorial purchase button', () => {
    mockCheckoutAllowed.mockReturnValue(true);
    liveCatalog();
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);
    renderStore(<StoreProductPage />, '/store/caiden-vale');
    fireEvent.click(screen.getByRole('button', { name: 'Order Now' }));
    expect(open).toHaveBeenCalledWith(VERIFIED_HARDCOVER_PAYMENT_LINK, '_blank', 'noopener,noreferrer');
    open.mockRestore();
  });

  test('sends Vale hosts back to the existing bookstore path', () => {
    mockStoreEnabled.mockReturnValue(false);
    render(
      <MemoryRouter initialEntries={['/store']}>
        <Routes>
          <Route
            path="/store"
            element={(
              <CourageStoreGate>
                <div>Courage store</div>
              </CourageStoreGate>
            )}
          />
          <Route path="/story/books" element={<div>Vale bookstore</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Vale bookstore')).toBeInTheDocument();
    expect(screen.queryByText('Courage store')).not.toBeInTheDocument();
  });

  test('shows catalog fallback prices when live rows are unavailable', () => {
    mockBookstoreProducts.error = new Error('missing supabase configuration');
    renderStore(<StorePage />);
    expect(screen.getByText(/Current prices could not be confirmed/)).toBeInTheDocument();
    expect(screen.getByText('$49.99 · Pre-order')).toBeInTheDocument();
  });

  test('recomputes the default edition when hardcover becomes sold out after load', () => {
    mockBookstoreProducts.loading = true;
    mockBookstoreProducts.products = {};
    const view = renderStore(<StoreProductPage />, '/store/caiden-vale');
    expect(screen.getByRole('radio', { name: /Hardcover \$49.99/ })).toHaveAttribute('aria-checked', 'true');

    liveCatalog();
    mockBookstoreProducts.products.hardcover = serverProduct({
      key: 'hardcover',
      title: 'Hardcover Edition',
      displayPriceCents: 4999,
      availability: 'sold_out',
      paymentLinkUrl: null,
    });
    mockBookstoreProducts.loading = false;
    view.rerender(storeTree(<StoreProductPage />, '/store/caiden-vale'));

    expect(screen.getByRole('radio', { name: /Hardcover Bundle/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /Hardcover \$49.99/ })).toHaveAttribute('aria-checked', 'false');
  });

  test('uses production checkout wording when live checkout is closed outside preview', () => {
    mockPreviewHost.mockReturnValue(false);
    mockCheckoutAllowed.mockReturnValue(false);
    liveCatalog();
    renderStore(<StoreProductPage />, '/store/caiden-vale');
    expect(screen.queryByText('Purchases are disabled in this preview.')).not.toBeInTheDocument();
    expect(screen.getByText('Checkout is temporarily unavailable. Please try again shortly.')).toBeInTheDocument();
  });

  test('does not call a sold-out edition temporarily unavailable', () => {
    mockPreviewHost.mockReturnValue(false);
    mockCheckoutAllowed.mockReturnValue(true);
    liveCatalog();
    mockBookstoreProducts.products.hardcover = serverProduct({
      key: 'hardcover',
      title: 'Hardcover Edition',
      displayPriceCents: 4999,
      availability: 'sold_out',
      paymentLinkUrl: null,
    });
    renderStore(<StoreProductPage />, '/store/caiden-vale?edition=hardcover');
    expect(screen.getByText('Sold out')).toBeInTheDocument();
    expect(screen.queryByText('Checkout is temporarily unavailable. Please try again shortly.')).not.toBeInTheDocument();
  });
});

describe('store seo', () => {
  test('marks preview store pages noindex and restores the previous title', () => {
    mockPreviewHost.mockReturnValue(true);
    document.title = 'Previous title';
    const { unmount } = renderStore(<StorePage />);
    expect(document.title).toBe("Store | Caiden's Courage");
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://caidenscourage.com/store',
    );
    unmount();
    expect(document.title).toBe('Previous title');
  });

  test('emits JSON-LD offers only after live catalog rows load', () => {
    mockBookstoreProducts.products = {};
    const empty = renderStore(<StoreProductPage />, '/store/caiden-vale');
    const emptyLd = JSON.parse(document.head.querySelector('script[data-store-jsonld]')?.textContent || '{}');
    expect(emptyLd.offers).toBeUndefined();
    empty.unmount();

    liveCatalog();
    renderStore(<StoreProductPage />, '/store/caiden-vale');
    const liveLd = JSON.parse(document.head.querySelector('script[data-store-jsonld]')?.textContent || '{}');
    expect(liveLd.offers).toHaveLength(4);
    expect(liveLd.offers[0].price).toBe('49.99');
  });
});
