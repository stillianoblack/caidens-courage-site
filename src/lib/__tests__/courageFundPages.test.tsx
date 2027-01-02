import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PilotAccessProvider } from '../../components/courage/PilotAccessProvider';
import CourageFooter from '../../components/courage/CourageFooter';
import SupportPage from '../../pages/SupportPage';
import SupportThankYouPage from '../../pages/SupportThankYouPage';
import StoreOrderConfirmationPage from '../../pages/StoreOrderConfirmationPage';
import StoreProductPage from '../../pages/StoreProductPage';
import type { CommerceProduct } from '../../types/commerce';
import { productLinks } from '../../config/externalLinks';

const mockCheckoutAllowed = jest.fn(() => false);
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
    resolveCheckoutEnvironment: () => ({
      ...actual.resolveCheckoutEnvironment(),
      allowVerifiedTestCheckout: false,
    }),
  };
});

jest.mock('../courageStoreAccess', () => {
  const actual = jest.requireActual('../courageStoreAccess');
  return {
    ...actual,
    isCourageStorePreviewHost: () => mockPreviewHost(),
    isCourageStorefrontEnabled: () => true,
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

function liveCatalog() {
  mockBookstoreProducts.products = {
    paperback: serverProduct({ key: 'paperback', displayPriceCents: 3000 }),
    hardcover: serverProduct({
      key: 'hardcover',
      title: 'Hardcover Edition',
      displayPriceCents: 4999,
      paymentLinkUrl: null,
    }),
    courage_adventure_paperback_bundle: serverProduct({
      key: 'courage_adventure_paperback_bundle',
      displayPriceCents: 5999,
      paymentLinkUrl: null,
    }),
    courage_adventure_bundle: serverProduct({
      key: 'courage_adventure_bundle',
      displayPriceCents: 7599,
      paymentLinkUrl: null,
    }),
  };
}

function renderPage(ui: React.ReactElement, route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <PilotAccessProvider>{ui}</PilotAccessProvider>
    </MemoryRouter>,
  );
}

describe('courage fund pages', () => {
  beforeEach(() => {
    mockCheckoutAllowed.mockReturnValue(false);
    mockPreviewHost.mockReturnValue(true);
    mockBookstoreProducts.products = {};
    mockBookstoreProducts.error = null;
    mockBookstoreProducts.loading = false;
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('courage-fund-checkout') && (!init?.method || init.method === 'GET')) {
        return { ok: true, json: async () => ({ checkoutEnabled: true }) };
      }
      return { ok: false, json: async () => ({}) };
    }) as unknown as typeof fetch;
  });

  test('renders the editorial support page with the default $100 contribution', async () => {
    renderPage(<SupportPage />, '/support');
    expect(screen.getByRole('heading', { level: 1, name: 'Believe in extraordinary minds.' })).toBeInTheDocument();
    expect(screen.getAllByText('The Courage Fund').length).toBeGreaterThan(0);
    expect(screen.getByText(/Help us bring more stories/)).toBeInTheDocument();
    expect(screen.getByText('Every extraordinary mind deserves to be understood.')).toBeInTheDocument();
    expect(screen.getByText(/Inspired by my nephew/)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: '$100' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '$250' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '$500' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '$1,000' })).toBeInTheDocument();
    expect(screen.getByLabelText('Enter your own amount')).toBeInTheDocument();
    expect(screen.getByText('Your exclusive digital gift')).toBeInTheDocument();
    expect(screen.getByText('Receive a personalized Certificate of Appreciation.')).toBeInTheDocument();
    expect(screen.getByText('Courage Supporter — Certificate of Appreciation')).toBeInTheDocument();
    expect(await screen.findByLabelText('Certificate recipient name')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Become a Courage Supporter' })).toBeDisabled();
    expect(screen.getByText('Your Certificate of Appreciation is delivered digitally. No physical certificate is shipped.')).toBeInTheDocument();
    expect(screen.getByText('Voluntary, one-time contributions support The Focus Engine, LLC, a for-profit business. Contributions are not tax-deductible charitable gifts and do not provide equity, ownership or financial returns.')).toBeInTheDocument();
    expect(screen.getByAltText('Uncle T guiding a student through a Focus Flame Academy workbook')).toBeInTheDocument();
    expect(screen.queryByText(/progress/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Support the Mission' })).not.toBeInTheDocument();
  });

  test('updates the standalone CTA for presets, custom amounts, and amounts below $100', async () => {
    renderPage(<SupportPage />, '/support');
    fireEvent.change(await screen.findByLabelText('Certificate recipient name'), { target: { value: 'Jordan Hale' } });
    fireEvent.click(screen.getByRole('button', { name: '$250' }));
    expect(screen.getByRole('button', { name: 'Become a Courage Supporter' })).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Enter your own amount'), { target: { value: '25' } });
    expect(screen.getByRole('button', { name: 'Become a Courage Supporter' })).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Enter your own amount'), { target: { value: '0.25' } });
    expect(screen.getByText('Enter a supported contribution amount.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Become a Courage Supporter' })).toBeDisabled();
  });

  test('does not treat an unverified contribution redirect as payment proof', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      json: async () => ({ paid: false }),
    });
    renderPage(<SupportThankYouPage />, '/support/thank-you?session_id=cs_test_unverified');
    expect(await screen.findByRole('heading', { name: 'This contribution cannot be confirmed yet.' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Thank you for believing in courage.' })).not.toBeInTheDocument();
  });

  test('shows the verified standalone confirmation after server verification', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({
        paid: true,
        purpose: 'courage_fund_standalone',
        contributionCents: 10000,
        amountTotalCents: 10000,
        taxCents: 0,
      }),
    });
    renderPage(<SupportThankYouPage />, '/support/thank-you?session_id=cs_test_paid');
    expect(await screen.findByRole('heading', { name: 'Thank you for believing in courage.' })).toBeInTheDocument();
    expect(screen.getByText("Thank you for supporting the next chapter of Caiden's Courage.")).toBeInTheDocument();
    expect(screen.getByText('Thank you for believing in extraordinary minds.')).toBeInTheDocument();
    expect(screen.getByText('Courage Supporter — Certificate of Appreciation')).toBeInTheDocument();
    expect(screen.getByText('Total paid')).toBeInTheDocument();
    expect(screen.getAllByText('$100').length).toBeGreaterThan(1);
    expect(screen.queryByText(/cs_test_paid/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Verified payment reference/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your Certificate of Appreciation' })).toBeInTheDocument();
    expect(screen.getByText('Your Certificate of Appreciation is not available for this payment.')).toBeInTheDocument();
    expect(screen.queryByText(/sent to your email/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Return home' })).toHaveAttribute('href', '/');
  });

  test('defaults the product contribution to none and recalculates the live subtotal', async () => {
    liveCatalog();
    renderPage(<StoreProductPage />, '/store/caiden-vale?edition=hardcover');
    const contribution = await screen.findByRole('region', { name: 'Help us inspire more extraordinary minds.' });
    expect(within(contribution).getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(contribution).queryByText('Courage Supporter — Certificate of Appreciation')).not.toBeInTheDocument();
    fireEvent.click(within(contribution).getByRole('button', { name: '$25' }));
    expect(within(contribution).getByText('Hardcover Edition')).toBeInTheDocument();
    expect(within(contribution).getByText('$49.99')).toBeInTheDocument();
    expect(within(contribution).getByText('$74.99')).toBeInTheDocument();
    expect(within(contribution).getByLabelText('Certificate recipient name')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /Paperback \$30/ }));
    expect(within(contribution).getByText('$55')).toBeInTheDocument();
    fireEvent.click(within(contribution).getByRole('button', { name: 'None' }));
    expect(within(contribution).queryByText('Courage Supporter — Certificate of Appreciation')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Order Now' })).toHaveLength(1);
  });

  test('keeps combined checkout closed in preview and preserves the payment-link purchase path', async () => {
    mockCheckoutAllowed.mockReturnValue(true);
    liveCatalog();
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);
    renderPage(<StoreProductPage />, '/store/caiden-vale');
    fireEvent.click(screen.getByRole('button', { name: 'Order Now' }));
    expect(open).toHaveBeenCalled();
    open.mockClear();
    fireEvent.click(await screen.findByRole('button', { name: '$50' }));
    expect(screen.getByRole('button', { name: 'Order Now' })).toBeDisabled();
    expect(screen.getByText('Combined contribution checkout stays closed in this environment.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Order Now' }));
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  test('shows the order invitation only after a verified purchase without a contribution', async () => {
    (global.fetch as jest.Mock).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('courage-fund-checkout') && (!init?.method || init.method === 'GET')) {
        return { ok: true, json: async () => ({ checkoutEnabled: true }) };
      }
      return {
        ok: true,
        json: async () => ({
          paid: true,
          purpose: 'courage_fund_combined',
          productTitle: 'Hardcover Edition',
          productAmountCents: 4999,
          contributionCents: 2500,
        }),
      };
    });
    const contributed = renderPage(<StoreOrderConfirmationPage />, '/store/order-confirmation?session_id=cs_test_combined');
    expect(await screen.findByRole('heading', { name: 'Thank you for your order.' })).toBeInTheDocument();
    expect(screen.queryByText('Support our next chapter.')).not.toBeInTheDocument();
    contributed.unmount();

    (global.fetch as jest.Mock).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('courage-fund-checkout') && (!init?.method || init.method === 'GET')) {
        return { ok: true, json: async () => ({ checkoutEnabled: true }) };
      }
      return {
        ok: true,
        json: async () => ({
          paid: true,
          purpose: 'courage_fund_combined',
          productTitle: 'Hardcover Edition',
          productAmountCents: 4999,
          contributionCents: 0,
        }),
      };
    });
    renderPage(<StoreOrderConfirmationPage />, '/store/order-confirmation?session_id=cs_test_plain');
    await waitFor(() => {
      expect(screen.getByText('Support our next chapter.')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Support the Courage Fund' })).toHaveAttribute('href', '/support');
  });

  test('adds The Courage Fund to the Company footer column', () => {
    renderPage(<CourageFooter navy />);
    expect(screen.getByRole('link', { name: 'The Courage Fund' })).toHaveAttribute('href', '/support');
    expect(screen.getByRole('link', { name: 'Characters' })).toHaveAttribute('href', '/story/cast');
    expect(screen.getByRole('heading', { name: 'Company' })).toBeInTheDocument();
  });

  test('hides supporter purchase controls when new checkout is closed', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ checkoutEnabled: false }),
    });
    renderPage(<SupportPage />, '/support');
    expect(await screen.findByText('Courage Fund contributions are not open right now.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Become a Courage Supporter' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Certificate recipient name')).not.toBeInTheDocument();
  });
});
