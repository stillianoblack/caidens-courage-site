import { BOOKSTORE_KEYS } from '../config/bookstoreCatalog';
import { navigateToVerifiedTestCheckout } from './checkoutEnvironment';

const BUNDLE_CHECKOUT_KEYS = new Set<string>([
  BOOKSTORE_KEYS.paperbackBundle,
  BOOKSTORE_KEYS.adventureBundle,
]);

/** Opens the existing staging bundle checkout. Live sessions and other products are refused. */
export async function startVerifiedBundleCheckout(productKey: string): Promise<boolean> {
  if (!BUNDLE_CHECKOUT_KEYS.has(productKey)) return false;
  try {
    const response = await fetch('/.netlify/functions/academy-bundle-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productKey }),
    });
    const payload = await response.json().catch(() => ({}));
    const url = typeof payload?.url === 'string' ? payload.url : '';
    if (!response.ok || !url || !navigateToVerifiedTestCheckout(url)) return false;
    return true;
  } catch {
    return false;
  }
}
