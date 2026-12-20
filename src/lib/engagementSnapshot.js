const { hashRecipient } = require('../../netlify/functions/_lib/engagementPreferences');

const FAMILY_TYPES = ['independent_family', 'family'];
const PAGE_SIZE = 500;
const MAX_ROWS = 5000;

function missingTable(error) {
  const message = String(error?.message || '');
  return error?.code === '42P01' || /does not exist|schema cache|could not find the table/i.test(message);
}

function readOnlyClient(client) {
  return {
    from(table) {
      let selected = null;
      const chain = {
        select(...args) {
          selected = client.from(table).select(...args);
          return chain;
        },
        eq(...args) {
          selected = selected.eq(...args);
          return chain;
        },
        in(...args) {
          selected = selected.in(...args);
          return chain;
        },
        order(...args) {
          selected = selected.order(...args);
          return chain;
        },
        range(...args) {
          return selected.range(...args);
        },
        limit(count) {
          return selected.limit(count);
        },
      };
      return chain;
    },
  };
}

async function readPages(client, table, columns, applyFilter) {
  const rows = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
    let query = client.from(table).select(columns);
    if (applyFilter) query = applyFilter(query);
    const result = await query.order('id', { ascending: true }).range(from, from + PAGE_SIZE - 1);
    if (result?.error) {
      const missing = missingTable(result.error);
      return { rows, missing, failed: !missing, truncated: false, complete: false };
    }
    const batch = Array.isArray(result?.data) ? result.data : [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) {
      return { rows, missing: false, failed: false, truncated: false, complete: true };
    }
  }
  return { rows, missing: false, failed: false, truncated: true, complete: false };
}

function preferenceFor(rows, email) {
  const hash = hashRecipient(email);
  if (!hash) return null;
  return (rows || []).find((row) => row.recipient_identifier === hash) || null;
}

function mapSnapshot({
  orders,
  claims,
  families,
  activities,
  preferences,
  deliveries,
  activityKnown,
  ordersComplete,
  familiesComplete,
  claimsComplete,
  preferencesComplete,
  deliveriesComplete,
}) {
  const claimBySession = new Map((claims || []).map((claim) => [claim.checkout_session_id, claim]));
  const preferenceRows = preferencesComplete === false ? [] : (preferences || []);
  return {
    ordersComplete,
    familiesComplete,
    claimsComplete,
    preferencesComplete: preferencesComplete !== false,
    deliveriesComplete: deliveriesComplete === true,
    activityKnown,
    orders: (orders || []).map((order) => {
      const claim = claimBySession.get(order.stripe_checkout_session_id);
      const preference = preferenceFor(preferenceRows, order.customer_email);
      const refunded = order.status === 'refunded'
        || (Number(order.refunded_amount_cents) > 0 && Number(order.refunded_amount_cents) >= Number(order.amount_cents || 0));
      const mapped = {
        purchaserEmail: order.customer_email,
        productKey: order.product_key,
        status: order.status,
        createdAt: order.created_at,
        refunded,
        invitationSentAt: claim?.invitation_sent_at || null,
        claimActivatedAt: claim?.activated_at || null,
      };
      if (!preference) return mapped;
      const unsubscribedAt = preference.unsubscribed_at || null;
      return {
        ...mapped,
        consentStatus: unsubscribedAt ? 'denied' : (preference.marketing_consent || 'unknown'),
        marketingConsent: !unsubscribedAt && preference.marketing_consent === 'granted',
        unsubscribedAt,
      };
    }),
    families: (families || []).filter((family) => FAMILY_TYPES.includes(family.program_type)).map((family) => {
      const preference = preferenceFor(preferenceRows, family.admin_email);
      const unsubscribedAt = preference?.unsubscribed_at || null;
      const consentStatus = unsubscribedAt ? 'denied' : (preference?.marketing_consent || 'unknown');
      return {
        id: family.id,
        role: 'adult',
        adultEmail: family.admin_email,
        registeredAt: family.created_at,
        activityKnown,
        consentStatus,
        marketingConsent: consentStatus === 'granted',
        unsubscribedAt,
      };
    }),
    activities: activityKnown ? (activities || []).map((activity) => ({
      familyId: activity.familyId,
      completedAt: activity.completedAt,
      kind: 'adventure',
    })) : [],
    deliveries: (deliveries || []).map((delivery) => ({
      eventKey: delivery.delivery_event_key || delivery.event_key || null,
      status: delivery.status || delivery.decision || null,
      essential: delivery.template_type === 'transactional' || delivery.email_type === 'welcome',
      classification: delivery.template_type === 'marketing' ? 'marketing' : 'transactional',
      sentAt: delivery.sent_at || delivery.created_at || null,
      email: null,
      recipientHash: delivery.recipient_identifier || null,
    })),
  };
}

async function readEngagementSnapshot(client) {
  const reader = readOnlyClient(client);
  const [orders, claims, families, preferences, deliveries] = await Promise.all([
    readPages(reader, 'bookstore_orders', 'id,product_key,customer_email,status,created_at,refunded_amount_cents,amount_cents,stripe_checkout_session_id'),
    readPages(reader, 'academy_bundle_claims', 'id,checkout_session_id,activated_at,invitation_sent_at,product_key'),
    readPages(
      reader,
      'pilot_programs',
      'id,admin_email,program_type,created_at,program_code',
      (query) => query.in('program_type', FAMILY_TYPES),
    ),
    readPages(reader, 'adult_email_preferences', 'recipient_identifier,marketing_consent,unsubscribed_at,consent_source,consent_at'),
    readPages(reader, 'email_delivery_logs', 'status,delivery_event_key,created_at,sent_at,template_type,email_type,recipient_identifier'),
  ]);
  const activity = await readPages(reader, 'module_results', 'id,participant_id,completed_at');
  const baseline = await readPages(reader, 'assessment_results_v2', 'id,participant_id,completed_at');
  let activityKnown = !activity.failed
    && !activity.missing
    && !activity.truncated
    && !baseline.failed
    && !baseline.missing
    && !baseline.truncated;
  const familyIds = new Map(
    families.rows
      .filter((family) => FAMILY_TYPES.includes(family.program_type))
      .map((family) => [family.program_code, family.id]),
  );
  const participants = activityKnown
    ? await readPages(
      reader,
      'participants',
      'id,program_code,role',
      (query) => query.eq('role', 'student'),
    )
    : { rows: [], complete: true, failed: false, truncated: false };
  if (participants.failed || participants.missing || participants.truncated || !participants.complete) activityKnown = false;
  const participantFamily = new Map(
    participants.rows
      .filter((participant) => participant.role === 'student' && familyIds.has(participant.program_code))
      .map((participant) => [participant.id, familyIds.get(participant.program_code)]),
  );
  const activities = [];
  if (activityKnown) {
    [...activity.rows, ...baseline.rows].forEach((row) => {
      const familyId = participantFamily.get(row.participant_id);
      if (!familyId || !row.completed_at) return;
      activities.push({ familyId, completedAt: row.completed_at });
    });
  }
  return mapSnapshot({
    orders: orders.rows,
    claims: claims.complete ? claims.rows : [],
    families: families.rows,
    activities,
    preferences: preferences.rows,
    deliveries: deliveries.complete === true ? deliveries.rows : [],
    activityKnown,
    ordersComplete: orders.complete === true,
    familiesComplete: families.complete === true,
    claimsComplete: claims.complete === true,
    preferencesComplete: preferences.complete === true && preferences.failed !== true && preferences.missing !== true,
    deliveriesComplete: deliveries.complete === true && deliveries.failed !== true && deliveries.missing !== true,
  });
}

module.exports = {
  MAX_ROWS,
  PAGE_SIZE,
  mapSnapshot,
  readEngagementSnapshot,
  readOnlyClient,
};
