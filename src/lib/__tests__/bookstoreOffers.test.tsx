import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BookstoreOffers from '../../components/bookstore/BookstoreOffers';
import {
  AMAZON_AUTHOR_PAGE_URL,
  AMAZON_KINDLE_ASIN,
  AMAZON_KINDLE_PRODUCT_URL,
  BOOKSTORE_PRODUCTS,
  FOUNDERS_EDITION_MESSAGE,
  HARDCOVER_BUNDLE_UPGRADE_NOTE,
  BUNDLE_CLAIM_WINDOW_NOTE,
  HISTORICAL_HARDCOVER_PAYMENT_LINK,
  HISTORICAL_HARDCOVER_UNUSED_PAYMENT_LINK,
  BUNDLE_ACTIVATION_DISCLOSURE,
  VERIFIED_HARDCOVER_BUNDLE_PAYMENT_LINK,
  VERIFIED_HARDCOVER_PAYMENT_LINK,
  VERIFIED_PAPERBACK_BUNDLE_PAYMENT_LINK,
} from '../../config/bookstoreCatalog';
import { productLinks } from '../../config/externalLinks';
import { kindleAsinFromUrl, resolveBookstoreOffer } from '../bookstoreOffers';
import type { CommerceProduct } from '../../types/commerce';

const mockCheckoutAllowed = jest.fn(() => false);

const mockBookstoreProducts: { products: Record<string, CommerceProduct>; loading: boolean; error: Error | null } = {
  products: {},
  loading: false,
  error: null,
};

jest.mock('../../hooks/useBookstoreProducts', () => ({
  useBookstoreProducts: () => mockBookstoreProducts,
}));

jest.mock('../../lib/checkoutEnvironment', () => {
  const actual = jest.requireActual('../../lib/checkoutEnvironment');
  return {
    ...actual,
    paymentLinkCheckoutAllowed: () => mockCheckoutAllowed(),
    resolveCheckoutEnvironment: () => ({
      name: 'unknown',
      consistent: false,
      allowLivePaymentLinks: false,
      allowVerifiedTestCheckout: false,
    }),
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

describe('bookstore release offers', () => {
  beforeEach(() => {
    mockCheckoutAllowed.mockReturnValue(false);
    mockBookstoreProducts.products = {};
  });

  test('keeps new products closed and preserves the sold-out founders section', () => {
    const { container } = render(
      <MemoryRouter>
        <BookstoreOffers />
      </MemoryRouter>,
    );

    const foundersSummary = screen.getByText("Founder's Edition · Sold Out");
    expect(foundersSummary.tagName).toBe('SUMMARY');
    expect(foundersSummary.closest('details')).not.toHaveAttribute('open');
    for (const paragraph of FOUNDERS_EDITION_MESSAGE.split('\n\n')) {
      expect(screen.getByText(paragraph)).toBeInTheDocument();
    }
    expect(screen.queryByText('$24')).not.toBeInTheDocument();
    expect(screen.getAllByText('Purchases are disabled in this preview.')).toHaveLength(1);
    expect(screen.queryByText('Checkout is temporarily unavailable. Please try again shortly.')).not.toBeInTheDocument();
    expect(screen.queryByText('Bundle checkout is not open.')).not.toBeInTheDocument();
    expect(screen.queryByText(/Already Purchased/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Existing pre-order/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Hardcover + Companion Workbook')).not.toBeInTheDocument();
    expect(screen.queryByText('$59.00')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pre-order current hardcover bundle' })).not.toBeInTheDocument();
    expect(container.innerHTML).not.toContain(HISTORICAL_HARDCOVER_PAYMENT_LINK);
    expect(container.innerHTML).not.toContain(HISTORICAL_HARDCOVER_UNUSED_PAYMENT_LINK);
    expect(screen.getByRole('radio', { name: 'Hardcover From $49.99' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', { name: 'Get the Hardcover Bundle' })).toBeDisabled();
    expect(screen.getAllByText('$75.99').length).toBeGreaterThan(0);
    expect(screen.getByText('$49.99')).toBeInTheDocument();
    expect(screen.getByText(HARDCOVER_BUNDLE_UPGRADE_NOTE)).toBeInTheDocument();
    expect(screen.getAllByText(BUNDLE_CLAIM_WINDOW_NOTE).length).toBeGreaterThan(0);
    expect(screen.queryByText('Signed First Edition Copy')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open My Books' })).not.toBeInTheDocument();
    expect(container.innerHTML).not.toContain('buy.stripe.com');
    expect(container.innerHTML).not.toContain('checkout.stripe.com');
    expect(container.innerHTML).not.toContain('cs_test_');
    expect(container.innerHTML).not.toContain('cs_live_');

    fireEvent.click(screen.getByRole('radio', { name: 'Hardcover Edition' }));
    expect(screen.getByRole('button', { name: 'Pre-order Hardcover' })).toBeDisabled();
    expect(screen.queryByText('Product price $49.99. Shipping is added at checkout.')).not.toBeInTheDocument();
    expect(container.innerHTML).not.toContain(VERIFIED_HARDCOVER_PAYMENT_LINK);

    fireEvent.click(screen.getByRole('radio', { name: 'Paperback From $30' }));
    expect(screen.getByRole('button', { name: 'Get the Paperback Bundle' })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: /Paperback Edition/ }));
    expect(screen.getByRole('button', { name: 'Pre-order Paperback' })).toBeDisabled();
    expect(screen.getByText('Product price $30. Shipping is added at checkout.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Digital $15.99' }));
    expect(screen.getByRole('button', { name: 'Buy Digital Edition — $15.99' })).toBeDisabled();
    expect(screen.getByText('Format: EPUB')).toBeInTheDocument();

    expect(screen.queryByRole('link', { name: 'Buy on Amazon Kindle' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Visit My Amazon Author Page' })).not.toBeInTheDocument();
    expect(AMAZON_KINDLE_PRODUCT_URL).toBe('https://www.amazon.com/dp/B0HNDXXRBV');
    expect(kindleAsinFromUrl(AMAZON_KINDLE_PRODUCT_URL)).toBe(AMAZON_KINDLE_ASIN);
    expect(AMAZON_AUTHOR_PAGE_URL).toBe('https://www.amazon.com/author/tarusdstills');
    expect(AMAZON_AUTHOR_PAGE_URL).not.toBe(AMAZON_KINDLE_PRODUCT_URL);
  });

  test('opens the paperback checkout and leaves the historical bundle off the storefront', () => {
    mockCheckoutAllowed.mockReturnValue(true);
    mockBookstoreProducts.products = {
      paperback: serverProduct({ key: 'paperback', displayPriceCents: 3000, isActive: true, availability: 'preorder' }),
      hardcover: serverProduct({ key: 'hardcover', displayPriceCents: 4999, isActive: true, availability: 'preorder', paymentLinkUrl: null }),
      courage_adventure_paperback_bundle: serverProduct({
        key: 'courage_adventure_paperback_bundle',
        displayPriceCents: 5999,
        isActive: true,
        availability: 'preorder',
        paymentLinkUrl: null,
      }),
      courage_adventure_bundle: serverProduct({
        key: 'courage_adventure_bundle',
        displayPriceCents: 7599,
        isActive: true,
        availability: 'preorder',
        paymentLinkUrl: null,
      }),
    };
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);

    const { container } = render(
      <MemoryRouter>
        <BookstoreOffers />
      </MemoryRouter>,
    );

    expect(screen.queryByText('Purchases are disabled in this preview.')).not.toBeInTheDocument();
    expect(screen.queryByText('Checkout is temporarily unavailable. Please try again shortly.')).not.toBeInTheDocument();
    expect(screen.queryByText('Bundle checkout is not open.')).not.toBeInTheDocument();
    expect(screen.getByText(BUNDLE_ACTIVATION_DISCLOSURE)).toBeInTheDocument();
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, json: async () => ({}) } as Response);
    expect(screen.queryByText(/Existing pre-order/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Hardcover + Companion Workbook')).not.toBeInTheDocument();
    expect(screen.queryByText('$59.00')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pre-order current hardcover bundle' })).not.toBeInTheDocument();
    expect(container.innerHTML).not.toContain(HISTORICAL_HARDCOVER_PAYMENT_LINK);
    expect(container.innerHTML).not.toContain(HISTORICAL_HARDCOVER_UNUSED_PAYMENT_LINK);

    fireEvent.click(screen.getByRole('button', { name: 'Get the Hardcover Bundle' }));
    expect(open).toHaveBeenCalledWith(VERIFIED_HARDCOVER_BUNDLE_PAYMENT_LINK, '_blank', 'noopener,noreferrer');

    fireEvent.click(screen.getByRole('radio', { name: 'Paperback From $30' }));
    fireEvent.click(screen.getByRole('radio', { name: /Paperback Edition/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Pre-order Paperback' }));
    expect(open).toHaveBeenCalledWith(productLinks.paperback, '_blank', 'noopener,noreferrer');
    expect(open).not.toHaveBeenCalledWith(HISTORICAL_HARDCOVER_PAYMENT_LINK, '_blank', 'noopener,noreferrer');
    expect(open).not.toHaveBeenCalledWith(HISTORICAL_HARDCOVER_UNUSED_PAYMENT_LINK, '_blank', 'noopener,noreferrer');

    fireEvent.click(screen.getByRole('radio', { name: 'Hardcover From $49.99' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Hardcover Edition' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pre-order Hardcover' }));
    expect(open).toHaveBeenCalledWith(VERIFIED_HARDCOVER_PAYMENT_LINK, '_blank', 'noopener,noreferrer');
    fireEvent.click(screen.getByRole('radio', { name: "Founder's Reserve — Hardcover Bundle" }));
    expect(screen.getByRole('button', { name: 'Get the Hardcover Bundle' })).toBeEnabled();
    fireEvent.click(screen.getByRole('radio', { name: 'Digital $15.99' }));
    expect(screen.getByRole('button', { name: 'Buy Digital Edition — $15.99' })).toBeDisabled();
    expect(screen.getByText('Checkout is temporarily unavailable. Please try again shortly.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Paperback From $30' }));
    const paperbackBundleButton = screen.getByRole('button', { name: 'Get the Paperback Bundle' });
    expect(paperbackBundleButton).toBeEnabled();
    fireEvent.click(paperbackBundleButton);
    expect(open).toHaveBeenCalledWith(VERIFIED_PAPERBACK_BUNDLE_PAYMENT_LINK, '_blank', 'noopener,noreferrer');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalledWith(HISTORICAL_HARDCOVER_PAYMENT_LINK, '_blank', 'noopener,noreferrer');
    expect(open).not.toHaveBeenCalledWith(HISTORICAL_HARDCOVER_UNUSED_PAYMENT_LINK, '_blank', 'noopener,noreferrer');
    open.mockRestore();
    fetchMock.mockRestore();
  });

  test('does not attach either historical payment link to a new bundle', () => {
    const bundle = BOOKSTORE_PRODUCTS.find((product) => product.key === 'courage_adventure_bundle')!;
    process.env.REACT_APP_BOOKSTORE_BUNDLE_CHECKOUT_ENABLED = 'true';
    for (const paymentLinkUrl of [HISTORICAL_HARDCOVER_PAYMENT_LINK, HISTORICAL_HARDCOVER_UNUSED_PAYMENT_LINK]) {
      const offer = resolveBookstoreOffer(bundle, serverProduct({
        key: 'courage_adventure_bundle',
        displayPriceCents: 7599,
        currency: 'usd',
        isActive: true,
        stripePriceId: 'price_founders_reserve',
        paymentLinkVerifiedAt: '2026-10-29T00:00:00Z',
        paymentLinkUrl,
        fulfillmentType: 'bundle',
      }));
      expect(offer.canCheckout).toBe(false);
      expect(offer.paymentLink).toBeNull();
      expect(offer.paymentLink).not.toBe(paymentLinkUrl);
    }
    delete process.env.REACT_APP_BOOKSTORE_BUNDLE_CHECKOUT_ENABLED;

    const paperback = BOOKSTORE_PRODUCTS.find((product) => product.key === 'paperback')!;
    mockCheckoutAllowed.mockReturnValue(true);
    const openPaperback = resolveBookstoreOffer(paperback, serverProduct({
      key: 'paperback',
      displayPriceCents: 3000,
      currency: 'usd',
      isActive: true,
      availability: 'in_stock',
    }), {
      paperbackFallbackLink: productLinks.paperback,
    });
    expect(openPaperback.paymentLink).toBe(productLinks.paperback);
    expect(openPaperback.canCheckout).toBe(true);
    expect(resolveBookstoreOffer(paperback, null, {
      paperbackFallbackLink: productLinks.paperback,
    }).canCheckout).toBe(false);

    const digital = BOOKSTORE_PRODUCTS.find((product) => product.key === 'digital_edition')!;
    const closedDigital = resolveBookstoreOffer(digital, serverProduct({
      key: 'digital_edition',
      displayPriceCents: 1599,
      fulfillmentType: 'digital',
      digitalSalesEnabled: false,
      stripePriceId: 'price_digital',
    }));
    expect(closedDigital.canCheckout).toBe(false);

    const hardcover = BOOKSTORE_PRODUCTS.find((product) => product.key === 'hardcover')!;
    const openHardcover = resolveBookstoreOffer(hardcover, serverProduct({
      key: 'hardcover',
      displayPriceCents: 4999,
      currency: 'usd',
      isActive: true,
      availability: 'preorder',
      paymentLinkUrl: null,
    }));
    expect(openHardcover.canCheckout).toBe(true);
    expect(openHardcover.paymentLink).toBe(VERIFIED_HARDCOVER_PAYMENT_LINK);
    expect(openHardcover.priceCents).toBe(4999);
    expect(resolveBookstoreOffer(hardcover, null).canCheckout).toBe(false);

    const mismatched = resolveBookstoreOffer(hardcover, serverProduct({
      key: 'hardcover',
      displayPriceCents: 4999,
      currency: 'usd',
      isActive: true,
      paymentLinkUrl: HISTORICAL_HARDCOVER_PAYMENT_LINK,
      fulfillmentType: 'physical',
    }));
    expect(mismatched.paymentLink).toBe(VERIFIED_HARDCOVER_PAYMENT_LINK);

    const wrongPrice = resolveBookstoreOffer(hardcover, serverProduct({
      key: 'hardcover',
      displayPriceCents: 5900,
      currency: 'usd',
      isActive: true,
      fulfillmentType: 'physical',
    }));
    expect(wrongPrice.canCheckout).toBe(false);
    expect(wrongPrice.paymentLink).toBeNull();

    mockCheckoutAllowed.mockReturnValue(false);
    expect(resolveBookstoreOffer(hardcover, serverProduct({
      key: 'hardcover',
      displayPriceCents: 4999,
      currency: 'usd',
      isActive: true,
      paymentLinkUrl: null,
    })).canCheckout).toBe(false);
    expect(resolveBookstoreOffer(hardcover, serverProduct({
      key: 'hardcover',
      displayPriceCents: 4999,
      currency: 'usd',
      isActive: true,
      paymentLinkUrl: null,
    })).paymentLink).toBeNull();

    const paperbackBundle = BOOKSTORE_PRODUCTS.find((product) => product.key === 'courage_adventure_paperback_bundle')!;
    const blockedBundle = resolveBookstoreOffer(paperbackBundle, serverProduct({
      key: 'courage_adventure_paperback_bundle',
      displayPriceCents: 5999,
      currency: 'usd',
      isActive: true,
      paymentLinkUrl: HISTORICAL_HARDCOVER_PAYMENT_LINK,
      fulfillmentType: 'bundle',
    }));
    expect(blockedBundle.canCheckout).toBe(false);
    expect(blockedBundle.paymentLink).toBeNull();

    mockCheckoutAllowed.mockReturnValue(true);
    const approvedPaperbackBundle = resolveBookstoreOffer(paperbackBundle, serverProduct({
      key: 'courage_adventure_paperback_bundle',
      displayPriceCents: 5999,
      currency: 'usd',
      isActive: true,
      availability: 'preorder',
      paymentLinkUrl: HISTORICAL_HARDCOVER_PAYMENT_LINK,
      fulfillmentType: 'bundle',
    }));
    expect(approvedPaperbackBundle.canCheckout).toBe(true);
    expect(approvedPaperbackBundle.checkoutMode).toBe('payment_link');
    expect(approvedPaperbackBundle.paymentLink).toBe(VERIFIED_PAPERBACK_BUNDLE_PAYMENT_LINK);

    const inactivePaperbackBundle = resolveBookstoreOffer(paperbackBundle, serverProduct({
      key: 'courage_adventure_paperback_bundle',
      displayPriceCents: 5999,
      currency: 'usd',
      isActive: false,
      availability: 'preorder',
      paymentLinkUrl: HISTORICAL_HARDCOVER_PAYMENT_LINK,
      fulfillmentType: 'bundle',
    }));
    expect(inactivePaperbackBundle.canCheckout).toBe(false);
    expect(inactivePaperbackBundle.availability).toBe('unavailable');

    const hardcoverBundle = BOOKSTORE_PRODUCTS.find((product) => product.key === 'courage_adventure_bundle')!;
    const approvedHardcoverBundle = resolveBookstoreOffer(hardcoverBundle, serverProduct({
      key: 'courage_adventure_bundle',
      displayPriceCents: 7599,
      currency: 'usd',
      isActive: true,
      availability: 'preorder',
      paymentLinkUrl: null,
    }));
    expect(approvedHardcoverBundle.canCheckout).toBe(true);
    expect(approvedHardcoverBundle.paymentLink).toBe(VERIFIED_HARDCOVER_BUNDLE_PAYMENT_LINK);
    expect(resolveBookstoreOffer(hardcoverBundle, serverProduct({
      key: 'courage_adventure_bundle',
      displayPriceCents: 7599,
      currency: 'usd',
      isActive: false,
      availability: 'preorder',
      paymentLinkUrl: null,
    })).canCheckout).toBe(false);
    expect(approvedHardcoverBundle.checkoutMode).not.toBe('bundle_session');

    const digitalOpen = resolveBookstoreOffer(digital, serverProduct({
      key: 'digital_edition',
      displayPriceCents: 1599,
      fulfillmentType: 'digital',
      digitalSalesEnabled: true,
      stripePriceId: 'price_digital',
      paymentLinkUrl: 'https://buy.stripe.com/dRm14mfmDe0oeELaZG3Ru0a',
    }));
    expect(digitalOpen.canCheckout).toBe(false);
    expect(digitalOpen.paymentLink).toBeNull();
  });
});
