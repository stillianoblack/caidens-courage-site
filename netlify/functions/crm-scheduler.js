'use strict';

const { requireAdmin } = require('./_lib/adminAuth');
const { authorizeInternalOrAdmin } = require('./_lib/crmPhase2Security');
const { getIsolatedStore, isolatedPreviewEnabled } = require('./_lib/crmPhase2Store');
const { marketingSendsActivated, processDueQueue, runScheduledCycle } = require('../../src/lib/crmPhase3Scheduler');

const AUTH_CLIENT = Object.freeze({
  from() {
    throw new Error('database_not_permitted');
  },
});

function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  };
}

async function handleCrmScheduler(event, deps = {}) {
  const env = deps.env || process.env;
  if (event.httpMethod !== 'POST' && event.httpMethod !== 'GET') {
    return json(405, { error: 'method_not_allowed' });
  }

  const isolated = isolatedPreviewEnabled(env) || deps.forceIsolated === true;
  if (isolated) {
    const requireAdminFn = deps.requireAdmin || requireAdmin;
    const admin = await requireAdminFn(event, AUTH_CLIENT);
    if (admin?.response) return admin.response;
  } else {
    const authorized = authorizeInternalOrAdmin(event, env);
    if (!authorized.ok) return json(401, { error: 'authorization_required' });
  }

  if (!marketingSendsActivated(env)) {
    if (!isolated) {
      return json(200, {
        processed: 0,
        sendsEnabled: false,
        marketingSendsActivated: false,
        reason: 'production_schedules_cannot_send_before_activation',
      });
    }
  }

  const store = deps.store || (isolated ? getIsolatedStore() : null);
  if (!store) {
    return json(200, {
      processed: 0,
      sendsEnabled: false,
      reason: 'live_queue_unavailable',
    });
  }

  const processed = isolated
    ? runScheduledCycle(store, { now: deps.now || new Date(), env, simulate: true })
    : processDueQueue(store, { now: deps.now || new Date(), env, simulate: isolated });
  return json(200, {
    ...processed,
    sendsEnabled: false,
    marketingSendsActivated: marketingSendsActivated(env),
  });
}

exports.handler = function crmScheduler(event) {
  return handleCrmScheduler(event);
};

exports.handleCrmScheduler = handleCrmScheduler;
