const { collectStripePages, summarizeStripeSessions } = require('./purchaserCoverageReadonly');
const { hashRecipient } = require('./engagementPreferences');

const APPROVED_LINKS = Object.freeze([
  'plink_1TBplMA2XmlyqaL0G8HouDZg',
  'plink_1UXW0UA2XmlyqaL0yhJDiYTJ',
  'plink_1UafAHA2XmlyqaL0EozR5FtQ',
  'plink_1UXVupA2XmlyqaL0ysa1k3kC',
]);

function assertSessionPath(path) {
  const [resource, query = ''] = String(path || '').split('?');
  if (resource !== 'checkout/sessions') {
    const error = new Error('path_not_allowed');
    error.statusCode = 400;
    throw error;
  }
  const params = new URLSearchParams(query);
  const allowed = new Set(['payment_link', 'limit', 'status', 'starting_after', 'expand[]']);
  for (const key of params.keys()) {
    if (!allowed.has(key)) {
      const error = new Error('path_not_allowed');
      error.statusCode = 400;
      throw error;
    }
  }
  if (!APPROVED_LINKS.includes(params.get('payment_link'))) {
    const error = new Error('unknown_payment_link');
    error.statusCode = 400;
    throw error;
  }
  if (params.get('status') !== 'complete' || params.get('limit') !== '100') {
    const error = new Error('path_not_allowed');
    error.statusCode = 400;
    throw error;
  }
  const cursor = params.get('starting_after');
  if (cursor && !/^cs_[A-Za-z0-9]+$/.test(cursor)) {
    const error = new Error('path_not_allowed');
    error.statusCode = 400;
    throw error;
  }
  const expands = params.getAll('expand[]');
  if (expands.some((item) => item !== 'data.payment_intent')) {
    const error = new Error('path_not_allowed');
    error.statusCode = 400;
    throw error;
  }
}

function sessionPath(linkId, startingAfter) {
  const params = new URLSearchParams({
    payment_link: linkId,
    limit: '100',
    status: 'complete',
  });
  if (startingAfter) params.set('starting_after', startingAfter);
  params.append('expand[]', 'data.payment_intent');
  return `checkout/sessions?${params.toString()}`;
}

function reviewHistoricalAudience({
  sessions,
  families = [],
  familiesLoaded = false,
  preferences = [],
  preferencesLoaded = false,
  complete = false,
}) {
  const summary = summarizeStripeSessions(
    sessions,
    familiesLoaded ? families : [],
    [],
    preferencesLoaded ? { preferences, hashRecipient } : {},
  );
  return {
    source: 'stripe_payment_links',
    status: complete ? 'refreshed' : 'incomplete',
    separateFromBookstore: true,
    imported: false,
    send: false,
    grantPremium: false,
    qualifyingOrders: summary.qualifyingOrders,
    distinctAdults: summary.distinctAdults,
    products: summary.products,
    refunded: summary.refunded,
    disputed: summary.disputed,
    missingEmail: summary.missingEmail,
    duplicateOrders: summary.duplicateOrders,
    institutionalAdults: summary.institutionalAdults,
    institutionalUnmarked: 'unknown',
    registered: familiesLoaded ? summary.registered : null,
    unregistered: familiesLoaded ? summary.unregistered : null,
    explorerCandidates: familiesLoaded ? summary.explorerCandidates : null,
    bundleUnredeemed: familiesLoaded ? summary.bundleUnredeemed : null,
    consent: preferencesLoaded ? summary.consent : {
      granted: null,
      unknown: null,
      denied: null,
      status: 'not_loaded',
    },
    baselineNote: 'Earlier audit counts are not current eligibility.',
  };
}

async function collectApprovedSessions(read) {
  const sessions = [];
  let complete = true;
  for (const linkId of APPROVED_LINKS) {
    const collected = await collectStripePages(async ({ startingAfter, limit }) => {
      if (limit !== 100) {
        const error = new Error('path_not_allowed');
        error.statusCode = 400;
        throw error;
      }
      const path = sessionPath(linkId, startingAfter);
      assertSessionPath(path);
      return read(path);
    });
    sessions.push(...collected.sessions);
    if (!collected.complete) complete = false;
  }
  return { sessions, complete };
}

module.exports = {
  APPROVED_LINKS,
  assertSessionPath,
  collectApprovedSessions,
  reviewHistoricalAudience,
  sessionPath,
};
