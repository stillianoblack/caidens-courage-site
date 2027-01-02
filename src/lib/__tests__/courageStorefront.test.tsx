import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PilotAccessProvider } from '../../components/courage/PilotAccessProvider';
import BookstoreOffers from '../../components/bookstore/BookstoreOffers';
import CourageStoreGate from '../../components/store/CourageStoreGate';
import { BOOKSTORE_KEYS, VERIFIED_HARDCOVER_PAYMENT_LINK } from '../../config/bookstoreCatalog';
import { STORE_CATALOG_ITEMS, STORE_EDITION_KEYS, STORE_REVIEWS } from '../../config/storeCatalog';
import { PDP_ACADEMY_IMAGE } from '../../config/storeCampaigns';
import { STORE_ACADEMY_IMAGE, STORE_APPAREL_IMAGE, STORE_BANNER_IMAGE } from '../../config/storeCampaigns';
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

    const storeNav = screen.getByRole('navigation', { name: 'Store sections' });
    expect(within(storeNav).getByRole('link', { name: 'Essentials' })).toHaveAttribute('href', '#essentials');
    expect(within(storeNav).getByRole('link', { name: 'Complimentary' })).toHaveAttribute('href', '#complimentary');
    expect(within(storeNav).getByRole('link', { name: 'Support' })).toHaveAttribute('href', '/support');
    expect(within(storeNav).queryByRole('link', { name: 'Store' })).not.toBeInTheDocument();

    const banner = screen.getByRole('region', { name: 'The Courage Shop.' });
    expect(within(banner).getByRole('heading', { level: 1, name: 'The Courage Shop.' })).toBeInTheDocument();
    expect(within(banner).getByText("Caiden's Courage")).toBeInTheDocument();
    expect(within(banner).getByText('A little courage goes a long way.')).toBeInTheDocument();
    expect(within(banner).getByAltText(STORE_BANNER_IMAGE.alt)).toHaveAttribute('src', STORE_BANNER_IMAGE.src);
    expect(within(banner).queryByRole('link')).not.toBeInTheDocument();

    const publishing = screen.getByRole('region', { name: 'The Essentials' });
    const cards = within(publishing).getAllByRole('link');
    expect(screen.queryByRole('heading', { name: 'Publishing' })).not.toBeInTheDocument();
    ['Apparel', 'Collectibles'].forEach((label) => {
      expect(screen.queryByRole('heading', { name: label })).not.toBeInTheDocument();
    });
    expect(cards.map((card) => [card.querySelector('h3')?.textContent, card.getAttribute('href')])).toEqual([
      ['Hardcover', '/store/caiden-vale?edition=hardcover'],
      ['Hardcover Bundle', '/store/caiden-vale?edition=courage_adventure_bundle'],
      ['Paperback', '/store/caiden-vale?edition=paperback'],
      ['Paperback Bundle', '/store/caiden-vale?edition=courage_adventure_paperback_bundle'],
    ]);
    expect(screen.getByRole('link', { name: /Hardcover Caiden Vale and the Focus Flame resting on a leather chair/ })).toHaveAttribute(
      'href',
      '/store/caiden-vale?edition=hardcover',
    );
    expect(screen.getByText('$49.99 · Pre-order')).toBeInTheDocument();

    const complimentary = screen.getByRole('region', { name: 'Complimentary Resources' });
    expect(within(complimentary).getByRole('link', { name: /Coloring Pages/ })).toHaveAttribute('href', '/courage-club/coloring-pages');
    expect(within(complimentary).getByRole('link', { name: /SEL Worksheets/ })).toHaveAttribute('href', '/courage-club?type=worksheet');
    expect(within(complimentary).getByRole('link', { name: /Digital Wallpapers/ })).toHaveAttribute('href', '/courage-club?type=wallpaper');
    expect(within(complimentary).getByRole('link', { name: /B-4 Focus Tools/ })).toHaveAttribute('href', '/brave-mind-club/reset-tools');
    expect(within(complimentary).getByRole('link', { name: 'View All' })).toHaveAttribute('href', '/courage-club');
    expect(within(complimentary).getAllByText('Complimentary')).toHaveLength(4);
    expect(within(complimentary).getByAltText('Complimentary coloring pages')).toHaveAttribute(
      'src',
      '/images/caidenscourage/store%20thumbnails/coloringpage_complimentary_800.webp',
    );
    expect(within(complimentary).getByAltText('Complimentary SEL worksheets')).toHaveAttribute(
      'src',
      '/images/caidenscourage/store%20thumbnails/selworksheet_complimentary_800.webp',
    );
    expect(within(complimentary).getByAltText('Complimentary digital wallpapers')).toHaveAttribute(
      'src',
      '/images/caidenscourage/store%20thumbnails/wallpaper_complimentary_800.webp',
    );
    expect(within(complimentary).getByAltText('Complimentary B-4 Focus Tools')).toHaveAttribute(
      'src',
      '/images/caidenscourage/store%20thumbnails/b_4_complimentary_800.webp',
    );
    expect(document.getElementById('essentials')).toBe(publishing);
    expect(document.getElementById('complimentary')).toBe(complimentary);

    const academy = screen.getByRole('region', { name: /Different minds have\s+extraordinary powers\./ });
    expect(within(academy).getByText('Focus Flame Academy')).toBeInTheDocument();
    expect(within(academy).getByAltText(STORE_ACADEMY_IMAGE.alt)).toHaveAttribute('src', STORE_ACADEMY_IMAGE.src);
    expect(within(academy).getByRole('link', { name: 'Discover the Academy' })).toHaveAttribute('href', '/parents');
    const purpose = screen.getByRole('region', { name: 'Every extraordinary mind deserves to be understood.' });
    expect(within(purpose).getByText('The Purpose Behind Courage')).toBeInTheDocument();
    expect(within(purpose).getByText(/the very things that made him different/)).toBeInTheDocument();
    expect(within(purpose).getByText('Tarus D. Stills')).toBeInTheDocument();
    expect(within(purpose).getByRole('link', { name: 'Support the Courage Mission' })).toHaveAttribute('href', '/support');
    const membership = screen.getByRole('region', { name: 'Focus Flame Academy.' });
    expect(within(membership).getByText('A world of stories, games and guided adventures for extraordinary minds.')).toBeInTheDocument();
    expect(within(membership).getByRole('link', { name: 'Explore Membership' })).toHaveAttribute('href', '/parents');
    expect(within(membership).getByRole('link', { name: 'For Schools & Educators' })).toHaveAttribute('href', '/schools');
    expect(screen.queryByText('Educational experience')).not.toBeInTheDocument();
    expect(screen.queryByText('Digital Edition')).not.toBeInTheDocument();
    expect(STORE_CATALOG_ITEMS.some((item) => item.productKey === BOOKSTORE_KEYS.digitalEdition)).toBe(false);
    expect(STORE_EDITION_KEYS).not.toContain(BOOKSTORE_KEYS.digitalEdition);
  });

  test('loads complimentary hover images inside the same media container', () => {
    liveCatalog();
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      renderStore(<StorePage />);
      const complimentary = screen.getByRole('region', { name: 'Complimentary Resources' });
      const cards = within(complimentary).getAllByRole('link').filter((card) => card.querySelector('h3'));
      const expected = [
        [
          '/images/caidenscourage/store%20thumbnails/coloringpage_complimentary_800.webp',
          '/images/caidenscourage/store%20thumbnails/coloringpage_complimentary_hover_800.webp',
        ],
        [
          '/images/caidenscourage/store%20thumbnails/selworksheet_complimentary_800.webp',
          '/images/caidenscourage/store%20thumbnails/selworksheet_complimentary_hover_800.webp',
        ],
        [
          '/images/caidenscourage/store%20thumbnails/wallpaper_complimentary_800.webp',
          '/images/caidenscourage/store%20thumbnails/wallpaper_complimentary_hover_800.webp',
        ],
        [
          '/images/caidenscourage/store%20thumbnails/b_4_complimentary_800.webp',
          '/images/caidenscourage/store%20thumbnails/b_4_complimentary_hover_800.webp',
        ],
      ];
      cards.forEach((card, index) => {
        const media = card.querySelector('.cc-brand-product__media') as HTMLElement;
        expect(media.querySelectorAll('img')).toHaveLength(1);
        fireEvent.mouseEnter(card);
        expect(Array.from(media.querySelectorAll('img')).map((img) => img.getAttribute('src'))).toEqual(expected[index]);
        expect(media.querySelector('.cc-brand-product__image--framed')).toBeNull();
      });
    } finally {
      window.matchMedia = original;
    }
  });

  test('loads each edition hover image inside the same media container', () => {
    liveCatalog();
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      renderStore(<StorePage />);
      const cards = within(screen.getByRole('region', { name: 'The Essentials' })).getAllByRole('link');
      const editions = STORE_CATALOG_ITEMS.filter((item) => item.category === 'publishing');
      cards.forEach((card, index) => {
        const media = card.querySelector('.cc-brand-product__media') as HTMLElement;
        expect(media.querySelectorAll('img')).toHaveLength(1);
        fireEvent.mouseEnter(card);
        expect(Array.from(media.querySelectorAll('img')).map((img) => img.getAttribute('src'))).toEqual([
          editions[index].imageSrc,
          editions[index].hoverSrc,
        ]);
      });
    } finally {
      window.matchMedia = original;
    }
  });

  test('shows the apparel campaign only on request in previews, with nothing to buy', () => {
    liveCatalog();
    const { unmount } = renderStore(<StorePage />, '/store');
    expect(screen.queryByRole('heading', { name: 'Wear Your Courage.' })).not.toBeInTheDocument();
    unmount();

    const preview = renderStore(<StorePage />, '/store?apparel=preview');
    const apparel = screen.getByRole('region', { name: 'Wear Your Courage.' });
    expect(within(apparel).getByText('Coming Soon')).toBeInTheDocument();
    expect(within(apparel).getByAltText(STORE_APPAREL_IMAGE.alt)).toHaveAttribute('src', STORE_APPAREL_IMAGE.src);
    expect(apparel.querySelector('a, button')).toBeNull();
    preview.unmount();

    mockPreviewHost.mockReturnValue(false);
    renderStore(<StorePage />, '/store?apparel=preview');
    expect(screen.queryByRole('heading', { name: 'Wear Your Courage.' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Every extraordinary mind deserves to be understood.' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore Membership' })).toHaveAttribute('href', '/parents');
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

  test('presents the Academy campaign and keeps Academy details in the accordion', () => {
    liveCatalog();
    renderStore(<StoreProductPage />, '/store/caiden-vale');

    const academy = screen.getByRole('region', { name: /Different minds have\s+extraordinary powers\./ });
    expect(within(academy).getByText('Focus Flame Academy')).toBeInTheDocument();
    expect(within(academy).getByText('Inspired by a real kid learning to find his focus.')).toBeInTheDocument();
    expect(within(academy).getByAltText(PDP_ACADEMY_IMAGE.alt)).toHaveAttribute('src', PDP_ACADEMY_IMAGE.src);
    expect(within(academy).getByRole('link', { name: 'Discover the Academy' })).toHaveAttribute('href', '/parents');
    expect(screen.queryByRole('heading', { level: 2, name: 'Focus Flame Academy' })).not.toBeInTheDocument();

    const access = screen.getByText('Academy Access').closest('details') as HTMLElement;
    expect(within(access).getByText(/B-4 and Focus Flame Academy give kids games/)).toBeInTheDocument();
    expect(within(access).getByText(/Academy membership is sold separately/)).toBeInTheDocument();
  });

  test('lists the other editions and Academy under More from the collection', () => {
    liveCatalog();
    renderStore(<StoreProductPage />, '/store/caiden-vale?edition=paperback');

    const related = screen.getByRole('region', { name: 'More from the collection' });
    expect(within(related).getAllByRole('link').filter((link) => link.querySelector('h3')).map((link) => [link.querySelector('h3')?.textContent, link.getAttribute('href')])).toEqual([
      ['Hardcover', '/store/caiden-vale?edition=hardcover#purchase'],
      ['Hardcover Bundle', '/store/caiden-vale?edition=courage_adventure_bundle#purchase'],
      ['Paperback Bundle', '/store/caiden-vale?edition=courage_adventure_paperback_bundle#purchase'],
      ['Focus Flame Academy', '/parents'],
    ]);
    expect(screen.getByRole('link', { name: 'Back to the store' })).toHaveAttribute('href', '/store');
    STORE_REVIEWS.forEach((review) => {
      expect(screen.getByText(review.quote)).toBeInTheDocument();
      expect(screen.getByText(review.attribution)).toBeInTheDocument();
    });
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
