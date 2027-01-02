const {
  createMemoryCourageFundStore,
  createStripeBookstoreClient,
  getServiceClient,
  jsonResponse,
  processCourageFundWebhookEvent,
  courageFundCheckoutEnabled,
  stripeKeyMode,
} = require('./_lib/courageFund');
const { resendConfigured, sendResendEmail } = require('./_lib/emailProvider');
const { verifyStripeSignature } = require('./_lib/bookstoreDelivery');

function createCourageFundStore(client) {
  if (!client) return createMemoryCourageFundStore();
  return {
    async hasEvent(id) {
      const { data } = await client.from('courage_fund_webhook_events').select('stripe_event_id').eq('stripe_event_id', id).maybeSingle();
      return Boolean(data);
    },
    async recordEvent(id, eventType, outcome) {
      await client.from('courage_fund_webhook_events').upsert({
        stripe_event_id: id,
        event_type: eventType,
        outcome,
      });
    },
    async saveContribution(row) {
      const { data } = await client
        .from('courage_fund_contributions')
        .upsert({
          stripe_checkout_session_id: row.stripeCheckoutSessionId,
          stripe_payment_intent_id: row.stripePaymentIntentId,
          amount_cents: row.amountCents,
          currency: row.currency,
          customer_email: row.customerEmail,
          purpose: row.purpose,
          product_key: row.productKey,
          status: row.status,
          revenue_class: row.revenueClass,
          customer_class: row.customerClass || null,
          recipient_name: row.recipientName || null,
          supporter_product: row.supporterProduct || null,
        }, { onConflict: 'stripe_checkout_session_id', ignoreDuplicates: true })
        .select()
        .maybeSingle();
      if (data) return data;
      const existing = await client
        .from('courage_fund_contributions')
        .select('*')
        .eq('stripe_checkout_session_id', row.stripeCheckoutSessionId)
        .maybeSingle();
      return existing.data || row;
    },
    async saveOrder(row) {
      const { data } = await client
        .from('bookstore_orders')
        .upsert({
          product_key: row.productKey,
          product_title_snapshot: row.productTitleSnapshot,
          amount_cents: row.amountCents,
          currency: row.currency,
          customer_email: row.customerEmail,
          stripe_checkout_session_id: row.stripeCheckoutSessionId,
          stripe_payment_intent_id: row.stripePaymentIntentId,
          status: row.status,
        }, { onConflict: 'stripe_checkout_session_id' })
        .select('id')
        .maybeSingle();
      return { id: data?.id, ...row };
    },
    async saveFulfillment(fulfillment) {
      const { error } = await client.from('bookstore_order_fulfillment').upsert({
        order_id: fulfillment.orderId,
        checkout_session_id: fulfillment.sessionId,
        shipping_name: fulfillment.name,
        shipping_line1: fulfillment.line1,
        shipping_line2: fulfillment.line2,
        shipping_city: fulfillment.city,
        shipping_state: fulfillment.state,
        shipping_postal_code: fulfillment.postalCode,
        shipping_country: fulfillment.country,
        shipping_rate_id: fulfillment.rateId,
        shipping_method_label: fulfillment.methodLabel,
        shipping_cents: fulfillment.shippingCents,
        tax_cents: fulfillment.taxCents,
        subtotal_cents: fulfillment.subtotalCents,
        fulfillment_status: fulfillment.fulfillmentStatus,
      }, { onConflict: 'order_id' });
      if (error) throw error;
    },
    async findClaimBySession(sessionId) {
      const { data, error } = await client
        .from('academy_bundle_claims')
        .select('id, activated_at, invitation_sent_at')
        .eq('checkout_session_id', sessionId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return { id: data.id, activatedAt: data.activated_at, invitationSentAt: data.invitation_sent_at };
    },
    async saveBundleOffer(offer) {
      const { data, error } = await client.from('academy_bundle_claims').upsert({
        checkout_session_id: offer.checkoutSessionId,
        product_key: offer.productKey,
        customer_email: offer.customerEmail,
        claim_code_hash: offer.claimCodeHash,
        duration_days: offer.durationDays,
        purchase_verified_at: offer.paidAt,
        claim_deadline_at: offer.claimDeadlineAt,
      }, { onConflict: 'checkout_session_id' }).select('id, activated_at, invitation_sent_at').single();
      if (error) throw error;
      return { id: data.id, activatedAt: data.activated_at, invitationSentAt: data.invitation_sent_at };
    },
    async findContributionByPaymentIntent(paymentIntentId) {
      const { data } = await client
        .from('courage_fund_contributions')
        .select('stripe_checkout_session_id, purpose, status, amount_cents')
        .eq('stripe_payment_intent_id', paymentIntentId)
        .maybeSingle();
      if (!data) return null;
      return {
        stripeCheckoutSessionId: data.stripe_checkout_session_id,
        purpose: data.purpose,
        status: data.status,
        amountCents: data.amount_cents,
      };
    },
    async markContributionRefunded(sessionId, refundedAmountCents) {
      await client
        .from('courage_fund_contributions')
        .update({ status: 'refunded', refunded_amount_cents: refundedAmountCents })
        .eq('stripe_checkout_session_id', sessionId);
    },
    async markContributionPartialRefund(sessionId, refundedAmountCents) {
      await client
        .from('courage_fund_contributions')
        .update({ refunded_amount_cents: refundedAmountCents })
        .eq('stripe_checkout_session_id', sessionId)
        .eq('status', 'paid');
    },
    async findOrderByPaymentIntent(paymentIntentId) {
      const { data } = await client
        .from('bookstore_orders')
        .select('id, amount_cents')
        .eq('stripe_payment_intent_id', paymentIntentId)
        .maybeSingle();
      return data ? { id: data.id, amountCents: data.amount_cents } : null;
    },
    async markOrderRefunded(orderId, refundedAmountCents) {
      await client
        .from('bookstore_orders')
        .update({ status: 'refunded', refunded_amount_cents: refundedAmountCents })
        .eq('id', orderId);
    },
    async findCertificateBySession(sessionId) {
      const { data } = await client
        .from('courage_supporter_certificates')
        .select('*')
        .eq('stripe_checkout_session_id', sessionId)
        .maybeSingle();
      if (!data) return null;
      return {
        stripeCheckoutSessionId: data.stripe_checkout_session_id,
        certificateReference: data.certificate_reference,
        recipientName: data.recipient_name,
        customerEmail: data.customer_email,
        storagePath: data.storage_path,
        deliveryStatus: data.delivery_status,
        emailPreview: data.email_preview,
      };
    },
    async saveCertificate(row) {
      const existing = await this.findCertificateBySession(row.stripeCheckoutSessionId);
      if (existing) return existing;
      const { data, error } = await client
        .from('courage_supporter_certificates')
        .insert({
          stripe_checkout_session_id: row.stripeCheckoutSessionId,
          certificate_reference: row.certificateReference,
          recipient_name: row.recipientName,
          customer_email: row.customerEmail,
          amount_cents: row.amountCents,
          purpose: row.purpose,
          product_key: row.productKey,
          storage_bucket: row.storageBucket,
          storage_path: row.storagePath,
          pdf_sha256: row.pdfSha256,
          delivery_status: row.deliveryStatus,
          email_preview: row.emailPreview,
          issued_at: row.issuedAt,
        })
        .select('*')
        .maybeSingle();
      if (error) {
        const raced = await this.findCertificateBySession(row.stripeCheckoutSessionId);
        if (raced) return raced;
        throw error;
      }
      return {
        stripeCheckoutSessionId: data.stripe_checkout_session_id,
        certificateReference: data.certificate_reference,
        deliveryStatus: data.delivery_status,
        customerEmail: data.customer_email,
        emailPreview: data.email_preview,
      };
    },
    async storeCertificateFile(storagePath, pdf) {
      const { error } = await client.storage
        .from('courage-supporter-certificates')
        .upload(storagePath, pdf, { contentType: 'application/pdf', upsert: false });
      if (error && !/already exists|Duplicate/i.test(error.message || '')) throw error;
      return storagePath;
    },
    async readCertificateFile(storagePath) {
      const { data, error } = await client.storage.from('courage-supporter-certificates').download(storagePath);
      if (error || !data) return null;
      return Buffer.from(await data.arrayBuffer());
    },
    async updateCertificateDelivery(sessionId, deliveryStatus, emailPreview) {
      await client
        .from('courage_supporter_certificates')
        .update({
          delivery_status: deliveryStatus,
          email_preview: emailPreview || undefined,
          email_sent_at: deliveryStatus === 'sent' ? new Date().toISOString() : undefined,
        })
        .eq('stripe_checkout_session_id', sessionId)
        .neq('delivery_status', 'revoked');
    },
    async revokeCertificate(sessionId) {
      await client
        .from('courage_supporter_certificates')
        .update({ delivery_status: 'revoked', revoked_at: new Date().toISOString() })
        .eq('stripe_checkout_session_id', sessionId);
    },
  };
}

exports.handler = async function courageFundStripeWebhook(event) {
  if (event.httpMethod !== 'POST') return jsonResponse(405, { error: 'method_not_allowed' });

  const secret = process.env.COURAGE_FUND_STRIPE_WEBHOOK_SECRET;
  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body || '', 'base64').toString('utf8')
    : event.body || '';
  const signature = event.headers?.['stripe-signature'] || event.headers?.['Stripe-Signature'];
  if (!secret || !verifyStripeSignature(rawBody, signature, secret)) {
    return jsonResponse(400, { error: 'invalid_signature' });
  }

  if (!courageFundCheckoutEnabled()) {
    return jsonResponse(200, { outcome: 'checkout_disabled', granted: false });
  }
  if (stripeKeyMode(process.env.STRIPE_SECRET_KEY) !== 'test') {
    return jsonResponse(200, { outcome: 'live_billing_disabled', granted: false });
  }

  let stripeEvent;
  try {
    stripeEvent = JSON.parse(rawBody);
  } catch {
    return jsonResponse(400, { error: 'invalid_json' });
  }

  try {
    const receiptsEnabled = process.env.COURAGE_FUND_RECEIPTS_ENABLED === 'true' && resendConfigured();
    const result = await processCourageFundWebhookEvent({
      event: stripeEvent,
      store: createCourageFundStore(getServiceClient()),
      stripe: createStripeBookstoreClient(process.env.STRIPE_SECRET_KEY),
      mailer: receiptsEnabled ? { send: sendResendEmail } : null,
    });
    return jsonResponse(result.httpStatus, {
      outcome: result.outcome,
      granted: false,
      emailSent: result.emailSent === true,
    });
  } catch {
    return jsonResponse(500, { error: 'fulfillment_failed' });
  }
};

exports.createCourageFundStore = createCourageFundStore;
