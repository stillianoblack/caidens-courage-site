#!/usr/bin/env node
/**
 * Phase 4 isolated endpoint tests.
 * Talks only to the disposable local Supabase stack.
 * Uses synthetic records. Does not contact production.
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

const REQUIRED_REF = 'local-cc-adult-claim-hotfix';

function requireIsolatedEnv() {
  const url = String(process.env.SUPABASE_URL || '');
  if (process.env.LOCAL_SUPABASE_ISOLATED !== 'true') {
    throw new Error('LOCAL_SUPABASE_ISOLATED must be true');
  }
  if (!/^http:\/\/127\.0\.0\.1:\d+/.test(url) && !/^http:\/\/localhost:\d+/.test(url)) {
    throw new Error('SUPABASE_URL must be loopback');
  }
  if (String(process.env.REACT_APP_SUPABASE_EXPECTED_PROJECT_REF || '') !== REQUIRED_REF) {
    throw new Error('unexpected local project ref');
  }
  if (/bnopaocdqkknjzmmkaen|gpcsombdaxlvlizoupqw|supabase\.co/.test(url)) {
    throw new Error('production or staging fallback refused');
  }
}

function runtimeHeaders(extra = {}) {
  return {
    'content-type': 'application/json',
    'x-cc-deploy-context': 'dev',
    'x-cc-supabase-project': REQUIRED_REF,
    ...extra,
  };
}

function result(name, ok, detail) {
  return { name, ok, detail };
}

async function invoke(handlerPath, event) {
  const mod = require(handlerPath);
  return mod.handler(event);
}

async function main() {
  requireIsolatedEnv();
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const admin = client(url, serviceKey);
  const anon = client(url, anonKey);

  const results = [];
  const stamp = Date.now().toString(36).toUpperCase().replace(/[ILOU01]/g, 'X').slice(-4).padStart(4, 'A');
  const campCode = `CAMP-P4-${stamp}`;
  const claimA = `CLAIM-A${stamp.slice(0, 3)}-BBBB`;
  const claimB = `CLAIM-C${stamp.slice(0, 3)}-DDDD`;
  const claimExpired = `CLAIM-E${stamp.slice(0, 3)}-FFFF`;
  const claimRevoked = `CLAIM-G${stamp.slice(0, 3)}-HHHH`;
  const claimConsumed = `CLAIM-J${stamp.slice(0, 3)}-KKKK`;
  const claimEmptyEmail = `CLAIM-L${stamp.slice(0, 3)}-MMMM`;
  const claimConcurrent = `CLAIM-N${stamp.slice(0, 3)}-PPPP`;
  const claimSameName = `CLAIM-Q${stamp.slice(0, 3)}-RRRR`;

  const camp = {
    program_name: 'Phase4 Camp',
    program_code: campCode,
    program_type: 'Camp / Youth Program',
    admin_first_name: 'Facilitator',
    admin_email: `facilitator.p4.${stamp.toLowerCase()}@example.test`,
    family_access_code: `${campCode}-FAMILY`,
    facilitator_access_code: `${campCode}-FAC`,
    pricing_tier: 'camp',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_to_terms: true,
  };
  const insertedCamp = await admin.from('pilot_programs').insert(camp).select('*').single();
  if (insertedCamp.error) throw insertedCamp.error;

  async function addStudent(fields) {
    const pin = hashStudentPin(campCode, fields.pin || '2468');
    const row = {
      role: 'student',
      program_code: campCode,
      first_name: fields.first_name,
      nickname: fields.nickname || fields.first_name,
      last_name: fields.last_name || 'Lee',
      family_claim_code: fields.claim,
      family_claim_code_created_at: new Date().toISOString(),
      family_claim_code_used_at: fields.used_at || null,
      family_claim_code_expires_at: fields.expires_at || null,
      family_claim_code_revoked_at: fields.revoked_at || null,
      guardian_email: fields.guardian_email,
      parent_connection_status: fields.used_at ? 'connected' : 'invited',
      student_pin_hash: pin.hash,
      student_pin_fingerprint: pin.fingerprint,
      student_pin_enabled: true,
    };
    const inserted = await admin.from('participants').insert(row).select('*').single();
    if (inserted.error) throw inserted.error;
    const link = await admin.from('student_family_links').insert({
      student_id: inserted.data.id,
      camp_program_code: campCode,
      parent_email: fields.guardian_email,
      parent_last_name: fields.last_name || 'Lee',
      parent_claimed: Boolean(fields.used_at),
      family_program_code: fields.family_program_code || null,
    }).select('*').single();
    if (link.error) throw link.error;
    return inserted.data;
  }

  const emailA = `guardian.a.${stamp.toLowerCase()}@example.test`;
  const emailB = `guardian.b.${stamp.toLowerCase()}@example.test`;
  const emailRace = `race.${stamp.toLowerCase()}@example.test`;
  const emailCasey = `casey.lee.${stamp.toLowerCase()}@example.test`;
  const emailFirstLee = `first.lee.${stamp.toLowerCase()}@example.test`;
  const studentA = await addStudent({ first_name: 'Jordan', claim: claimA, guardian_email: emailA, pin: '2468' });
  await addStudent({ first_name: 'Riley', claim: claimB, guardian_email: emailB, last_name: 'Lee', pin: '1357' });
  await addStudent({ first_name: 'Expired', claim: claimExpired, guardian_email: `expired.${stamp.toLowerCase()}@example.test`, expires_at: '2020-01-01T00:00:00.000Z' });
  await addStudent({ first_name: 'Revoked', claim: claimRevoked, guardian_email: `revoked.${stamp.toLowerCase()}@example.test`, revoked_at: new Date().toISOString() });
  await addStudent({ first_name: 'Consumed', claim: claimConsumed, guardian_email: `consumed.${stamp.toLowerCase()}@example.test`, used_at: new Date().toISOString() });
  await addStudent({ first_name: 'NoEmail', claim: claimEmptyEmail, guardian_email: null });
  await addStudent({ first_name: 'Race', claim: claimConcurrent, guardian_email: emailRace });
  await addStudent({ first_name: 'Casey', claim: claimSameName, guardian_email: emailCasey, last_name: 'Lee' });

  const historical = await admin.from('assessment_results').insert({
    assessment_type: 'adult_baseline',
    program_code: campCode,
    email: 'historical@example.test',
    total_score: 9,
    first_name: 'Historical',
  }).select('*').single();
  if (historical.error) throw historical.error;

  const anonLinks = await anon.from('student_family_links').select('*');
  results.push(result('1 anonymous cannot retrieve family links', Boolean(anonLinks.error) || !(anonLinks.data || []).length, anonLinks.error?.message || `rows=${(anonLinks.data || []).length}`));

  const anonUpdate = await anon.from('student_family_links').update({ parent_email: 'attacker@example.test' }).eq('student_id', studentA.id).select('*');
  const afterAnonUpdate = await admin.from('student_family_links').select('parent_email').eq('student_id', studentA.id).maybeSingle();
  results.push(result('2 anonymous cannot modify parent emails', afterAnonUpdate.data?.parent_email === emailA, `anonError=${anonUpdate.error?.message || 'none'} stored=${afterAnonUpdate.data?.parent_email}`));

  const anonCodes = await anon.from('participants').select('family_claim_code, guardian_email');
  const leaked = (anonCodes.data || []).some((row) => row.family_claim_code || row.guardian_email);
  results.push(result('3 anonymous cannot retrieve claim codes', Boolean(anonCodes.error) || !leaked, anonCodes.error?.message || `leaked=${leaked}`));

  const authed = client(url, anonKey);
  const authedRead = await authed.from('participants').select('id, first_name, family_claim_code');
  results.push(result('4 unauthorized authenticated-role read denied', Boolean(authedRead.error) || !(authedRead.data || []).length, authedRead.error?.message || `rows=${(authedRead.data || []).length}`));

  const campClaim = await invoke('../netlify/functions/adult-camp-family-claim', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      'x-camp-program-code': campCode,
      'x-camp-access-code': `${campCode}-FAMILY`,
    }),
    body: JSON.stringify({
      claimCode: `${campCode}-FAMILY`,
      parentFirstName: 'Alex',
      parentLastName: 'Lee',
      parentEmail: emailA,
      childFirstName: 'Jordan',
    }),
  });
  results.push(result('5 shared camp codes cannot claim students', campClaim.statusCode >= 400, `status=${campClaim.statusCode}`));

  const invalid = await invoke('../netlify/functions/adult-camp-family-claim', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      'x-camp-program-code': campCode,
      'x-camp-access-code': `${campCode}-FAMILY`,
    }),
    body: JSON.stringify({
      claimCode: 'CLAIM-ZZZZ-YYYY',
      parentFirstName: 'Alex',
      parentLastName: 'Lee',
      parentEmail: emailA,
      childFirstName: 'Jordan',
    }),
  });
  results.push(result('6 invalid claim codes rejected', invalid.statusCode >= 400, `status=${invalid.statusCode}`));

  async function claimAttempt(claimCode, email, child, verificationCode) {
    return invoke('../netlify/functions/adult-camp-family-claim', {
      httpMethod: 'POST',
      headers: runtimeHeaders({
        'x-camp-program-code': campCode,
        'x-camp-access-code': `${campCode}-FAMILY`,
        'x-nf-client-connection-ip': '127.0.0.1',
      }),
      body: JSON.stringify({
        claimCode,
        parentFirstName: 'Alex',
        parentLastName: 'Lee',
        parentEmail: email,
        childFirstName: child,
        verificationCode,
        action: verificationCode ? 'complete_claim' : 'request_verification',
      }),
    });
  }

  const expired = await claimAttempt(claimExpired, `expired.${stamp.toLowerCase()}@example.test`, 'Expired');
  results.push(result('7 expired claim codes rejected', expired.statusCode >= 400, `status=${expired.statusCode}`));

  const revoked = await claimAttempt(claimRevoked, `revoked.${stamp.toLowerCase()}@example.test`, 'Revoked');
  results.push(result('8 revoked claim codes rejected', revoked.statusCode >= 400, `status=${revoked.statusCode}`));

  const consumed = await claimAttempt(claimConsumed, `consumed.${stamp.toLowerCase()}@example.test`, 'Consumed');
  const consumedBody = JSON.parse(consumed.body);
  results.push(result('9 consumed claim codes cannot create sessions', consumed.statusCode >= 400 && consumedBody.code === 'account_recovery_required', `status=${consumed.statusCode} code=${consumedBody.code}`));

  for (let i = 0; i < 5; i += 1) {
    await claimAttempt('CLAIM-ZZZZ-YYYY', emailA, 'Jordan');
  }
  const limited = await claimAttempt('CLAIM-ZZZZ-YYYY', emailA, 'Jordan');
  results.push(result('10 failed attempts are rate-limited', limited.statusCode === 429, `status=${limited.statusCode}`));

  const raceReq = await claimAttempt(claimConcurrent, emailRace, 'Race');
  const raceBody = JSON.parse(raceReq.body);
  const sinkRace = await admin.from('family_claim_email_sink').select('verification_code').order('created_at', { ascending: false }).limit(1).maybeSingle();
  const raceCode = sinkRace.data?.verification_code;
  const [raceOne, raceTwo] = await Promise.all([
    claimAttempt(claimConcurrent, emailRace, 'Race', raceCode),
    claimAttempt(claimConcurrent, emailRace, 'Race', raceCode),
  ]);
  const raceLinks = await admin.from('student_family_links').select('id, parent_claimed, family_program_code').eq('camp_program_code', campCode).eq('parent_email', emailRace);
  const claimedRace = (raceLinks.data || []).filter((row) => row.parent_claimed);
  results.push(result(
    '11 concurrent claims cannot transfer ownership',
    claimedRace.length === 1 && [raceOne.statusCode, raceTwo.statusCode].filter((status) => status === 200).length === 1,
    `request=${raceReq.statusCode}/${raceBody.code} statuses=${raceOne.statusCode},${raceTwo.statusCode} claimed=${claimedRace.length}`,
  ));

  const firstReq = await claimAttempt(claimA, emailA, 'Jordan');
  const sinkA = await admin.from('family_claim_email_sink').select('verification_code').order('created_at', { ascending: false }).limit(1).maybeSingle();
  const firstComplete = await claimAttempt(claimA, emailA, 'Jordan', sinkA.data?.verification_code);
  const firstBody = JSON.parse(firstComplete.body);
  const persistedA = await admin.from('student_family_links').select('*').eq('student_id', studentA.id).maybeSingle();
  results.push(result(
    '12 authorized first-time guardian claim succeeds',
    firstReq.statusCode === 403 && firstComplete.statusCode === 200 && persistedA.data?.parent_claimed === true,
    `request=${firstReq.statusCode} complete=${firstComplete.statusCode} claimed=${persistedA.data?.parent_claimed} family=${firstBody.program?.program_code || firstBody.program?.programCode}`,
  ));

  const familyProgram = await admin.from('pilot_programs').select('*').eq('admin_email', emailA).eq('program_type', 'independent_family').maybeSingle();
  let recoveryOk = false;
  let recoveryDetail = 'family program missing';
  if (familyProgram.data) {
    const recoveryReq = await invoke('../netlify/functions/family-access-recovery', {
      httpMethod: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'request',
        email: emailA,
        familyName: familyProgram.data.program_name,
      }),
    });
    const recoverySink = await admin.from('family_claim_email_sink').select('verification_code').order('created_at', { ascending: false }).limit(1).maybeSingle();
    const recoveryConfirm = await invoke('../netlify/functions/family-access-recovery', {
      httpMethod: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'confirm',
        email: emailA,
        familyName: familyProgram.data.program_name,
        code: recoverySink.data?.verification_code,
      }),
    });
    const confirmBody = JSON.parse(recoveryConfirm.body);
    recoveryOk = recoveryReq.statusCode === 200 && confirmBody.status === 'verified';
    recoveryDetail = `request=${recoveryReq.statusCode} confirm=${confirmBody.status}`;
  }
  results.push(result('13 authorized returning guardians can recover securely', recoveryOk, recoveryDetail));

  const existingLee = await admin.from('pilot_programs').insert({
    program_name: 'Lee Family',
    program_code: `FAMILY-LEE-${stamp}`,
    program_type: 'independent_family',
    admin_first_name: 'First',
    admin_email: emailFirstLee,
    family_access_code: `FAMILY-LEE-${stamp}-FAMILY`,
    pricing_tier: 'independent_family',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_to_terms: true,
  }).select('*').single();
  if (existingLee.error && existingLee.error.code !== '23505') throw existingLee.error;
  const sameReq = await claimAttempt(claimSameName, emailCasey, 'Casey');
  const sameSink = await admin.from('family_claim_email_sink').select('verification_code').order('created_at', { ascending: false }).limit(1).maybeSingle();
  const sameComplete = await claimAttempt(claimSameName, emailCasey, 'Casey', sameSink.data?.verification_code);
  const sameBody = JSON.parse(sameComplete.body);
  const caseyFamily = await admin.from('pilot_programs').select('program_code, admin_email').eq('admin_email', emailCasey).maybeSingle();
  const firstLee = await admin.from('pilot_programs').select('admin_email, program_code').eq('admin_email', emailFirstLee).maybeSingle();
  results.push(result(
    '14 same-last-name families remain isolated',
    sameComplete.statusCode === 200
      && caseyFamily.data?.admin_email === emailCasey
      && firstLee.data?.admin_email === emailFirstLee
      && caseyFamily.data?.program_code !== firstLee.data?.program_code,
    `request=${sameReq.statusCode} complete=${sameComplete.statusCode} casey=${caseyFamily.data?.program_code} first=${firstLee.data?.program_code} response=${sameBody.program?.programCode || sameBody.program?.program_code}`,
  ));

  const portalCamp = await invoke('../netlify/functions/portal-program-access', {
    httpMethod: 'POST',
    headers: runtimeHeaders(),
    body: JSON.stringify({
      accessCode: `${campCode}-FAMILY`,
      intent: 'parent',
      credential: emailB,
      completeParentClaim: true,
    }),
  });
  const portalConsumed = await invoke('../netlify/functions/portal-program-access', {
    httpMethod: 'POST',
    headers: runtimeHeaders(),
    body: JSON.stringify({
      accessCode: claimConsumed,
      intent: 'parent',
      credential: `consumed.${stamp.toLowerCase()}@example.test`,
      completeParentClaim: true,
    }),
  });
  results.push(result(
    '15 legacy routes cannot bypass authorization',
    portalCamp.statusCode >= 400 && portalConsumed.statusCode >= 400,
    `camp=${portalCamp.statusCode} consumed=${portalConsumed.statusCode}`,
  ));

  const historicalAfter = await admin.from('assessment_results').select('*').eq('id', historical.data.id).maybeSingle();
  results.push(result(
    '16 historical assessment records remain intact',
    historicalAfter.data?.total_score === 9 && historicalAfter.data?.email === 'historical@example.test',
    `score=${historicalAfter.data?.total_score}`,
  ));

  const emptyEmail = await claimAttempt(claimEmptyEmail, 'stranger@example.test', 'NoEmail');
  results.push(result('empty invited email cannot complete claim', emptyEmail.statusCode >= 400, `status=${emptyEmail.statusCode}`));

  const pin = await invoke('../netlify/functions/verify-student-pin', {
    httpMethod: 'POST',
    headers: runtimeHeaders(),
    body: JSON.stringify({ programCode: campCode, pin: '2468', firstNameHint: 'Jordan' }),
  });
  results.push(result('student PIN endpoint authenticates synthetic student', pin.statusCode === 200, `status=${pin.statusCode} body=${pin.body}`));

  console.log(JSON.stringify({ campCode, results }, null, 2));
  if (results.some((item) => !item.ok)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
