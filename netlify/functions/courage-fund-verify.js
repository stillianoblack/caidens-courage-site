const {
  createStripeBookstoreClient,
  jsonResponse,
  reconcileCourageFundPayment,
  courageFundSettlementReady,
} = require('./_lib/courageFund');

exports.handler = async function courageFundVerify(event) {
  if (event.httpMethod !== 'POST') return jsonResponse(405, { error: 'method_not_allowed' });

  let requestBody = {};
  try {
    requestBody = event.body ? JSON.parse(event.body) : {};
  } catch {
    return jsonResponse(400, { error: 'invalid_json' });
  }

  const sessionId = String(requestBody.sessionId || '').trim();
  if (!/^cs_test_[A-Za-z0-9_]+$/.test(sessionId)) {
    return jsonResponse(400, { error: 'invalid_session', message: 'Payment has not been verified.', paid: false });
  }

  const stripeSecret = process.env.STRIPE_SECRET_KEY;
  if (!courageFundSettlementReady()) {
    return jsonResponse(409, {
      error: 'checkout_disabled',
      message: 'Payment has not been verified.',
      paid: false,
    });
  }

  try {
    const stripe = createStripeBookstoreClient(stripeSecret);
    const session = await stripe.retrieveCheckoutSession(sessionId);
    const proof = await stripe.retrieveCheckoutProof(sessionId);
    const planned = reconcileCourageFundPayment(session, proof.lineItems);
    if (!planned.ok) {
      return jsonResponse(409, { error: planned.reason, message: 'Payment has not been verified.', paid: false });
    }
    return jsonResponse(200, {
      paid: true,
      purpose: planned.purpose,
      contributionCents: planned.contributionCents,
      productTitle: planned.productTitle,
      productAmountCents: planned.merchandiseCents || 0,
      shippingCents: planned.shippingCents,
      taxCents: planned.taxCents,
      amountTotalCents: session.amount_total,
      paymentReference: planned.sessionId,
    });
  } catch {
    return jsonResponse(502, { error: 'verification_failed', message: 'Payment has not been verified.', paid: false });
  }
};
