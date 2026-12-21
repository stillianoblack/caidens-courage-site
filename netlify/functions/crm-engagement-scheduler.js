'use strict';

const { authorizeInternalOrAdmin } = require('./_lib/crmPhase2Security');
const { getIsolatedStore, isolatedPreviewEnabled, persistLiveSchedulerState, readLiveStore } = require('./_lib/crmPhase2Store');
const { getProductionSupabase } = require('./_lib/supabaseRuntime');
const { runScheduledCycle, marketingSendsActivated } = require('../../src/lib/crmPhase3Scheduler');
const { schedulerHealth } = require('../../src/lib/crmPhase4Engine');

function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  };
}

function isScheduledInvocation(event) {
  const headers = event?.headers || {};
  const marker = headers['x-netlify-event'] || headers['X-Netlify-Event'] || headers['x-nf-event'] || '';
  return String(marker).toLowerCase() === 'schedule' || event?.source === 'netlify-scheduled';
}

async function handleCrmEngagementScheduler(event, deps = {}) {
  const env = deps.env || process.env;
  const isolated = isolatedPreviewEnabled(env) || deps.forceIsolated === true;
  const scheduled = isScheduledInvocation(event) || deps.scheduled === true;

  if (!scheduled) {
    const authorized = authorizeInternalOrAdmin(event, env);
    if (!authorized.ok) return json(401, { error: 'authorization_required' });
  }

  if (env.CRM_ENGAGEMENT_EMERGENCY_STOP === 'true') {
    return json(200, {
      processed: 0,
      sendsEnabled: false,
      emergencyStop: true,
      reason: 'emergency_stop',
    });
  }

  let store = deps.store || (isolated ? getIsolatedStore() : null);
  if (!store) {
    const client = deps.client || getProductionSupabase();
    if (!client) {
      return json(200, {
        processed: 0,
        queued: 0,
        sendsEnabled: false,
        reason: 'live_queue_unavailable',
        note: 'Production CRM tables are not applied. Scheduler remains fail-closed.',
      });
    }
    const liveStore = await readLiveStore(client);
    if (!liveStore.available || liveStore.availability?.queue !== true) {
      return json(200, {
        processed: 0,
        queued: 0,
        sendsEnabled: false,
        reason: 'live_queue_unavailable',
        limitations: liveStore.limitations || ['crm_tables_missing'],
        note: 'Production CRM tables are not applied. Scheduler remains fail-closed.',
      });
    }
    store = liveStore;
    store.client = client;
  }

  const sendsActivated = marketingSendsActivated(env);
  const cycle = runScheduledCycle(store, {
    now: deps.now || new Date(),
    env,
    simulate: isolated || sendsActivated !== true,
  });
  let persisted = { ok: true, skipped: isolated === true };
  if (!isolated && store.client) {
    persisted = await persistLiveSchedulerState(store.client, store);
  }
  return json(200, {
    ...cycle,
    scheduler: schedulerHealth(store, deps.now || new Date()),
    persisted: persisted.ok === true,
    persistReason: persisted.reason || null,
    sendsEnabled: false,
    marketingSendsActivated: false,
    scheduledWithoutAdminSession: scheduled === true,
  });
}

exports.handler = function crmEngagementScheduler(event) {
  return handleCrmEngagementScheduler(event);
};

exports.handleCrmEngagementScheduler = handleCrmEngagementScheduler;
exports.config = { schedule: '*/15 * * * *' };
