#!/usr/bin/env node
/**
 * Isolated facilitator and family recovery tests.
 * Synthetic records only. Does not print verification codes or access codes.
 */
const { createClient } = require('@supabase/supabase-js');
const ws = require('ws');

function client(url, key) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { transport: ws },
  });
}

function requireIsolatedEnv() {
  const url = String(process.env.SUPABASE_URL || '');
  if (process.env.LOCAL_SUPABASE_ISOLATED !== 'true') throw new Error('LOCAL_SUPABASE_ISOLATED must be true');
  if (!/^http:\/\/127\.0\.0\.1:\d+/.test(url) && !/^http:\/\/localhost:\d+/.test(url)) {
    throw new Error('SUPABASE_URL must be loopback');
  }
}

function headers() {
  return {
    'content-type': 'application/json',
    'x-cc-deploy-context': 'dev',
    'x-cc-supabase-project': 'local-cc-adult-claim-hotfix',
    host: '127.0.0.1:8888',
    origin: 'http://127.0.0.1:8888',
  };
}

function result(name, ok, detail) {
  return { name, ok, detail };
}

async function post(path, body) {
  const response = await fetch(`http://127.0.0.1:8888${path}`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  return { status: response.status, payload };
}

async function latestSinkCode(admin) {
  const sink = await admin
    .from('family_claim_email_sink')
    .select('verification_code')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return sink.data?.verification_code || '';
}

async function main() {
  requireIsolatedEnv();
  const admin = client(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const results = [];
  const aged = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  await admin.from('portal_code_recoveries').update({ created_at: aged }).not('id', 'is', null);
  await admin.from('family_access_recoveries').update({ created_at: aged }).not('id', 'is', null);

  const unknown = await post('/.netlify/functions/portal-code-recovery', {
    action: 'request',
    programName: 'Missing Camp',
    adminEmail: 'missing.facilitator@example.test',
  });
  results.push(result(
    'unknown facilitator recovery stays generic',
    unknown.status === 200
      && unknown.payload?.status === 'accepted'
      && !unknown.payload?.match
      && !JSON.stringify(unknown.payload || {}).includes('CAMP-'),
    unknown.payload?.status || String(unknown.status),
  ));

  const requested = await post('/.netlify/functions/portal-code-recovery', {
    action: 'request',
    programName: 'Browser Camp',
    adminEmail: 'facilitator.browser@example.test',
  });
  const requestBody = JSON.stringify(requested.payload || {});
  results.push(result(
    'facilitator recovery request does not return access codes',
    requested.status === 200
      && requested.payload?.status === 'accepted'
      && !requested.payload?.match
      && !/CAMP-BROWSER-FAC|CAMP-BROWSER-FAMILY/.test(requestBody),
    requested.payload?.status || String(requested.status),
  ));

  const code = await latestSinkCode(admin);
  const invalid = await post('/.netlify/functions/portal-code-recovery', {
    action: 'confirm',
    programName: 'Browser Camp',
    adminEmail: 'facilitator.browser@example.test',
    code: '00000000',
  });
  results.push(result(
    'invalid facilitator recovery code is rejected',
    invalid.payload?.status === 'invalid' && !invalid.payload?.match,
    invalid.payload?.status || String(invalid.status),
  ));

  const crossed = await post('/.netlify/functions/portal-code-recovery', {
    action: 'confirm',
    programName: 'Dec19 Camp',
    adminEmail: 'facilitator.browser@example.test',
    code,
  });
  results.push(result(
    'cross-program facilitator recovery is rejected',
    crossed.payload?.status === 'invalid' && !crossed.payload?.match,
    crossed.payload?.status || String(crossed.status),
  ));

  for (let attempt = 0; attempt < 4; attempt += 1) {
    await post('/.netlify/functions/portal-code-recovery', {
      action: 'confirm',
      programName: 'Browser Camp',
      adminEmail: 'facilitator.browser@example.test',
      code: '00000000',
    });
  }
  const exhausted = await post('/.netlify/functions/portal-code-recovery', {
    action: 'confirm',
    programName: 'Browser Camp',
    adminEmail: 'facilitator.browser@example.test',
    code,
  });
  results.push(result(
    'exhausted facilitator recovery attempts reject the original code',
    exhausted.payload?.status === 'invalid' && !exhausted.payload?.match,
    exhausted.payload?.status || String(exhausted.status),
  ));

  await admin
    .from('portal_code_recoveries')
    .update({ created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() })
    .not('id', 'is', null);
  const resent = await post('/.netlify/functions/portal-code-recovery', {
    action: 'request',
    programName: 'Browser Camp',
    adminEmail: 'facilitator.browser@example.test',
  });
  const freshCode = await latestSinkCode(admin);
  await admin
    .from('portal_code_recoveries')
    .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
    .is('consumed_at', null);
  const expired = await post('/.netlify/functions/portal-code-recovery', {
    action: 'confirm',
    programName: 'Browser Camp',
    adminEmail: 'facilitator.browser@example.test',
    code: freshCode,
  });
  results.push(result(
    'expired facilitator recovery code is rejected',
    expired.payload?.status === 'invalid' && !expired.payload?.match,
    expired.payload?.status || String(expired.status),
  ));

  await admin
    .from('portal_code_recoveries')
    .update({ created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() })
    .not('id', 'is', null);
  const resentAgain = await post('/.netlify/functions/portal-code-recovery', {
    action: 'request',
    programName: 'Browser Camp',
    adminEmail: 'facilitator.browser@example.test',
  });
  const liveCode = await latestSinkCode(admin);
  const confirmed = await post('/.netlify/functions/portal-code-recovery', {
    action: 'confirm',
    programName: 'Browser Camp',
    adminEmail: 'facilitator.browser@example.test',
    code: liveCode,
  });
  results.push(result(
    'legitimate facilitator recovery succeeds after verification',
    resent.payload?.status === 'accepted'
      && resentAgain.payload?.status === 'accepted'
      && confirmed.payload?.status === 'verified'
      && Boolean(confirmed.payload?.match?.program?.programCode),
    confirmed.payload?.status || String(confirmed.status),
  ));
  const replay = await post('/.netlify/functions/portal-code-recovery', {
    action: 'confirm',
    programName: 'Browser Camp',
    adminEmail: 'facilitator.browser@example.test',
    code: liveCode,
  });
  results.push(result(
    'replayed facilitator recovery code is rejected',
    replay.payload?.status === 'invalid' && !replay.payload?.match,
    replay.payload?.status || String(replay.status),
  ));

  await admin
    .from('family_access_recoveries')
    .update({ created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() })
    .not('id', 'is', null);
  const familyRequest = await post('/.netlify/functions/family-access-recovery', {
    action: 'request',
    familyName: 'Browser Family',
    email: 'guardian.browser@example.test',
  });
  results.push(result(
    'family recovery request is accepted by isolated mail simulator',
    familyRequest.status === 200 && familyRequest.payload?.status === 'accepted',
    familyRequest.payload?.status || String(familyRequest.status),
  ));
  const familyCode = await latestSinkCode(admin);
  const pinDenied = await fetch('http://127.0.0.1:8888/.netlify/functions/reveal-student-pin', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({
      participantId: 'd9f32026-a1b3-40c1-9b9b-ae1b77f88426',
      programCode: 'CAMP-BROWSER',
      actorRole: 'facilitator',
    }),
  });
  const pinDeniedBody = await pinDenied.json().catch(() => null);
  results.push(result(
    'student PIN reveal requires an authorized session',
    pinDenied.status >= 400 && !pinDeniedBody?.pin,
    String(pinDenied.status),
  ));

  const familyConfirm = await fetch('http://127.0.0.1:8888/.netlify/functions/family-access-recovery', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({
      action: 'confirm',
      familyName: 'Browser Family',
      email: 'guardian.browser@example.test',
      code: familyCode,
    }),
  });
  const familyPayload = await familyConfirm.json().catch(() => null);
  results.push(result(
    'family recovery confirm succeeds with isolated mail simulator',
    familyConfirm.status === 200 && familyPayload?.status === 'verified',
    familyPayload?.status || String(familyConfirm.status),
  ));

  for (const row of results) {
    console.log(`${row.ok ? 'PASS' : 'FAIL'} ${row.name} :: ${row.detail}`);
  }
  const failed = results.filter((row) => !row.ok).length;
  console.log(`summary pass=${results.length - failed} fail=${failed}`);
  if (failed) process.exit(1);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
