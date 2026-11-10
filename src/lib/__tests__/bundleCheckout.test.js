const { BOOKSTORE_KEYS } = require('../../config/bookstoreCatalog');
const { startVerifiedBundleCheckout } = require('../bundleCheckout');

describe('verified bundle checkout', () => {
  const originalFetch = global.fetch;
  const stagingEnv = {
    REACT_APP_SUPABASE_URL: 'https://gpcsombdaxlvlizoupqw.supabase.co',
    REACT_APP_APP_ENVIRONMENT: 'staging',
    REACT_APP_SUPABASE_EXPECTED_PROJECT_REF: 'gpcsombdaxlvlizoupqw',
  };

  beforeEach(() => {
    Object.assign(process.env, stagingEnv);
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    delete process.env.REACT_APP_SUPABASE_URL;
    delete process.env.REACT_APP_APP_ENVIRONMENT;
    delete process.env.REACT_APP_SUPABASE_EXPECTED_PROJECT_REF;
  });

  test('refuses products other than the two holiday bundles before any request', async () => {
    await expect(startVerifiedBundleCheckout(BOOKSTORE_KEYS.paperback)).resolves.toBe(false);
    await expect(startVerifiedBundleCheckout(BOOKSTORE_KEYS.hardcover)).resolves.toBe(false);
    await expect(startVerifiedBundleCheckout(BOOKSTORE_KEYS.digitalEdition)).resolves.toBe(false);
    await expect(startVerifiedBundleCheckout('hardcover_bundle')).resolves.toBe(false);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('follows only a test-mode session for the paperback and hardcover bundles', async () => {
    const assign = jest.fn();
    const location = window.location;
    delete window.location;
    window.location = { assign, hostname: 'localhost' };
    global.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ url: 'https://checkout.stripe.com/c/pay/cs_test_holidaybundle' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ url: 'https://checkout.stripe.com/c/pay/cs_live_holidaybundle' }),
      });

    await expect(startVerifiedBundleCheckout(BOOKSTORE_KEYS.paperbackBundle)).resolves.toBe(true);
    await expect(startVerifiedBundleCheckout(BOOKSTORE_KEYS.adventureBundle)).resolves.toBe(false);

    expect(global.fetch).toHaveBeenNthCalledWith(1, '/.netlify/functions/academy-bundle-checkout', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ productKey: 'courage_adventure_paperback_bundle' }),
    }));
    expect(global.fetch).toHaveBeenNthCalledWith(2, '/.netlify/functions/academy-bundle-checkout', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ productKey: 'courage_adventure_bundle' }),
    }));
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_holidaybundle');
    window.location = location;
  });
});
