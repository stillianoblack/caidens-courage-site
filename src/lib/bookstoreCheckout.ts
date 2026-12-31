import { isApprovedStripeCheckoutUrl } from './commerceProductsService';
import { navigateToVerifiedTestCheckout, paymentLinkCheckoutAllowed } from './checkoutEnvironment';
import { openExternalUrl } from '../config/externalLinks';
import type { ResolvedBookstoreOffer } from './bookstoreOffers';

export function openBookstorePaymentLink(url: string): void {
  if (!paymentLinkCheckoutAllowed()) return;
  if (!isApprovedStripeCheckoutUrl(url)) return;
  if (url.includes('cs_test_') || url.includes('cs_live_')) return;
  openExternalUrl(url);
}

export async function startDigitalBookstoreCheckout(): Promise<{ ok: boolean; message: string | null }> {
  try {
    const response = await fetch('/.netlify/functions/bookstore-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productKey: 'digital_edition' }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.url || !navigateToVerifiedTestCheckout(payload.url)) {
      return { ok: false, message: payload.message || 'Digital checkout is not open.' };
    }
    return { ok: true, message: null };
  } catch {
    return { ok: false, message: 'Digital checkout is not open.' };
  }
}

export function startBookstoreCheckout(
  offer: ResolvedBookstoreOffer,
  startDigitalCheckout: () => void,
): void {
  if (!offer.canCheckout) return;
  if (offer.checkoutMode === 'digital_session') startDigitalCheckout();
  if (offer.checkoutMode === 'payment_link' && offer.paymentLink) {
    openBookstorePaymentLink(offer.paymentLink);
  }
}
