const { sendAcademyPurchaseCodeEmail } = require('./_lib/emailProvider');
const { jsonResponse, publicSiteOrigin } = require('./_lib/bookstoreDelivery');
const { createSupabaseBundleStore } = require('./_lib/academyBundleStore');
const {
  HARDCOVER_BUNDLE_DAYS,
  HARDCOVER_BUNDLE_KEY,
  PAPERBACK_BUNDLE_DAYS,
  PAPERBACK_BUNDLE_KEY,
  normalizeEmail,
} = require('./_lib/academyMembership');
const {
  claimLinkOrigin,
  createActivationServiceClient,
  recoveredClaimLocked,
} = require('./_lib/activationPreviewGuard');
const {
  PUBLIC_CODE_FAILURE,
  PUBLIC_SEND_MESSAGE,
  confirmPurchaseCode,
  createSupabasePurchaseStore,
  sendPurchaseCode,
} = require('./_lib/academyPurchaseVerification');

const PUBLIC_MESSAGE = PUBLIC_SEND_MESSAGE;
const BUNDLES = {
  paperback: {
    productKey: PAPERBACK_BUNDLE_KEY,
    days: PAPERBACK_BUNDLE_DAYS,
    title: 'Paperback Adventure Bundle',
  },
  hardcover: {
    productKey: HARDCOVER_BUNDLE_KEY,
    days: HARDCOVER_BUNDLE_DAYS,
    title: 'Signature Reserve Hardcover Bundle',
  },
};

function bundleChoice(value) {
  return BUNDLES[String(value || '').trim()] ? String(value).trim() : '';
}

function purchaseDate(value) {
  const date = String(value || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
}

function calendarDate(value, timeZone) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed);
}

function purchaseDateMatches(value, date) {
  return calendarDate(value, 'UTC') === date || calendarDate(value, 'America/Los_Angeles') === date;
}

function orderFor(claim, ordersBySession) {
  const sessionId = claim?.checkout_session_id || claim?.checkoutSessionId;
  return sessionId ? ordersBySession.get(sessionId) || null : null;
}

function recoveryClaimEligible(claim, order, now, env) {
  const bundle = Object.values(BUNDLES).find((item) => item.productKey === claim?.product_key);
  if (!bundle || Number(claim.duration_days) !== bundle.days) return false;
  if (claim.activated_at) return false;
  if (recoveredClaimLocked(claim, env)) return false;
  const deadline = new Date(claim.claim_deadline_at).getTime();
  if (!Number.isFinite(deadline) || deadline <= now.getTime()) return false;
  if (!claim.purchase_verified_at) return false;
  return Boolean(order && order.status === 'paid' && order.product_key === claim.product_key);
}

function selectRecoveryClaim(claims, ordersBySession, { bundle, purchaseDate: requestedDate, now, env } = {}) {
  const choice = BUNDLES[bundle];
  if (!choice) return { claim: null };
  const eligible = (claims || []).filter((claim) => (
    claim.product_key === choice.productKey
    && recoveryClaimEligible(claim, orderFor(claim, ordersBySession), now, env)
  ));
  if (eligible.length === 1) return { claim: eligible[0], bundle: choice };
  if (eligible.length < 2 || !requestedDate) return { claim: null };
  const matched = eligible.filter((claim) => purchaseDateMatches(claim.purchase_verified_at, requestedDate));
  if (matched.length !== 1) return { claim: null };
  return { claim: matched[0], bundle: choice };
}

function acknowledged() {
  return jsonResponse(200, { message: PUBLIC_MESSAGE });
}

async function rows(query) {
  const result = await query;
  if (result.error) return null;
  return result.data || [];
}

function codeFailure() {
  return jsonResponse(200, { ok: false, message: PUBLIC_CODE_FAILURE });
}

async function loadPurchaseContext(client, email) {
  const claims = await rows(
    client
      .from('academy_bundle_claims')
      .select('id, product_key, duration_days, claim_deadline_at, activated_at, checkout_session_id, purchase_verified_at, customer_email')
      .eq('customer_email', email),
  );
  if (!claims) return null;
  const sessionIds = claims.map((claim) => claim.checkout_session_id).filter(Boolean);
  const orders = sessionIds.length
    ? await rows(
      client
        .from('bookstore_orders')
        .select('status, product_key, stripe_checkout_session_id')
        .in('stripe_checkout_session_id', sessionIds),
    )
    : [];
  if (!orders) return null;
  return {
    claims,
    ordersBySession: new Map(orders.map((order) => [order.stripe_checkout_session_id, order])),
  };
}

async function handlePurchaseAccess(event, deps = {}) {
  if (event.httpMethod !== 'POST') return jsonResponse(405, { error: 'method_not_allowed' });
  let body = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return jsonResponse(400, { error: 'invalid_json' });
  }
  const email = normalizeEmail(body.email);
  const bundle = bundleChoice(body.bundle);
  const action = body.action === 'confirm' ? 'confirm' : 'send';
  if (!email || !bundle) return jsonResponse(400, { error: 'invalid_request' });
  if (body.purchaseDate && !purchaseDate(body.purchaseDate)) {
    return jsonResponse(400, { error: 'invalid_request' });
  }
  const origin = claimLinkOrigin({
    publicOrigin: deps.publicOrigin || publicSiteOrigin(),
    env: deps.env,
  });
  if (!origin) return jsonResponse(503, { error: 'staging_origin_required', message: PUBLIC_MESSAGE });

  const client = deps.client || (deps.lookup ? null : createActivationServiceClient(deps.env));
  if (!deps.lookup && !client) return action === 'confirm' ? codeFailure() : acknowledged();
  const loaded = deps.lookup
    ? await deps.lookup(email)
    : await loadPurchaseContext(client, email);
  if (!loaded) return action === 'confirm' ? codeFailure() : acknowledged();
  const now = deps.now || new Date();
  const selected = selectRecoveryClaim(loaded.claims, loaded.ordersBySession, {
    bundle,
    purchaseDate: purchaseDate(body.purchaseDate),
    now,
    env: deps.env || process.env,
  });
  if (!selected.claim) return action === 'confirm' ? codeFailure() : acknowledged();
  const claim = { ...selected.claim, productTitle: selected.bundle.title };
  const purchaseStore = deps.purchaseStore || createSupabasePurchaseStore(client);
  const bundleStore = deps.bundleStore || (client ? createSupabaseBundleStore(client) : null);

  if (action === 'send') {
    const result = await sendPurchaseCode({
      store: purchaseStore,
      mailer: deps.mailer || { send: sendAcademyPurchaseCodeEmail },
      claim,
      email,
      now,
      code: deps.code,
      env: deps.env,
    });
    if (result.outcome === 'sent') return acknowledged();
    return acknowledged();
  }

  const confirmed = await confirmPurchaseCode({
    store: purchaseStore,
    bundleStore,
    claim,
    code: body.code,
    now,
    secret: deps.handoffSecret,
    env: deps.env,
  });
  if (confirmed.outcome !== 'verified' || !confirmed.cookie) return codeFailure();
  const response = jsonResponse(200, {
    ok: true,
    ready: true,
    days: confirmed.days,
    productKey: confirmed.productKey,
  });
  response.headers['Set-Cookie'] = confirmed.cookie;
  return response;
}

exports.handler = function academyBundleRecovery(event) {
  return handlePurchaseAccess(event);
};
exports.handlePurchaseAccess = handlePurchaseAccess;

exports.PUBLIC_MESSAGE = PUBLIC_MESSAGE;
exports.selectRecoveryClaim = selectRecoveryClaim;
