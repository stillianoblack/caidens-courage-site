// Netlify reads this CommonJS copy. The browser keeps src/lib/purchaserCoverage.js.
const APPROVED_LINKS = Object.freeze({
  plink_1TBplMA2XmlyqaL0G8HouDZg: Object.freeze({ productKey: 'paperback', premiumDays: 0 }),
  plink_1UXW0UA2XmlyqaL0yhJDiYTJ: Object.freeze({ productKey: 'hardcover', premiumDays: 0 }),
  plink_1UafAHA2XmlyqaL0EozR5FtQ: Object.freeze({ productKey: 'courage_adventure_paperback_bundle', premiumDays: 30 }),
  plink_1UXVupA2XmlyqaL0ysa1k3kC: Object.freeze({ productKey: 'courage_adventure_bundle', premiumDays: 90 }),
});

const PAGE_LIMIT = 100;
const MAX_PAGES = 50;

function normalizeEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function paymentLinkId(session) {
  if (typeof session?.payment_link === 'string') return session.payment_link;
  return session?.payment_link?.id || null;
}

function chargeOf(session) {
  const intent = session?.payment_intent;
  if (!intent || typeof intent === 'string') return null;
  return intent.charges?.data?.[0] || intent.latest_charge || null;
}

function isRefunded(session) {
  const charge = chargeOf(session);
  if (session?.refunded === true || charge?.refunded === true) return true;
  const refunded = Number(charge?.amount_refunded || session?.amount_refunded || 0);
  const amount = Number(charge?.amount || session?.amount_total || 0);
  return refunded > 0 && amount > 0 && refunded >= amount;
}

function isDisputed(session) {
  const charge = chargeOf(session);
  return session?.disputed === true || charge?.disputed === true;
}

function isInstitutional(session) {
  const kind = String(session?.metadata?.purchaser_type || session?.metadata?.audience || '').toLowerCase();
  return kind === 'school' || kind === 'institution' || kind === 'institutional';
}

function preparedCoverage(report) {
  const databaseQuery = report?.completeness === 'complete'
    ? 'complete'
    : report?.completeness === 'partial'
      ? 'partial'
      : 'unknown';
  return {
    databaseQuery,
    historicalSalesCoverage: 'incomplete',
    reconciledAt: report?.refreshedAt || null,
    sendsEnabled: false,
    approvalsEnabled: false,
    grantPremium: false,
    institutional: null,
    sources: [
      {
        name: 'Supabase bookstore orders',
        status: databaseQuery === 'unknown' ? 'unknown' : 'queried',
        qualifyingOrders: report?.counts?.purchasers ?? null,
        note: 'These are orders stored by the application. A complete database query does not include Payment Link checkouts that were never recorded.',
      },
      {
        name: 'Stripe Payment Links',
        status: 'unavailable',
        qualifyingOrders: null,
        note: 'Historical Checkout Sessions were not read. Stripe remains available only through a future approved server-side read.',
      },
      {
        name: 'Square',
        status: 'unavailable',
        qualifyingOrders: null,
        note: 'No authorized Square integration or export is configured.',
      },
    ],
  };
}

async function collectStripePages(listPage) {
  const sessions = [];
  const seen = new Set();
  let startingAfter = null;
  for (let pageNumber = 0; pageNumber < MAX_PAGES; pageNumber += 1) {
    const page = await listPage({ startingAfter, limit: PAGE_LIMIT });
    const batch = Array.isArray(page?.data) ? page.data : [];
    batch.forEach((session) => {
      if (!session?.id || seen.has(session.id)) return;
      seen.add(session.id);
      sessions.push(session);
    });
    if (!page?.has_more) return { sessions, complete: true, pages: pageNumber + 1 };
    const next = batch[batch.length - 1]?.id || null;
    if (!next || next === startingAfter) return { sessions, complete: false, pages: pageNumber + 1 };
    startingAfter = next;
  }
  return { sessions, complete: false, pages: MAX_PAGES };
}

function summarizeStripeSessions(sessions, families = [], claims = [], options = {}) {
  const familyEmails = new Set(
    (families || [])
      .filter((family) => family?.role === 'adult' && family?.childAccount !== true)
      .map((family) => normalizeEmail(family.adultEmail))
      .filter(Boolean),
  );
  const activatedClaims = new Set(
    (claims || []).filter((claim) => claim?.activated_at || claim?.claimActivatedAt).map((claim) => claim.checkout_session_id || claim.sessionId),
  );
  const adults = new Map();
  const products = { paperback: 0, hardcover: 0, courage_adventure_paperback_bundle: 0, courage_adventure_bundle: 0 };
  let qualifyingOrders = 0;
  let refunded = 0;
  let disputed = 0;
  let missingEmail = 0;
  let ignoredLinks = 0;
  let institutionalOrders = 0;
  let institutionalAdults = 0;
  let duplicateOrders = 0;
  const seenSessions = new Set();
  (sessions || []).forEach((session) => {
    if (!session?.id || seenSessions.has(session.id)) return;
    seenSessions.add(session.id);
    const link = APPROVED_LINKS[paymentLinkId(session)];
    if (!link || session.status !== 'complete' || session.payment_status !== 'paid' || session.livemode === false) {
      ignoredLinks += 1;
      return;
    }
    if (isDisputed(session)) {
      disputed += 1;
      return;
    }
    if (isRefunded(session)) {
      refunded += 1;
      return;
    }
    const email = normalizeEmail(session.customer_details?.email || session.customer_email);
    if (!email) {
      missingEmail += 1;
      return;
    }
    qualifyingOrders += 1;
    products[link.productKey] += 1;
    if (isInstitutional(session)) institutionalOrders += 1;
    if (adults.has(email)) duplicateOrders += 1;
    const current = adults.get(email) || {
      institutional: false,
      registered: familyEmails.has(email),
      book: false,
      bundleUnredeemed: false,
    };
    if (isInstitutional(session)) current.institutional = true;
    if (link.premiumDays === 0) current.book = true;
    if (link.premiumDays > 0 && !activatedClaims.has(session.id)) current.bundleUnredeemed = true;
    adults.set(email, current);
  });
  let explorerCandidates = 0;
  let registered = 0;
  let unregistered = 0;
  let bundleUnredeemed = 0;
  let consentGranted = 0;
  let consentUnknown = 0;
  let consentDenied = 0;
  const preferences = Array.isArray(options?.preferences) ? options.preferences : null;
  adults.forEach((adult, email) => {
    if (adult.institutional) {
      institutionalAdults += 1;
      return;
    }
    if (adult.registered) registered += 1;
    else unregistered += 1;
    if (adult.book && !adult.registered) explorerCandidates += 1;
    if (adult.bundleUnredeemed) bundleUnredeemed += 1;
    if (preferences && typeof options.hashRecipient === 'function') {
      const preference = preferences.find((row) => row.recipient_identifier === options.hashRecipient(email));
      if (preference?.unsubscribed_at || preference?.marketing_consent === 'denied') consentDenied += 1;
      else if (preference?.marketing_consent === 'granted') consentGranted += 1;
      else consentUnknown += 1;
    }
  });
  return {
    source: 'stripe_payment_links',
    status: 'summarized',
    qualifyingOrders,
    distinctAdults: adults.size,
    registered,
    unregistered,
    explorerCandidates,
    bundleUnredeemed,
    refunded,
    disputed,
    missingEmail,
    ignoredLinks,
    institutionalOrders,
    institutionalAdults,
    duplicateOrders,
    institutionalUnmarked: 'unknown',
    consent: preferences ? {
      granted: consentGranted,
      unknown: consentUnknown,
      denied: consentDenied,
      status: 'matched',
    } : {
      granted: null,
      unknown: null,
      denied: null,
      status: 'not_loaded',
    },
    products,
    grantPremium: false,
    send: false,
  };
}

module.exports = {
  APPROVED_LINKS,
  collectStripePages,
  preparedCoverage,
  summarizeStripeSessions,
};
