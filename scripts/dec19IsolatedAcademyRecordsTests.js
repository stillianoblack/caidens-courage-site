#!/usr/bin/env node
/**
 * December 19 isolated Academy records tests.
 * Disposable local Supabase only. Synthetic records only.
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
  if (/bnopaocdqkknjzmmkaen|gpcsombdaxlvlizoupqw|supabase\.co/.test(url)) {
    throw new Error('production or staging fallback refused');
  }
}

function runtimeHeaders(extra = {}) {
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

async function invoke(handlerPath, event) {
  return require(handlerPath).handler(event);
}

function cookieFrom(response, name) {
  const header = response.headers?.['Set-Cookie'] || response.headers?.['set-cookie'] || '';
  const match = String(header).match(new RegExp(`${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : '';
}

async function main() {
  requireIsolatedEnv();
  const admin = client(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const anon = client(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
  const results = [];
  const stamp = Date.now().toString(36).toUpperCase().replace(/[ILOU01]/g, 'X').slice(-4).padStart(4, 'B');

  const anonRead = await anon.from('participants').select('id');
  const anonLinks = await anon.from('student_family_links').select('id');
  results.push(result(
    'anon cannot read contained tables',
    Boolean(anonRead.error) || (anonRead.data || []).length === 0,
    `participants=${anonRead.error?.code || (anonRead.data || []).length} links=${anonLinks.error?.code || (anonLinks.data || []).length}`,
  ));

  const campCode = `CAMP-D19-${stamp}`;
  const familyCode = `FAMILY-D19-${stamp}`;
  const otherFamily = `FAMILY-OTH-${stamp}`;
  const email = `guardian.d19.${stamp.toLowerCase()}@example.test`;
  const otherEmail = `other.d19.${stamp.toLowerCase()}@example.test`;
  const pin = '2468';
  const pinHash = hashStudentPin(campCode, pin);

  const camp = await admin.from('pilot_programs').insert({
    program_name: 'Dec19 Camp',
    program_code: campCode,
    program_type: 'Camp / Youth Program',
    admin_first_name: 'Facilitator',
    admin_email: `facilitator.d19.${stamp.toLowerCase()}@example.test`,
    family_access_code: `${campCode}-FAMILY`,
    facilitator_access_code: `${campCode}-FAC`,
    pricing_tier: 'camp',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_to_terms: true,
  }).select('*').single();
  if (camp.error) throw camp.error;

  const family = await admin.from('pilot_programs').insert({
    program_name: 'Dec19 Family',
    program_code: familyCode,
    program_type: 'independent_family',
    admin_first_name: 'Alex',
    admin_email: email,
    family_access_code: `${familyCode}-FAMILY`,
    pricing_tier: 'independent_family',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_to_terms: true,
  }).select('*').single();
  if (family.error) throw family.error;

  const stranger = await admin.from('pilot_programs').insert({
    program_name: 'Other Family',
    program_code: otherFamily,
    program_type: 'independent_family',
    admin_first_name: 'Sam',
    admin_email: otherEmail,
    family_access_code: `${otherFamily}-FAMILY`,
    pricing_tier: 'independent_family',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_to_terms: true,
  }).select('*').single();
  if (stranger.error) throw stranger.error;

  const student = await admin.from('participants').insert({
    first_name: 'Jordan',
    nickname: 'Jo',
    role: 'student',
    program_code: campCode,
    student_pin_hash: pinHash.hash,
    student_pin_fingerprint: pinHash.fingerprint,
    student_pin_enabled: true,
  }).select('*').single();
  if (student.error) throw student.error;

  const link = await admin.from('student_family_links').insert({
    student_id: student.data.id,
    camp_program_code: campCode,
    family_program_code: familyCode,
    parent_first_name: 'Alex',
    parent_email: email,
    parent_claimed: true,
    claimed_at: new Date().toISOString(),
  }).select('*').single();
  if (link.error) throw link.error;

  const unauth = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders(),
    body: JSON.stringify({ action: 'roster' }),
  });
  results.push(result('records endpoint rejects missing session', unauth.statusCode >= 400, `status=${unauth.statusCode}`));

  const familyRoster = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      'x-family-program-code': familyCode,
      'x-family-access-code': `${familyCode}-FAMILY`,
    }),
    body: JSON.stringify({ action: 'roster' }),
  });
  const familyRosterBody = JSON.parse(familyRoster.body);
  results.push(result(
    'family session reads only claimed child',
    familyRoster.statusCode === 200 && (familyRosterBody.participants || []).some((row) => row.id === student.data.id),
    `status=${familyRoster.statusCode} count=${(familyRosterBody.participants || []).length}`,
  ));
  results.push(result(
    'family roster omits claim codes and pin secrets',
    !(familyRosterBody.participants || []).some((row) => row.family_claim_code || row.student_pin_hash || row.student_pin_reveal_value),
    'secret fields absent',
  ));

  const strangerRoster = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      'x-family-program-code': otherFamily,
      'x-family-access-code': `${otherFamily}-FAMILY`,
    }),
    body: JSON.stringify({ action: 'participants_by_ids', participantIds: [student.data.id] }),
  });
  const strangerBody = JSON.parse(strangerRoster.body);
  results.push(result(
    'cross-family participant lookup is denied',
    strangerRoster.statusCode === 200 && (strangerBody.participants || []).length === 0,
    `status=${strangerRoster.statusCode} count=${(strangerBody.participants || []).length}`,
  ));

  const facilitatorLogin = await invoke('../netlify/functions/portal-program-access', {
    httpMethod: 'POST',
    headers: runtimeHeaders(),
    body: JSON.stringify({
      accessCode: `${campCode}-FAC`,
      intent: 'facilitator',
      credential: `facilitator.d19.${stamp.toLowerCase()}@example.test`,
    }),
  });
  const facilitatorCookie = cookieFrom(facilitatorLogin, 'cc_facilitator_session') || cookieFrom(facilitatorLogin, '__Host-cc_facilitator_session');
  const facilitatorRoster = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      cookie: `cc_facilitator_session=${facilitatorCookie}`,
      'x-camp-program-id': camp.data.id,
      'x-camp-program-code': campCode,
    }),
    body: JSON.stringify({ action: 'roster' }),
  });
  const facilitatorBody = JSON.parse(facilitatorRoster.body);
  results.push(result(
    'facilitator session reads camp roster',
    facilitatorLogin.statusCode === 200 && facilitatorRoster.statusCode === 200 && (facilitatorBody.participants || []).some((row) => row.id === student.data.id),
    `login=${facilitatorLogin.statusCode} roster=${facilitatorRoster.statusCode} cookie=${Boolean(facilitatorCookie)}`,
  ));

  const wrongCamp = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      cookie: `cc_facilitator_session=${facilitatorCookie}`,
      'x-camp-program-id': camp.data.id,
      'x-camp-program-code': 'CAMP-WRONG',
    }),
    body: JSON.stringify({ action: 'roster' }),
  });
  results.push(result('facilitator cannot switch camp by client header', wrongCamp.statusCode >= 400, `status=${wrongCamp.statusCode}`));

  const leftoverStudentCookieRoster = await invoke('../netlify/functions/family-child-session', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      cookie: `cc_facilitator_session=${facilitatorCookie}; cc_student_play=leftover-student-cookie`,
      'x-camp-program-id': camp.data.id,
      'x-camp-program-code': campCode,
    }),
    body: JSON.stringify({ action: 'roster' }),
  });
  const leftoverBody = JSON.parse(leftoverStudentCookieRoster.body);
  results.push(result(
    'leftover student cookie does not block facilitator roster',
    leftoverStudentCookieRoster.statusCode === 200 && (leftoverBody.participants || []).some((row) => row.id === student.data.id),
    `status=${leftoverStudentCookieRoster.statusCode} count=${(leftoverBody.participants || []).length}`,
  ));

  const adultSave = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      'x-family-program-code': familyCode,
      'x-family-access-code': `${familyCode}-FAMILY`,
    }),
    body: JSON.stringify({
      action: 'save_assessment',
      role: 'adult',
      firstName: 'Alex',
      email,
      assessment: {
        assessment_type: 'adult_pre',
        total_score: 12,
        understanding_score: 6,
        support_score: 6,
        max_score: 12,
      },
    }),
  });
  const adultSaveBody = JSON.parse(adultSave.body);
  const v2Adult = adultSaveBody.participantId
    ? await admin.from('assessment_results_v2').select('id, total_score').eq('participant_id', adultSaveBody.participantId).eq('assessment_type', 'adult_pre')
    : { data: [] };
  results.push(result(
    'family session persists adult assessment',
    adultSave.statusCode === 200 && (v2Adult.data || []).some((row) => row.total_score === 12),
    `status=${adultSave.statusCode} v2=${(v2Adult.data || []).length} code=${adultSaveBody.code || ''}`,
  ));

  const foreignEmail = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      'x-family-program-code': familyCode,
      'x-family-access-code': `${familyCode}-FAMILY`,
    }),
    body: JSON.stringify({
      action: 'upsert_participant',
      role: 'adult',
      first_name: 'Intruder',
      email: otherEmail,
    }),
  });
  results.push(result('typed email cannot create another adult identity', foreignEmail.statusCode === 403, `status=${foreignEmail.statusCode}`));

  const pinLogin = await invoke('../netlify/functions/verify-student-pin', {
    httpMethod: 'POST',
    headers: runtimeHeaders({ 'x-forwarded-proto': 'http' }),
    body: JSON.stringify({ programCode: campCode, pin, firstNameHint: 'Jordan' }),
  });
  const studentCookie = cookieFrom(pinLogin, 'cc_student_play');
  const b4 = await invoke('../netlify/functions/portal-b4-variant', {
    httpMethod: 'PUT',
    headers: runtimeHeaders({ cookie: `cc_student_play=${studentCookie}` }),
    rawQuery: `participantId=${student.data.id}`,
    body: JSON.stringify({ variant: 'courage' }),
  });
  const savedB4 = await admin.from('participants').select('b4_variant_key').eq('id', student.data.id).maybeSingle();
  results.push(result(
    'student play cookie can save B-4 choice',
    pinLogin.statusCode === 200 && b4.statusCode === 200 && savedB4.data?.b4_variant_key === 'courage',
    `pin=${pinLogin.statusCode} b4=${b4.statusCode} variant=${savedB4.data?.b4_variant_key || ''}`,
  ));

  const otherB4 = await invoke('../netlify/functions/portal-b4-variant', {
    httpMethod: 'PUT',
    headers: runtimeHeaders({ cookie: `cc_student_play=${studentCookie}` }),
    rawQuery: 'participantId=00000000-0000-4000-8000-000000000099',
    body: JSON.stringify({ variant: 'shield' }),
  });
  results.push(result('student cookie cannot change another participant B-4', otherB4.statusCode === 403, `status=${otherB4.statusCode}`));

  const studentAssessment = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders({ cookie: `cc_student_play=${studentCookie}` }),
    body: JSON.stringify({
      action: 'save_assessment',
      participantId: student.data.id,
      assessment: { assessment_type: 'baseline', total_score: 8, max_score: 12 },
    }),
  });
  results.push(result('student session persists SEL baseline', studentAssessment.statusCode === 200, `status=${studentAssessment.statusCode}`));

  const history = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      'x-family-program-code': familyCode,
      'x-family-access-code': `${familyCode}-FAMILY`,
    }),
    body: JSON.stringify({ action: 'list_assessments' }),
  });
  const historyBody = JSON.parse(history.body);
  results.push(result(
    'family session retrieves historical assessments',
    history.statusCode === 200 && ((historyBody.results || []).length > 0 || (historyBody.legacy || []).length > 0),
    `status=${history.statusCode} v2=${(historyBody.results || []).length} legacy=${(historyBody.legacy || []).length}`,
  ));

  console.log(JSON.stringify({ stamp, results }, null, 2));
  if (results.some((item) => !item.ok)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
