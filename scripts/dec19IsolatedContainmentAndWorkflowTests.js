#!/usr/bin/env node
/**
 * December 19 isolated containment and workflow regression tests.
 * Disposable local Supabase only. Synthetic records only.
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

async function main() {
  requireIsolatedEnv();
  const admin = client(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const anon = client(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
  const results = [];

  const closedTables = [
    'participants',
    'student_family_links',
    'assessment_results',
    'assessment_results_v2',
    'module_results',
    'question_attempts',
    'push_subscriptions',
    'integration_logs',
    'player_progress',
    'pilot_programs',
    'student_gallery_items',
  ];
  for (const table of closedTables) {
    const read = await anon.from(table).select('id').limit(1);
    results.push(result(`anon cannot read ${table}`, Boolean(read.error), read.error?.code || 'open'));
  }

  const published = await anon.from('adventures').select('id, title, status');
  const publishedRows = published.data || [];
  results.push(result(
    'anon can read published adventures only',
    !published.error && publishedRows.every((row) => ['active', 'scheduled'].includes(row.status)),
    published.error?.message || `rows=${publishedRows.length}`,
  ));
  const previewColumn = await anon.from('adventures').select('is_admin_preview');
  results.push(result(
    'anon cannot read admin preview flags',
    Boolean(previewColumn.error),
    previewColumn.error?.message || 'admin-preview-column-open',
  ));
  results.push(result(
    'anon cannot read draft adventures',
    !publishedRows.some((row) => row.status === 'draft' || row.title === 'Draft Preview Week'),
    `draftVisible=${publishedRows.some((row) => row.title === 'Draft Preview Week')}`,
  ));

  const months = await anon.from('adventure_months').select('id, is_published');
  results.push(result(
    'anon can read published adventure months only',
    !months.error && (months.data || []).every((row) => row.is_published === true),
    months.error?.message || `rows=${(months.data || []).length}`,
  ));

  const commerce = await anon.from('commerce_products').select('id, key, title, display_price_cents, is_active, payment_link_url, stripe_product_id');
  results.push(result(
    'anon commerce read excludes payment secrets',
    Boolean(commerce.error) || (commerce.data || []).every((row) => row.payment_link_url == null && row.stripe_product_id == null),
    commerce.error?.message || 'secret-columns-hidden-or-null',
  ));
  const catalog = await anon.from('commerce_products').select('key, title, display_price_cents, is_active');
  results.push(result(
    'anon can read approved commerce catalog columns',
    !catalog.error && (catalog.data || []).some((row) => row.key === 'hardcover_bundle'),
    catalog.error?.message || `rows=${(catalog.data || []).length}`,
  ));
  results.push(result(
    'anon commerce catalog excludes inactive products',
    !catalog.error && (catalog.data || []).every((row) => row.is_active === true),
    catalog.error?.message || `inactiveVisible=${(catalog.data || []).some((row) => row.is_active !== true)}`,
  ));
  const kit = await anon.from('adventures').select('facilitator_kit_pdf_url');
  results.push(result(
    'anon cannot read facilitator kit URLs',
    Boolean(kit.error),
    kit.error?.message || 'kit-column-open',
  ));

  const waitlistInsert = await anon.from('pilot_waitlist').insert({
    parent_name: 'Synthetic Parent',
    parent_email: `waitlist.${Date.now()}@example.test`,
    source: 'isolated-test',
    interest_type: 'general_pilot',
    page_path: '/pilot',
  });
  const waitlistRead = await anon.from('pilot_waitlist').select('id');
  results.push(result('anon can insert pilot waitlist', !waitlistInsert.error, waitlistInsert.error?.message || 'inserted'));
  results.push(result('anon cannot read pilot waitlist', Boolean(waitlistRead.error), waitlistRead.error?.code || 'open'));

  const rename = await anon.rpc('rename_pilot_program_transaction', {
    old_program_code_input: 'CAMP-BROWSER',
    new_program_code_input: 'CAMP-BROWSER-RENAMED',
  });
  results.push(result('anon cannot execute rename_pilot_program_transaction', Boolean(rename.error), rename.error?.message || 'executed'));

  const commerceFn = await anon.rpc('set_commerce_products_updated_at');
  results.push(result(
    'anon cannot execute commerce trigger helper',
    Boolean(commerceFn.error),
    commerceFn.error?.message || 'executed',
  ));

  const waitlistHttp = await fetch('http://127.0.0.1:8888/.netlify/functions/portal-academy-records', {
    method: 'POST',
    headers: runtimeHeaders(),
    body: JSON.stringify({ action: 'roster' }),
  });
  results.push(result('academy records require a session', waitlistHttp.status === 401 || waitlistHttp.status === 403, String(waitlistHttp.status)));

  const familyDenied = await invoke('../netlify/functions/portal-academy-records', {
    httpMethod: 'POST',
    headers: runtimeHeaders({
      'x-family-program-code': 'FAMILY-BROWSER-2026',
      'x-family-access-code': 'FAMILY-BROWSER-2026-FAMILY',
    }),
    body: JSON.stringify({
      action: 'save_assessment',
      participantId: 'c7fa1149-7e6d-4750-888e-f3e6309985f0',
      assessment: { assessment_type: 'baseline', total_score: 1, feelings_score: 1, reading_score: 0, focus_moves_score: 0 },
    }),
  });
  results.push(result(
    'family cannot save another family assessment',
    familyDenied.statusCode === 403,
    String(familyDenied.statusCode),
  ));

  const renameDenied = await invoke('../netlify/functions/facilitator-rename-program', {
    httpMethod: 'POST',
    headers: runtimeHeaders(),
    body: JSON.stringify({ oldProgramCode: 'CAMP-BROWSER', newProgramCode: 'CAMP-BROWSER-X' }),
  });
  results.push(result('rename endpoint denies missing facilitator session', renameDenied.statusCode === 401 || renameDenied.statusCode === 403, String(renameDenied.statusCode)));

  const galleryDenied = await invoke('../netlify/functions/portal-student-gallery', {
    httpMethod: 'POST',
    headers: runtimeHeaders(),
    body: JSON.stringify({ action: 'list' }),
  });
  results.push(result('gallery endpoint denies missing session', galleryDenied.statusCode === 401, String(galleryDenied.statusCode)));

  const pushDenied = await invoke('../netlify/functions/save-push-subscription', {
    httpMethod: 'POST',
    headers: runtimeHeaders(),
    body: JSON.stringify({
      subscription: { endpoint: 'https://example.test/push' },
      programCode: 'FAMILY-BROWSER-2026',
    }),
  });
  results.push(result('push registration stays disabled for this release', pushDenied.statusCode === 403, String(pushDenied.statusCode)));

  const checkout = await fetch('http://127.0.0.1:8888/.netlify/functions/academy-membership-checkout', {
    method: 'POST',
    headers: runtimeHeaders(),
    body: JSON.stringify({}),
  });
  const checkoutBody = await checkout.json().catch(() => ({}));
  results.push(result(
    'membership checkout remains disabled',
    checkout.status === 409 || checkoutBody.error === 'live_billing_disabled',
    `${checkout.status}:${checkoutBody.error || ''}`,
  ));

  const failed = results.filter((row) => !row.ok);
  for (const row of results) {
    console.log(`${row.ok ? 'PASS' : 'FAIL'} ${row.name} :: ${row.detail}`);
  }
  console.log(`summary pass=${results.length - failed.length} fail=${failed.length}`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
