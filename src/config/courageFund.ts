/** Configurable Courage Fund campaign artwork. Swap this entry when dedicated photography is supplied. */
export const COURAGE_FUND_HERO_IMAGE = {
  src: '/images/caidenscourage/Heros/UncleT-foreducator-heritage.webp?v=20270101',
  srcSet: [
    '/images/caidenscourage/Heros/UncleT-foreducator-heritage_720.webp?v=20270101 720w',
    '/images/caidenscourage/Heros/UncleT-foreducator-heritage.webp?v=20270101 1086w',
  ].join(', '),
  width: 1086,
  height: 1448,
  alt: 'Uncle T guiding a student through a Focus Flame Academy workbook',
};

export const COURAGE_FUND_PRESET_CENTS = [10000, 25000, 50000, 100000] as const;
export const COURAGE_FUND_DEFAULT_CENTS = 10000;
export const PRODUCT_CONTRIBUTION_PRESET_CENTS = [2500, 5000, 10000] as const;

/** Stripe USD Checkout minimum is 50 cents. The upper bound is a review limit pending account confirmation. */
export const COURAGE_FUND_MIN_CENTS = 50;
export const COURAGE_FUND_MAX_CENTS = 1_000_000;

export const COURAGE_FUND_DISCLOSURE =
  'Voluntary, one-time contributions support The Focus Engine, LLC, a for-profit business. Contributions are not tax-deductible charitable gifts and do not provide equity, ownership or financial returns.';
export const PRODUCT_CONTRIBUTION_DISCLOSURE = COURAGE_FUND_DISCLOSURE;
export const COURAGE_SUPPORTER_PRODUCT_NAME = 'Courage Supporter — Certificate of Appreciation';
export const COURAGE_CERTIFICATE_DELIVERY =
  'Your Certificate of Appreciation is delivered digitally. No physical certificate is shipped.';
export const COURAGE_SUPPORTER_CTA = 'Become a Courage Supporter';
