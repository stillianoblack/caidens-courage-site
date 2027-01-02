const {
  createStripeBookstoreClient,
  getServiceClient,
  issueSupporterCertificate,
  jsonResponse,
  reconcileCourageFundPayment,
  courageFundSettlementReady,
} = require('./_lib/courageFund');
const { createCourageFundStore } = require('./courage-fund-stripe-webhook');

exports.handler = async function courageFundCertificate(event) {
  if (event.httpMethod !== 'POST') return jsonResponse(405, { error: 'method_not_allowed' });

  let requestBody = {};
  try {
    requestBody = event.body ? JSON.parse(event.body) : {};
  } catch {
    return jsonResponse(400, { error: 'invalid_json' });
  }

  const sessionId = String(requestBody.sessionId || '').trim();
  if (!/^cs_test_[A-Za-z0-9_]+$/.test(sessionId)) {
    return jsonResponse(400, { error: 'invalid_session', message: 'Certificate access has not been verified.' });
  }
  if (!courageFundSettlementReady()) {
    return jsonResponse(409, { error: 'checkout_disabled', message: 'Certificate access has not been verified.' });
  }

  try {
    const stripe = createStripeBookstoreClient(process.env.STRIPE_SECRET_KEY);
    const session = await stripe.retrieveCheckoutSession(sessionId);
    const proof = await stripe.retrieveCheckoutProof(sessionId);
    const planned = reconcileCourageFundPayment(session, proof.lineItems);
    if (!planned.ok) {
      return jsonResponse(409, { error: planned.reason, message: 'Certificate access has not been verified.' });
    }

    const store = createCourageFundStore(getServiceClient());
    let certificate = await store.findCertificateBySession(sessionId);
    if (!certificate) {
      await issueSupporterCertificate({ store, planned, mailer: null });
      certificate = await store.findCertificateBySession(sessionId);
    }
    if (!certificate || certificate.deliveryStatus === 'revoked') {
      return jsonResponse(409, { error: 'certificate_unavailable', message: 'This certificate is not available.' });
    }

    if (requestBody.previewOnly === true) {
      return jsonResponse(200, {
        available: true,
        certificateReference: certificate.certificateReference,
        recipientName: certificate.recipientName,
        deliveryStatus: certificate.deliveryStatus,
        emailPreview: certificate.emailPreview || null,
      });
    }

    const pdf = await store.readCertificateFile(certificate.storagePath);
    if (!pdf) {
      return jsonResponse(404, { error: 'certificate_missing', message: 'This certificate is not available.' });
    }
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="Certificate-of-Appreciation.pdf"',
        'Cache-Control': 'no-store',
      },
      body: pdf.toString('base64'),
      isBase64Encoded: true,
    };
  } catch {
    return jsonResponse(502, { error: 'certificate_failed', message: 'Certificate access has not been verified.' });
  }
};
