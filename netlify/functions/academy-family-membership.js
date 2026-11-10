const { getServiceClient } = require('./_lib/bookstoreDelivery');
const { normalizeEmail } = require('./_lib/academyMembership');
const { authorizeFamilyCompatibilitySession } = require('./_lib/familyCompatibilityAuth');
const { summarizeFamilyMembership } = require('./_lib/familyMembershipSummary');

const headers = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

function json(statusCode, body) {
  return { statusCode, headers, body: JSON.stringify(body) };
}

function withLowercaseHeaders(event) {
  const headers = {};
  for (const [key, value] of Object.entries(event?.headers || {})) {
    headers[String(key).toLowerCase()] = value;
  }
  return { ...event, headers };
}

function mapEntitlement(row) {
  return {
    kind: row.kind,
    status: row.status,
    endsAt: row.ends_at,
    productKey: row.product_key,
  };
}

function mapClaim(row) {
  return {
    productKey: row.product_key,
    durationDays: row.duration_days,
    activatedAt: row.activated_at,
    purchaseVerifiedAt: row.purchase_verified_at,
    claimDeadlineAt: row.claim_deadline_at,
    checkoutSessionId: row.checkout_session_id,
  };
}

function mapOrder(row) {
  return {
    checkoutSessionId: row.stripe_checkout_session_id,
    status: row.status,
    productKey: row.product_key,
  };
}

async function readMembership(client, program, env, now) {
  const entitlementResult = await client
    .from('academy_entitlements')
    .select('kind, status, ends_at, product_key')
    .eq('family_program_id', program.id);
  if (entitlementResult.error) throw new Error('membership_read_failed');

  const email = normalizeEmail(program.admin_email);
  let claims = [];
  let orders = [];
  if (email) {
    const claimResult = await client
      .from('academy_bundle_claims')
      .select(
        'product_key, duration_days, activated_at, purchase_verified_at, claim_deadline_at, checkout_session_id',
      )
      .eq('customer_email', email);
    if (claimResult.error) throw new Error('membership_read_failed');
    claims = (claimResult.data || []).map(mapClaim);
    const sessions = claims.map((claim) => claim.checkoutSessionId).filter(Boolean);
    if (sessions.length) {
      const orderResult = await client
        .from('bookstore_orders')
        .select('stripe_checkout_session_id, status, product_key')
        .in('stripe_checkout_session_id', sessions);
      if (orderResult.error) throw new Error('membership_read_failed');
      orders = (orderResult.data || []).map(mapOrder);
    }
  }

  return summarizeFamilyMembership({
    programType: program.program_type,
    entitlements: (entitlementResult.data || []).map(mapEntitlement),
    claims,
    orders,
    env,
    now,
  });
}

async function handler(event, context, deps = {}) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });

  const client = deps.client || getServiceClient();
  if (!client) return json(503, { error: 'membership_unavailable' });

  const auth = await authorizeFamilyCompatibilitySession(withLowercaseHeaders(event), client);
  if (!auth.program) return json(auth.status, { error: 'membership_unavailable' });

  try {
    const summary = await readMembership(
      client,
      auth.program,
      deps.env || process.env,
      deps.now || new Date(),
    );
    return json(200, summary);
  } catch {
    return json(503, { error: 'membership_unavailable' });
  }
}

module.exports = { handler, readMembership };
