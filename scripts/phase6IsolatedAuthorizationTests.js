#!/usr/bin/env node
/**
 * Phase 6 isolated authorization regression tests.
 * Disposable local Supabase only. Synthetic records only.
 * Does not contact production or staging.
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
  const stamp = Date.now().toString(36).toUpperCase().replace(/[ILOU01]/g, 'X').slice(-4).padStart(4, 'C');

  const containedReads = await Promise.all([
    anon.from('participants').select('id'),
    anon.from('student_family_links').select('id'),
  ]);
  results.push(result(
    'anonymous cannot read contained student tables',
    containedReads.every((row) => Boolean(row.error)),
    containedReads.map((row) => row.error?.code || 'open').join(','),
  ));

  const campA = `CAMP-P6A-${stamp}`;
  const campB = `CAMP-P6B-${stamp}`;
  const familyA = `FAMILY-P6A-${stamp}`;
  const familyB = `FAMILY-P6B-${stamp}`;
  const emailA = `guardian.p6a.${stamp.toLowerCase()}@example.test`;
  const emailB = `guardian.p6b.${stamp.toLowerCase()}@example.test`;
  const pinA = hashStudentPin(campA, '2468');
  const pinB = hashStudentPin(campB, '1357');

  async function insertProgram(row) {
    const inserted = await admin.from('pilot_programs').insert(row).select('*').single();
    if (inserted.error) throw inserted.error;
    return inserted.data;
  }

  const programA = await insertProgram({
    program_name: 'Phase6 Camp A',
    program_code: campA,
    program_type: 'Camp / Youth Program',
    admin_first_name: 'FacilitatorA',
    admin_email: `facilitator.p6a.${stamp.toLowerCase()}@example.test`,
    family_access_code: `${campA}-FAMILY`,
    facilitator_access_code: `${campA}-FAC`,
    pricing_tier: 'camp_pilot',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_to_terms: true,
  });
  const programB = await insertProgram({
    program_name: 'Phase6 Camp B',
    program_code: campB,
    program_type: 'Camp / Youth Program',
    admin_first_name: 'FacilitatorB',
    admin_email: `facilitator.p6b.${stamp.toLowerCase()}@example.test`,
    family_access_code: `${campB}-FAMILY`,
    facilitator_access_code: `${campB}-FAC`,
    pricing_tier: 'camp_pilot',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_to_terms: true,
  });
  await insertProgram({
    program_name: 'Phase6 Family A',
    program_code: familyA,
    program_type: 'independent_family',
    admin_first_name: 'Alex',
    admin_email: emailA,
    family_access_code: `${familyA}-FAMILY`,
    pricing_tier: 'independent_family',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_to_terms: true,
  });
  await insertProgram({
    program_name: 'Phase6 Family B',
    program_code: familyB,
    program_type: 'independent_family',
    admin_first_name: 'Sam',
    admin_email: emailB,
    family_access_code: `${familyB}-FAMILY`,
    pricing_tier: 'independent_family',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_to_terms: true,
  });

  const studentA = await admin.from('participants').insert({
    first_name: 'Jordan',
    nickname: 'Jo',
    role: 'student',
    program_code: campA,
    student_pin_hash: pinA.hash,
    student_pin_fingerprint: pinA.fingerprint,
    student_pin_enabled: true,
  }).select('*').single();
  if (studentA.error) throw studentA.error;
  const studentB = await admin.from('participants').insert({
    first_name: 'Riley',
    nickname: 'Ry',
    role: 'student',
    program_code: campB,
    student_pin_hash: pinB.hash,
    student_pin_fingerprint: pinB.fingerprint,
    student_pin_enabled: true,
  }).select('*').single();
  if (studentB.error) throw studentB.error;

  const linkA = await admin.from('student_family_links').insert({
    student_id: studentA.data.id,
    camp_program_code: campA,
    family_program_code: familyA,
    parent_email: emailA,
    parent_claimed: true,
    claimed_at: new Date().toISOString(),
  });
  if (linkA.error) throw linkA.error;
  const linkB = await admin.from('student_family_links').insert({
    student_id: studentB.data.id,
    camp_program_code: campB,
    family_program_code: familyB,
    parent_email: emailB,
    parent_claimed: true,
    claimed_at: new Date().toISOString(),
  });
  if (linkB.error) throw linkB.error;

  const historical = await admin.from('assessment_results_v2').insert({
    participant_id: studentA.data.id,
    role: 'student',
    program_code: campA,
    assessment_type: 'baseline',
    total_score: 9,
    max_score: 12,
    percent_score: 75,
  }).select('id, total_score').single();
  if (historical.error) throw historical.error;

  const anonUpdate = await anon.from('participants').update({ first_name: 'Hacked' }).eq('id', studentA.data.id).select('id');
  const afterAnon = await admin.from('participants').select('first_name').eq('id', studentA.data.id).maybeSingle();
  results.push(result(
    'anonymous cannot modify contained student records',
    Boolean(anonUpdate.error) && afterAnon.data?.first_name === 'Jordan',
    `error=${anonUpdate.error?.code || 'none'} name=${afterAnon.data?.first_name}`,
  ));

  const familyAHeaders = runtimeHeaders({
    'x-family-program-code': familyA,
    'x-family-access-code': `${familyA}-FAMILY`,
  });
  const familyBHeaders = runtimeHeaders({
    'x-family-program-code': familyB,
    'x-family-access-code': `${familyB}-FAMILY`,
  });

  const crossFamily = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: familyBHeaders,
    body: JSON.stringify({ action: 'participants_by_ids', participantIds: [studentA.data.id] }),
  });
  const crossFamilyBody = JSON.parse(crossFamily.body);
  results.push(result(
    'cross-family participant lookup returns no foreign student',
    crossFamily.statusCode === 200 && (crossFamilyBody.participants || []).length === 0,
    `status=${crossFamily.statusCode} count=${(crossFamilyBody.participants || []).length}`,
  ));

  const crossFamilyWrite = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: familyBHeaders,
    body: JSON.stringify({
      action: 'upsert_participant',
      participantId: studentA.data.id,
      first_name: 'Stolen',
    }),
  });
  const afterCrossWrite = await admin.from('participants').select('first_name').eq('id', studentA.data.id).maybeSingle();
  results.push(result(
    'cross-family record modification is denied',
    crossFamilyWrite.statusCode >= 400 && afterCrossWrite.data?.first_name === 'Jordan',
    `status=${crossFamilyWrite.statusCode} name=${afterCrossWrite.data?.first_name}`,
  ));

  const loginA = await invoke('../netlify/functions/portal-program-access', {
    httpMethod: 'POST',
    headers: runtimeHeaders(),
    body: JSON.stringify({
      accessCode: `${campA}-FAC`,
      intent: 'facilitator',
      credential: `facilitator.p6a.${stamp.toLowerCase()}@example.test`,
    }),
  });
  const cookieA = cookieFrom(loginA, 'cc_facilitator_session') || cookieFrom(loginA, '__Host-cc_facilitator_session');
  const crossSchool = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      cookie: `cc_facilitator_session=${cookieA}`,
      'x-camp-program-id': programB.id,
      'x-camp-program-code': campB,
    }),
    body: JSON.stringify({ action: 'roster' }),
  });
  results.push(result(
    'cross-school facilitator roster is denied',
    loginA.statusCode === 200 && crossSchool.statusCode >= 400,
    `login=${loginA.statusCode} roster=${crossSchool.statusCode}`,
  ));

  const ownSchool = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      cookie: `cc_facilitator_session=${cookieA}`,
      'x-camp-program-id': programA.id,
      'x-camp-program-code': campA,
    }),
    body: JSON.stringify({ action: 'participants_by_ids', participantIds: [studentB.data.id] }),
  });
  const ownSchoolBody = JSON.parse(ownSchool.body);
  results.push(result(
    'facilitator cannot read another school student by id',
    ownSchool.statusCode === 200 && (ownSchoolBody.participants || []).length === 0,
    `status=${ownSchool.statusCode} count=${(ownSchoolBody.participants || []).length}`,
  ));

  const pinLogin = await invoke('../netlify/functions/verify-student-pin', {
    httpMethod: 'POST',
    headers: runtimeHeaders({ 'x-forwarded-proto': 'http' }),
    body: JSON.stringify({ programCode: campA, pin: '2468', firstNameHint: 'Jordan' }),
  });
  const studentCookie = cookieFrom(pinLogin, 'cc_student_play');
  const studentWriteOther = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders({ cookie: `cc_student_play=${studentCookie}` }),
    body: JSON.stringify({
      action: 'upsert_participant',
      participantId: studentB.data.id,
      grade_level: '5',
    }),
  });
  const afterStudentWrite = await admin.from('participants').select('grade_level').eq('id', studentB.data.id).maybeSingle();
  results.push(result(
    'student session cannot modify another student record',
    pinLogin.statusCode === 200 && studentWriteOther.statusCode >= 400 && !afterStudentWrite.data?.grade_level,
    `pin=${pinLogin.statusCode} write=${studentWriteOther.statusCode} grade=${afterStudentWrite.data?.grade_level || ''}`,
  ));

  const familyHistory = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: familyAHeaders,
    body: JSON.stringify({ action: 'list_assessments' }),
  });
  const familyHistoryBody = JSON.parse(familyHistory.body);
  const historicalAfter = await admin.from('assessment_results_v2').select('total_score').eq('id', historical.data.id).maybeSingle();
  results.push(result(
    'authorized family can retrieve preserved historical assessment',
    familyHistory.statusCode === 200
      && (familyHistoryBody.results || []).some((row) => row.id === historical.data.id && row.total_score === 9)
      && historicalAfter.data?.total_score === 9,
    `status=${familyHistory.statusCode} score=${historicalAfter.data?.total_score}`,
  ));

  const remainingAnon = {};
  for (const table of ['assessment_results', 'assessment_results_v2', 'pilot_programs', 'module_results', 'kid_play_sessions', 'player_progress', 'player_wallets', 'player_badges']) {
    const probe = await anon.from(table).select('*').limit(1);
    remainingAnon[table] = probe.error ? `denied:${probe.error.code}` : `open:${(probe.data || []).length}`;
  }
  results.push(result(
    'isolated remaining-table anonymous probe recorded',
    true,
    JSON.stringify(remainingAnon),
  ));

  console.log(JSON.stringify({ stamp, remainingAnon, results }, null, 2));
  if (results.some((item) => !item.ok)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
