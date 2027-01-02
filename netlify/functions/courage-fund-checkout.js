const {
  approvedShippingRateIds,
  buildCheckoutParams,
  createStripeBookstoreClient,
  getServiceClient,
  jsonResponse,
  planCheckout,
  publicSiteOrigin,
  courageFundPaymentsReady,
  stripeKeyMode,
} = require('./_lib/courageFund');

async function createCheckoutSession({ secretKey, plan, successUrl, cancelUrl, shippingRateIds, automaticTax }) {
  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: buildCheckoutParams({ plan, successUrl, cancelUrl, shippingRateIds, automaticTax }),
  });
  const payload = await response.json();
  if (!response.ok || !payload.url) {
    const error = new Error('checkout_failed');
    error.statusCode = 502;
    throw error;
  }
  return payload;
}

exports.handler = async function courageFundCheckout(event) {
  if (event.httpMethod === 'GET') {
    return jsonResponse(200, { checkoutEnabled: courageFundPaymentsReady() });
  }
  if (event.httpMethod !== 'POST') return jsonResponse(405, { error: 'method_not_allowed' });

  let requestBody = {};
  try {
    requestBody = event.body ? JSON.parse(event.body) : {};
  } catch {
    return jsonResponse(400, { error: 'invalid_json' });
  }

  const stripeSecret = process.env.STRIPE_SECRET_KEY;
  if (!courageFundPaymentsReady()) {
    return jsonResponse(409, {
      error: stripeKeyMode(stripeSecret) === 'live' ? 'live_billing_disabled' : 'checkout_disabled',
      message: 'Courage Fund checkout stays closed until contribution payments are enabled.',
    });
  }

  let serverProduct = null;
  if (requestBody.productKey) {
    const client = getServiceClient();
    if (!client) {
      return jsonResponse(503, { error: 'catalog_unavailable', message: 'Current prices could not be confirmed.' });
    }
    const { data, error } = await client
      .from('commerce_products')
      .select('key, title, display_price_cents, currency, stripe_price_id, is_active')
      .eq('key', requestBody.productKey)
      .maybeSingle();
    if (error) return jsonResponse(500, { error: 'catalog_unavailable' });
    if (!data) return jsonResponse(404, { error: 'unknown_product', message: 'This edition is not available.' });
    serverProduct = data;
  }

  const plan = planCheckout({
    amountCents: requestBody.amountCents,
    contributionCents: requestBody.contributionCents,
    productKey: requestBody.productKey || null,
    serverProduct,
    recipientName: requestBody.recipientName,
  });
  if (!plan.ok) {
    return jsonResponse(400, {
      error: plan.reason,
      message: plan.reason === 'recipient_required'
        ? 'Enter the certificate recipient name.'
        : 'Enter a supported contribution amount.',
    });
  }

  const shippingRateIds = plan.product
    ? approvedShippingRateIds(
      plan.product.fulfillment === 'bundle'
        ? process.env.STRIPE_BUNDLE_SHIPPING_RATE_IDS
        : (process.env.STRIPE_PHYSICAL_SHIPPING_RATE_IDS || process.env.STRIPE_BUNDLE_SHIPPING_RATE_IDS),
    )
    : [];
  if (plan.product && shippingRateIds.length === 0) {
    return jsonResponse(503, { error: 'shipping_not_configured', message: 'Combined checkout is not configured yet.' });
  }

  if (plan.product?.priceId) {
    try {
      const stripe = createStripeBookstoreClient(stripeSecret);
      const price = await stripe.retrievePrice(plan.product.priceId);
      if (!price || price.livemode === true || price.unit_amount !== plan.product.amountCents) {
        return jsonResponse(409, { error: 'price_not_verified' });
      }
    } catch {
      return jsonResponse(409, { error: 'price_not_verified' });
    }
  }

  const origin = publicSiteOrigin().replace(/\/$/, '');
  const successUrl = plan.product
    ? `${origin}/store/order-confirmation?session_id={CHECKOUT_SESSION_ID}`
    : `${origin}/support/thank-you?session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl = plan.product
    ? `${origin}/store/caiden-vale?edition=${encodeURIComponent(plan.product.productKey)}`
    : `${origin}/support?contribution=cancelled`;

  try {
    const session = await createCheckoutSession({
      secretKey: stripeSecret,
      plan,
      successUrl,
      cancelUrl,
      shippingRateIds,
      automaticTax: process.env.STRIPE_AUTOMATIC_TAX_ENABLED === 'true',
    });
    return jsonResponse(200, { url: session.url, granted: false });
  } catch {
    return jsonResponse(502, { error: 'checkout_failed', message: 'Checkout could not be started.' });
  }
};

exports.createCheckoutSession = createCheckoutSession;
