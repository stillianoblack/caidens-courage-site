import { navigateToVerifiedTestCheckout } from './checkoutEnvironment';

type CheckoutResult = { ok: boolean; message: string | null };

async function startCourageFundCheckout(body: Record<string, unknown>): Promise<CheckoutResult> {
  try {
    const response = await fetch('/.netlify/functions/courage-fund-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.url || !navigateToVerifiedTestCheckout(payload.url)) {
      return {
        ok: false,
        message: payload.message || 'Courage Fund checkout is closed in this environment.',
      };
    }
    return { ok: true, message: null };
  } catch {
    return { ok: false, message: 'Courage Fund checkout is closed in this environment.' };
  }
}

export function startStandaloneContributionCheckout(amountCents: number, recipientName?: string): Promise<CheckoutResult> {
  return startCourageFundCheckout({ amountCents, recipientName });
}

export function startCombinedContributionCheckout(
  productKey: string,
  contributionCents: number,
  recipientName?: string,
): Promise<CheckoutResult> {
  return startCourageFundCheckout({ productKey, contributionCents, recipientName });
}

export async function previewCourageCertificate(sessionId: string): Promise<{
  available: boolean;
  certificateReference: string | null;
  recipientName: string | null;
  deliveryStatus: string | null;
  emailPreview: string | null;
}> {
  const unavailable = {
    available: false,
    certificateReference: null,
    recipientName: null,
    deliveryStatus: null,
    emailPreview: null,
  };
  try {
    const response = await fetch('/.netlify/functions/courage-fund-certificate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, previewOnly: true }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.available !== true) return unavailable;
    return {
      available: true,
      certificateReference: payload.certificateReference || null,
      recipientName: payload.recipientName || null,
      deliveryStatus: payload.deliveryStatus || null,
      emailPreview: payload.emailPreview || null,
    };
  } catch {
    return unavailable;
  }
}

export async function fetchCourageCertificateBlob(sessionId: string): Promise<Blob | null> {
  try {
    const response = await fetch('/.netlify/functions/courage-fund-certificate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    });
    if (!response.ok) return null;
    return await response.blob();
  } catch {
    return null;
  }
}

export async function downloadCourageCertificate(sessionId: string): Promise<boolean> {
  try {
    const response = await fetch('/.netlify/functions/courage-fund-certificate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    });
    if (!response.ok) return false;
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Certificate-of-Appreciation.pdf';
    link.click();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

export async function verifyCourageFundSession(sessionId: string): Promise<{
  ok: boolean;
  paid: boolean;
  purpose: string | null;
  contributionCents: number;
  productTitle: string | null;
  productAmountCents: number;
  shippingCents: number;
  taxCents: number;
  amountTotalCents: number;
  paymentReference: string | null;
  message: string | null;
}> {
  const unverified = {
    ok: false,
    paid: false,
    purpose: null,
    contributionCents: 0,
    productTitle: null,
    productAmountCents: 0,
    shippingCents: 0,
    taxCents: 0,
    amountTotalCents: 0,
    paymentReference: null,
    message: 'Payment has not been verified.',
  };
  try {
    const response = await fetch('/.netlify/functions/courage-fund-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.paid !== true) {
      return {
        ...unverified,
        message: payload.message || unverified.message,
      };
    }
    return {
      ok: true,
      paid: true,
      purpose: payload.purpose || null,
      contributionCents: Number(payload.contributionCents) || 0,
      productTitle: payload.productTitle || null,
      productAmountCents: Number(payload.productAmountCents) || 0,
      shippingCents: Number(payload.shippingCents) || 0,
      taxCents: Number(payload.taxCents) || 0,
      amountTotalCents: Number(payload.amountTotalCents) || 0,
      paymentReference: payload.paymentReference || sessionId,
      message: null,
    };
  } catch {
    return unverified;
  }
}
