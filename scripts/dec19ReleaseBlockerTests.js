#!/usr/bin/env node
/**
 * Isolated release-blocker tests for storage, PIN, admin, and push.
 * Synthetic records only. Does not print PINs, access codes, or keys.
 */
const { createClient } = require('@supabase/supabase-js');
const ws = require('ws');
const { hashStudentPin } = require('../netlify/functions/_lib/studentPinCrypto');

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

function headers(extra = {}) {
  return {
    'content-type': 'application/json',
    'x-cc-deploy-context': 'dev',
    'x-cc-supabase-project': 'local-cc-adult-claim-hotfix',
    host: '127.0.0.1:8888',
    origin: 'http://127.0.0.1:8888',
    ...extra,
  };
}

function result(name, ok, detail) {
  return { name, ok, detail };
}

function cookieFrom(response, name) {
  const header = response.headers.get('set-cookie') || '';
  const match = String(header).match(new RegExp(`${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : '';
}

async function post(path, body, extraHeaders = {}) {
  const response = await fetch(`http://127.0.0.1:8888${path}`, {
    method: 'POST',
    headers: headers(extraHeaders),
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  return { status: response.status, payload, headers: response.headers };
}

async function main() {
  requireIsolatedEnv();
  const admin = client(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const anon = client(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
  const results = [];
  const stamp = Date.now().toString(36).toUpperCase().replace(/[ILOU01]/g, 'X').slice(-4).padStart(4, 'C');
  const campA = `CAMP-RB-A-${stamp}`;
  const campB = `CAMP-RB-B-${stamp}`;
  const kitPath = `kits/week-1-${stamp.toLowerCase()}.pdf`;
  const kitBytes = Buffer.from(`synthetic-kit-${stamp}`);

  const programA = await admin.from('pilot_programs').insert({
    program_name: `Release Camp A ${stamp}`,
    program_code: campA,
    program_type: 'Camp / Youth Program',
    admin_first_name: 'FacilitatorA',
    admin_email: `facilitator.rba.${stamp.toLowerCase()}@example.test`,
    family_access_code: `${campA}-FAMILY`,
    facilitator_access_code: `${campA}-FAC`,
    pricing_tier: 'camp_pilot',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_to_terms: true,
  }).select('*').single();
  if (programA.error) throw programA.error;

  const programB = await admin.from('pilot_programs').insert({
    program_name: `Release Camp B ${stamp}`,
    program_code: campB,
    program_type: 'Camp / Youth Program',
    admin_first_name: 'FacilitatorB',
    admin_email: `facilitator.rbb.${stamp.toLowerCase()}@example.test`,
    family_access_code: `${campB}-FAMILY`,
    facilitator_access_code: `${campB}-FAC`,
    pricing_tier: 'camp_pilot',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_to_terms: true,
  }).select('*').single();
  if (programB.error) throw programB.error;

  const pinA = hashStudentPin(campA, '2468');
  const pinB = hashStudentPin(campB, '1357');
  const studentA = await admin.from('participants').insert({
    first_name: 'Avery',
    nickname: 'Ave',
    role: 'student',
    program_code: campA,
    student_pin_hash: pinA.hash,
    student_pin_fingerprint: pinA.fingerprint,
    student_pin_reveal_value: '2468',
    student_pin_enabled: true,
  }).select('id').single();
  if (studentA.error) throw studentA.error;
  const studentB = await admin.from('participants').insert({
    first_name: 'Blair',
    nickname: 'Bla',
    role: 'student',
    program_code: campB,
    student_pin_hash: pinB.hash,
    student_pin_fingerprint: pinB.fingerprint,
    student_pin_reveal_value: '1357',
    student_pin_enabled: true,
  }).select('id').single();
  if (studentB.error) throw studentB.error;

  const uploaded = await admin.storage.from('protected-curriculum').upload(kitPath, kitBytes, {
    contentType: 'application/pdf',
    upsert: true,
  });
  results.push(result('protected kit upload succeeds for service role', !uploaded.error, uploaded.error?.message || 'uploaded'));

  await admin.from('adventures').update({
    facilitator_kit_pdf_url: `protected-curriculum:${kitPath}`,
  }).eq('week_number', 1);

  const publicUrl = `${process.env.SUPABASE_URL}/storage/v1/object/public/protected-curriculum/${kitPath}`;
  const publicFetch = await fetch(publicUrl);
  results.push(result('public URL cannot retrieve protected kit', publicFetch.status >= 400, String(publicFetch.status)));

  const anonDownload = await anon.storage.from('protected-curriculum').download(kitPath);
  results.push(result('anon cannot download protected kit', Boolean(anonDownload.error), anonDownload.error?.message || 'downloaded'));

  const anonList = await anon.storage.from('protected-curriculum').list('kits');
  results.push(result(
    'anon cannot list protected kit objects',
    Boolean(anonList.error) || !(anonList.data || []).length,
    anonList.error?.message || `rows=${(anonList.data || []).length}`,
  ));

  const anonSigned = await anon.storage.from('protected-curriculum').createSignedUrl(kitPath, 60);
  results.push(result('anon cannot create signed kit URL', Boolean(anonSigned.error) || !anonSigned.data?.signedUrl, anonSigned.error?.message || 'signed'));

  const unauthAsset = await post('/.netlify/functions/academy-protected-asset', { weekNumber: 1 });
  results.push(result('unauthenticated kit request is denied', unauthAsset.status === 401 && !unauthAsset.payload?.signedUrl, String(unauthAsset.status)));

  const listDenied = await post('/.netlify/functions/academy-protected-asset', { action: 'list' });
  results.push(result('protected kit listing endpoint is denied', listDenied.status === 401 || listDenied.status === 403, String(listDenied.status)));

  const loginA = await post('/.netlify/functions/portal-program-access', {
    accessCode: `${campA}-FAC`,
    intent: 'facilitator',
    credential: `facilitator.rba.${stamp.toLowerCase()}@example.test`,
  });
  const cookieA = cookieFrom(loginA, 'cc_facilitator_session') || cookieFrom(loginA, '__Host-cc_facilitator_session');
  results.push(result('facilitator login for kit access', loginA.status === 200 && Boolean(cookieA), String(loginA.status)));

  const authorizedKit = await post(
    '/.netlify/functions/academy-protected-asset',
    { weekNumber: 1 },
    { cookie: `cc_facilitator_session=${cookieA}` },
  );
  let signedFetchOk = false;
  if (authorizedKit.payload?.signedUrl) {
    const signedFetch = await fetch(authorizedKit.payload.signedUrl);
    const body = Buffer.from(await signedFetch.arrayBuffer());
    signedFetchOk = signedFetch.status === 200 && body.equals(kitBytes);
  }
  results.push(result(
    'authorized facilitator receives time-limited kit URL',
    authorizedKit.status === 200 && authorizedKit.payload?.expiresIn === 60 && signedFetchOk,
    String(authorizedKit.status),
  ));

  const mismatchedPath = await post(
    '/.netlify/functions/academy-protected-asset',
    { weekNumber: 1, path: 'kits/not-the-week-kit.pdf' },
    { cookie: `cc_facilitator_session=${cookieA}` },
  );
  results.push(result(
    'facilitator cannot sign an alternate protected path',
    mismatchedPath.status === 403 && !mismatchedPath.payload?.signedUrl,
    String(mismatchedPath.status),
  ));

  const revealDenied = await post('/.netlify/functions/reveal-student-pin', {
    participantId: studentA.data.id,
    programCode: campA,
  });
  results.push(result('PIN reveal denies missing session', revealDenied.status >= 400 && !revealDenied.payload?.pin, String(revealDenied.status)));

  const resetDenied = await post('/.netlify/functions/reset-student-pin', {
    participantId: studentA.data.id,
    programCode: campA,
  });
  results.push(result('PIN reset denies missing session', resetDenied.status >= 400 && !resetDenied.payload?.pin, String(resetDenied.status)));

  const invalidCookie = await post(
    '/.netlify/functions/reveal-student-pin',
    { participantId: studentA.data.id, programCode: campA },
    {
      cookie: 'cc_facilitator_session=invalid-session-token',
      'x-camp-program-id': programA.data.id,
      'x-camp-program-code': campA,
    },
  );
  results.push(result('PIN reveal denies invalid credentials', invalidCookie.status >= 400 && !invalidCookie.payload?.pin, String(invalidCookie.status)));

  const crossProgram = await post(
    '/.netlify/functions/reveal-student-pin',
    { participantId: studentB.data.id, programCode: campB },
    {
      cookie: `cc_facilitator_session=${cookieA}`,
      'x-camp-program-id': programA.data.id,
      'x-camp-program-code': campA,
    },
  );
  results.push(result('PIN reveal denies cross-program student', crossProgram.status >= 400 && !crossProgram.payload?.pin, String(crossProgram.status)));

  const legitimateReveal = await post(
    '/.netlify/functions/reveal-student-pin',
    { participantId: studentA.data.id, programCode: campA },
    {
      cookie: `cc_facilitator_session=${cookieA}`,
      'x-camp-program-id': programA.data.id,
      'x-camp-program-code': campA,
    },
  );
  results.push(result(
    'authorized facilitator can reveal own-program PIN',
    legitimateReveal.status === 200 && Boolean(legitimateReveal.payload?.pin),
    String(legitimateReveal.status),
  ));

  const legitimateReset = await post(
    '/.netlify/functions/reset-student-pin',
    { participantId: studentA.data.id, programCode: campA },
    {
      cookie: `cc_facilitator_session=${cookieA}`,
      'x-camp-program-id': programA.data.id,
      'x-camp-program-code': campA,
    },
  );
  results.push(result(
    'authorized facilitator can reset own-program PIN',
    legitimateReset.status === 200 && Boolean(legitimateReset.payload?.pin),
    String(legitimateReset.status),
  ));

  await admin
    .from('facilitator_compatibility_sessions')
    .update({
      issued_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      expires_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    })
    .eq('program_id', programA.data.id);
  const expiredReveal = await post(
    '/.netlify/functions/reveal-student-pin',
    { participantId: studentA.data.id, programCode: campA },
    {
      cookie: `cc_facilitator_session=${cookieA}`,
      'x-camp-program-id': programA.data.id,
      'x-camp-program-code': campA,
    },
  );
  results.push(result('PIN reveal denies expired facilitator session', expiredReveal.status >= 400 && !expiredReveal.payload?.pin, String(expiredReveal.status)));

  const adminDenied = await post('/.netlify/functions/admin-pilot-cleanup', {
    action: 'preview',
    programCode: campA,
  });
  results.push(result('admin cleanup denies missing admin session', adminDenied.status === 401, String(adminDenied.status)));

  const adminLogin = await post('/.netlify/functions/admin-session', {
    email: process.env.ADMIN_EMAIL,
    passcode: process.env.ADMIN_PASSCODE,
  });
  const adminCookie = cookieFrom(adminLogin, 'cc_admin_session');
  results.push(result('isolated admin login succeeds', adminLogin.status === 200 && Boolean(adminCookie), String(adminLogin.status)));

  const preview = await post(
    '/.netlify/functions/admin-pilot-cleanup',
    { action: 'preview', programCode: campA },
    { cookie: `cc_admin_session=${adminCookie}` },
  );
  results.push(result(
    'authorized admin cleanup preview succeeds',
    preview.status === 200 && preview.payload?.programCode === campA && !preview.payload?.error,
    preview.payload?.error || String(preview.status),
  ));

  const added = await post(
    '/.netlify/functions/admin-emergency-add-student',
    {
      childFirstName: 'Casey',
      gradeLevel: '3',
      campProgramCode: campA,
    },
    { cookie: `cc_admin_session=${adminCookie}` },
  );
  results.push(result(
    'authorized admin emergency add succeeds',
    added.status === 200 && added.payload?.success === true && Boolean(added.payload?.participantId),
    added.payload?.message || String(added.status),
  ));

  const crossAdd = await post(
    '/.netlify/functions/admin-emergency-add-student',
    {
      childFirstName: 'Casey',
      gradeLevel: '3',
      campProgramCode: 'NO-SUCH-CAMP',
    },
    { cookie: `cc_admin_session=${adminCookie}` },
  );
  results.push(result('emergency add rejects unknown program', crossAdd.status === 404, String(crossAdd.status)));

  const reassignment = await post(
    '/.netlify/functions/admin-participant-reassignment',
    {
      action: 'preview',
      oldProgramCode: campA,
      newProgramCode: campB,
      participantId: studentA.data.id,
    },
    { cookie: `cc_admin_session=${adminCookie}` },
  );
  results.push(result(
    'authorized reassignment preview stays in source program',
    reassignment.status === 200 && (reassignment.payload?.participantIds || []).includes(studentA.data.id),
    String(reassignment.status),
  ));

  const foreignReassignment = await post(
    '/.netlify/functions/admin-participant-reassignment',
    {
      action: 'preview',
      oldProgramCode: campA,
      newProgramCode: campB,
      participantId: studentB.data.id,
    },
    { cookie: `cc_admin_session=${adminCookie}` },
  );
  results.push(result(
    'reassignment preview rejects student from another program',
    foreignReassignment.status === 200 && !(foreignReassignment.payload?.participantIds || []).length,
    String(foreignReassignment.status),
  ));

  const pushDenied = await post('/.netlify/functions/save-push-subscription', {
    programCode: 'FAMILY-BROWSER-2026',
    subscription: {
      endpoint: 'https://push.example.test/release-blocker',
      keys: { p256dh: 'synthetic', auth: 'synthetic' },
    },
  });
  results.push(result(
    'push registration stays disabled for this release',
    pushDenied.status === 403 && pushDenied.payload?.code === 'push_disabled',
    String(pushDenied.status),
  ));

  const familyProgram = await admin
    .from('pilot_programs')
    .select('family_access_code')
    .eq('program_code', 'FAMILY-BROWSER-2026')
    .maybeSingle();
  const familyPush = await post(
    '/.netlify/functions/save-push-subscription',
    {
      programCode: 'FAMILY-BROWSER-2026',
      enabled: true,
      subscription: {
        endpoint: `https://push.example.test/release-blocker-${stamp.toLowerCase()}`,
        keys: { p256dh: 'synthetic-p256dh', auth: 'synthetic-auth' },
      },
    },
    {
      'x-family-program-code': 'FAMILY-BROWSER-2026',
      'x-family-access-code': familyProgram.data?.family_access_code || '',
    },
  );
  results.push(result(
    'authorized family push subscription stays disabled',
    familyPush.status === 403 && familyPush.payload?.code === 'push_disabled',
    String(familyPush.status),
  ));

  const failed = results.filter((row) => !row.ok);
  for (const row of results) {
    console.log(`${row.ok ? 'PASS' : 'FAIL'} ${row.name} :: ${row.detail}`);
  }
  console.log(`summary pass=${results.length - failed.length} fail=${failed.length}`);
  if (failed.length) process.exit(1);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
