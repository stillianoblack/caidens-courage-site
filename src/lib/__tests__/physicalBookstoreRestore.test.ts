import { resolveBookstoreOffer } from '../bookstoreOffers';
import { BOOKSTORE_KEYS, BOOKSTORE_PRODUCTS } from '../../config/bookstoreCatalog';
import { paymentLinkCheckoutAllowed } from '../checkoutEnvironment';

jest.mock('../checkoutEnvironment', () => {
  const actual = jest.requireActual('../checkoutEnvironment');
  return {
    ...actual,
    paymentLinkCheckoutAllowed: jest.fn(),
  };
});

const mockedCheckoutAllowed = paymentLinkCheckoutAllowed as jest.MockedFunction<typeof paymentLinkCheckoutAllowed>;

describe('physical bookstore restore', () => {
  const paperback = BOOKSTORE_PRODUCTS.find((product) => product.key === BOOKSTORE_KEYS.paperback)!;
  const digital = BOOKSTORE_PRODUCTS.find((product) => product.key === BOOKSTORE_KEYS.digitalEdition)!;

  afterEach(() => {
    mockedCheckoutAllowed.mockReset();
  });

  test('opens approved physical payment-link checkout only when production checkout is allowed', () => {
    mockedCheckoutAllowed.mockReturnValue(true);
    const offer = resolveBookstoreOffer(paperback, {
      key: BOOKSTORE_KEYS.paperback,
      title: 'Paperback',
      displayPriceCents: 3000,
      currency: 'usd',
      isActive: true,
      availability: 'in_stock',
    } as never);
    expect(offer.checkoutMode).toBe('payment_link');
    expect(offer.canCheckout).toBe(true);
    expect(offer.paymentLink).toContain('buy.stripe.com');
  });

  test('does not open checkout for inactive or missing catalog rows', () => {
    mockedCheckoutAllowed.mockReturnValue(true);
    const inactive = resolveBookstoreOffer(paperback, {
      key: BOOKSTORE_KEYS.paperback,
      title: 'Paperback',
      displayPriceCents: 3000,
      currency: 'usd',
      isActive: false,
      availability: 'in_stock',
    } as never);
    expect(inactive.canCheckout).toBe(false);
    expect(inactive.paymentLink).toBeNull();
    expect(resolveBookstoreOffer(paperback, null).canCheckout).toBe(false);
  });

  test('keeps physical checkout closed off production hosts and keeps digital sales closed', () => {
    mockedCheckoutAllowed.mockReturnValue(false);
    const physical = resolveBookstoreOffer(paperback, {
      key: BOOKSTORE_KEYS.paperback,
      title: 'Paperback',
      displayPriceCents: 3000,
      currency: 'usd',
      isActive: true,
      availability: 'in_stock',
    } as never);
    expect(physical.canCheckout).toBe(false);
    expect(physical.paymentLink).toBeNull();

    mockedCheckoutAllowed.mockReturnValue(true);
    const closedDigital = resolveBookstoreOffer(digital, {
      key: BOOKSTORE_KEYS.digitalEdition,
      title: 'Digital Edition',
      displayPriceCents: 1599,
      currency: 'usd',
      isActive: true,
      availability: 'in_stock',
    } as never);
    expect(closedDigital.canCheckout).toBe(false);
    expect(closedDigital.checkoutMode).toBe('none');
  });
});
