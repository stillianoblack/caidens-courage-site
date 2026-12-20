const fs = require('fs');
const path = require('path');
const { signStudentPlay } = require('../../../netlify/functions/_lib/academyAccess');
const adventures = require('../../../netlify/functions/academy-adventures');
const sessions = require('../../../netlify/functions/family-child-session');

const FAMILY_ID = '9c247ffd-5b8f-4bf5-8ea9-c9958e017089';
const CAMP_ID = '8b136eec-4a7e-4ae4-8d98-b8847d906078';
const STUDENT_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_STUDENT_ID = '22222222-2222-4222-8222-222222222222';
const SESSION_ID = '33333333-3333-4333-8333-333333333333';
const ENV = {
  ACADEMY_MEMBERSHIP_GATE_ENABLED: 'true',
  ACADEMY_CLAIM_CODE_KEY: 'test-student-session-key',
};
const OPEN_ENV = { ACADEMY_CLAIM_CODE_KEY: 'test-student-session-key' };
const NOW = new Date('2026-11-10T00:00:00Z');
const PREMIUM_ROW = {
  id: '44444444-4444-4444-8444-444444444444',
  title: 'Secret mission week',
  status: 'active',
  sort_order: 1,
  week_number: 2,
  hotspots: [{ mission_title: 'Secret mission' }],
  comic_pdf_url: 'https://example.test/premium.pdf',
};
const DRAFT_ROW = {
  id: '55555555-5555-4555-8555-555555555555',
  title: 'Draft week',
  status: 'draft',
  sort_order: 2,
  week_number: 3,
  hotspots: [{ mission_title: 'Draft mission' }],
};

function database(state) {
  const calls = [];
  return {
    calls,
    from(table) {
      const api = {
        select: () => api,
        eq: () => api,
        neq: () => api,
        order: () => api,
        in: () => api,
        update: () => {
          calls.push(`${table}:update`);
          return api;
        },
        insert: () => {
          calls.push(`${table}:insert`);
          return api;
        },
        maybeSingle: async () => {
          if (table === 'pilot_programs') return { data: state.program || null, error: null };
          if (table === 'participants') return { data: state.participant || null, error: null };
          if (table === 'kid_play_sessions') return { data: state.session || null, error: null };
          return { data: null, error: null };
        },
        then: (resolve, reject) => Promise.resolve(
          table === 'academy_entitlements'
            ? { data: state.entitlements || [], error: state.entitlementError || null }
            : table === 'adventures'
              ? { data: state.adventures || [], error: state.adventureError || null }
              : { data: [], error: null },
        ).then(resolve, reject),
      };
      return api;
    },
  };
}

function familyProgram() {
  return {
    id: FAMILY_ID,
    program_code: 'FAM-A',
    program_type: 'independent_family',
    family_access_code: 'CODE-A',
    pilot_status: 'active',
  };
}

function campProgram() {
  return {
    id: CAMP_ID,
    program_code: 'CAMP-A',
    program_type: 'Camp / Youth Program',
    pilot_status: 'active',
  };
}

function activeEntitlement() {
  return [{ kind: 'bundle_included', status: 'active', ends_at: '2027-02-08T04:04:02.027Z', promise_source: null }];
}

const RUNTIME_HEADERS = {
  'x-cc-deploy-context': 'production',
  'x-cc-supabase-project': 'bnopaocdqkknjzmmkaen',
};

function familyEvent(method = 'GET') {
  return {
    httpMethod: method,
    headers: {
      'x-family-program-code': 'FAM-A',
      'x-family-access-code': 'CODE-A',
      ...RUNTIME_HEADERS,
    },
    rawQuery: 'scope=family',
    body: method === 'GET' ? undefined : JSON.stringify({ action: 'create', module: { title: 'Injected', week_number: 1, status: 'active' } }),
  };
}

function readMigration() {
  return fs.readFileSync(
    path.join(process.cwd(), 'supabase/migrations/20261110_close_anonymous_academy_table_access.sql'),
    'utf8',
  );
}

describe('anonymous academy table access', () => {
  const previousKey = process.env.ACADEMY_CLAIM_CODE_KEY;
  const previousGate = process.env.ACADEMY_MEMBERSHIP_GATE_ENABLED;
  const previousContext = process.env.CONTEXT;
  const previousProductionRef = process.env.PRODUCTION_SUPABASE_PROJECT_REF;

  beforeEach(() => {
    process.env.ACADEMY_CLAIM_CODE_KEY = ENV.ACADEMY_CLAIM_CODE_KEY;
    process.env.CONTEXT = 'production';
    process.env.PRODUCTION_SUPABASE_PROJECT_REF = 'bnopaocdqkknjzmmkaen';
  });

  afterEach(() => {
    if (previousKey == null) delete process.env.ACADEMY_CLAIM_CODE_KEY;
    else process.env.ACADEMY_CLAIM_CODE_KEY = previousKey;
    if (previousGate == null) delete process.env.ACADEMY_MEMBERSHIP_GATE_ENABLED;
    else process.env.ACADEMY_MEMBERSHIP_GATE_ENABLED = previousGate;
    if (previousContext == null) delete process.env.CONTEXT;
    else process.env.CONTEXT = previousContext;
    if (previousProductionRef == null) delete process.env.PRODUCTION_SUPABASE_PROJECT_REF;
    else process.env.PRODUCTION_SUPABASE_PROJECT_REF = previousProductionRef;
  });

  test('prepares a migration that removes anonymous adventure and play-session privileges', () => {
    const sql = readMigration();
    expect(sql).toContain('revoke all privileges on table public.adventures from public, anon, authenticated');
    expect(sql).toContain('revoke all privileges on table public.kid_play_sessions from public, anon, authenticated');
    expect(sql).toContain('drop policy if exists "adventures_anon_select"');
    expect(sql).toContain('drop policy if exists "adventures_anon_insert"');
    expect(sql).toContain('drop policy if exists "adventures_anon_update"');
    expect(sql).toContain('drop policy if exists "kid_play_sessions_anon_select"');
    expect(sql).toContain('drop policy if exists "kid_play_sessions_anon_insert"');
    expect(sql).toContain('drop policy if exists "kid_play_sessions_anon_update"');
    expect(sql).toContain('grant select, insert, update on table public.adventures to service_role');
    expect(sql).not.toMatch(/grant\s+[^;]*\sto\s+anon/i);
    expect(sql).toContain('Does not enable ACADEMY_MEMBERSHIP_GATE_ENABLED');
    expect(sql).not.toMatch(/set\s+academy_membership_gate_enabled/i);
  });

  test('browser callers no longer read or write the protected tables directly', () => {
    const adventuresSource = fs.readFileSync(path.join(process.cwd(), 'src/lib/adventureModuleService.ts'), 'utf8');
    const sessionsSource = fs.readFileSync(path.join(process.cwd(), 'src/lib/kidPlaySessionService.ts'), 'utf8');
    const chat = fs.readFileSync(path.join(process.cwd(), 'netlify/functions/b4-chat.js'), 'utf8');
    expect(adventuresSource).not.toContain(".from('adventures')");
    expect(adventuresSource).toContain('/.netlify/functions/academy-adventures');
    expect(sessionsSource).not.toContain('kid_play_sessions');
    expect(sessionsSource).not.toContain('.insert(');
    expect(sessionsSource).not.toContain('.update(');
    expect(chat).not.toContain('adventures');
    expect(chat).not.toContain('kid_play_sessions');
  });

  test('denies anonymous adventure reads and writes', async () => {
    const client = database({ adventures: [PREMIUM_ROW] });
    const read = await adventures.handler({ httpMethod: 'GET', headers: {}, rawQuery: 'scope=family' }, {}, {
      client,
      env: ENV,
      now: NOW,
      requireAdmin: null,
    });
    const write = await adventures.handler({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({ action: 'create', module: { title: 'Injected', week_number: 1, status: 'active' } }),
    }, {}, { client, env: ENV, now: NOW, requireAdmin: null });
    expect(read.statusCode).toBe(401);
    expect(write.statusCode).toBe(401);
    expect(read.body).not.toContain('Secret mission');
    expect(client.calls).not.toContain('adventures:insert');
    expect(client.calls).not.toContain('adventures:update');
  });

  test('allows an entitled family and a camp to read, and denies a family without access', async () => {
    const entitled = await adventures.handler(familyEvent(), {}, {
      client: database({ program: familyProgram(), entitlements: activeEntitlement(), adventures: [PREMIUM_ROW, DRAFT_ROW] }),
      env: ENV,
      now: NOW,
      requireAdmin: null,
    });
    const entitledBody = JSON.parse(entitled.body);
    expect(entitled.statusCode).toBe(200);
    expect(entitledBody.modules.map((row) => row.title)).toEqual(['Secret mission week']);

    const missing = await adventures.handler(familyEvent(), {}, {
      client: database({ program: familyProgram(), entitlements: [], adventures: [PREMIUM_ROW] }),
      env: ENV,
      now: NOW,
      requireAdmin: null,
    });
    expect(missing.statusCode).toBe(403);
    expect(missing.body).not.toContain('Secret mission');

    const expired = await adventures.handler(familyEvent(), {}, {
      client: database({
        program: familyProgram(),
        entitlements: [{ kind: 'bundle_included', status: 'active', ends_at: '2026-12-10T00:00:00Z', promise_source: null }],
        adventures: [PREMIUM_ROW],
      }),
      env: ENV,
      now: new Date('2026-12-11T00:00:00Z'),
      requireAdmin: null,
    });
    expect(expired.statusCode).toBe(403);
    expect(expired.body).not.toContain('Secret mission');

    const camp = await adventures.handler({
      httpMethod: 'GET',
      headers: {
        'x-camp-program-id': CAMP_ID,
        'x-camp-program-code': 'CAMP-A',
        'x-camp-access-code': 'CAMP-CODE',
        ...RUNTIME_HEADERS,
      },
      rawQuery: 'scope=all',
    }, {}, {
      client: database({ program: campProgram(), adventures: [PREMIUM_ROW, DRAFT_ROW] }),
      env: ENV,
      now: NOW,
      requireAdmin: null,
    });
    expect(camp.statusCode).toBe(200);
    expect(JSON.parse(camp.body).modules).toHaveLength(2);
  });

  test('keeps authorized reads available while the gate is off and blocks family writes', async () => {
    const open = await adventures.handler(familyEvent(), {}, {
      client: database({ program: familyProgram(), entitlements: [], adventures: [PREMIUM_ROW] }),
      env: OPEN_ENV,
      now: NOW,
      requireAdmin: null,
    });
    expect(open.statusCode).toBe(200);
    expect(JSON.parse(open.body).modules).toHaveLength(1);

    const write = await adventures.handler(familyEvent('POST'), {}, {
      client: database({ program: familyProgram(), entitlements: activeEntitlement(), adventures: [PREMIUM_ROW] }),
      env: ENV,
      now: NOW,
      requireAdmin: null,
    });
    expect(write.statusCode).toBe(401);
    expect(JSON.parse(write.body).code).toBe('admin_session_required');
  });

  test('lets an owned student read and update a play session, and denies another student', async () => {
    const token = signStudentPlay(STUDENT_ID, ENV, NOW);
    const participant = {
      id: STUDENT_ID,
      role: 'student',
      program_code: 'CAMP-A',
      first_name: 'Alex',
      student_pin_enabled: true,
    };
    const owned = {
      id: SESSION_ID,
      child_id: STUDENT_ID,
      participant_id: STUDENT_ID,
      organization_id: CAMP_ID,
      session_source: 'future_child_pin',
      status: 'active',
      resume_payload: { route: '/play' },
    };
    const read = await sessions.handler({
      httpMethod: 'GET',
      headers: { cookie: `cc_student_play=${token}`, ...RUNTIME_HEADERS },
      rawQuery: `sessionId=${SESSION_ID}`,
    }, {}, {
      client: database({ program: campProgram(), participant, session: owned }),
      now: NOW,
    });
    expect(read.statusCode).toBe(200);
    expect(JSON.parse(read.body).session.id).toBe(SESSION_ID);

    const denied = await sessions.handler({
      httpMethod: 'GET',
      headers: { cookie: `cc_student_play=${token}`, ...RUNTIME_HEADERS },
      rawQuery: `sessionId=${SESSION_ID}`,
    }, {}, {
      client: database({
        program: campProgram(),
        participant,
        session: { ...owned, child_id: OTHER_STUDENT_ID, participant_id: OTHER_STUDENT_ID, resume_payload: { route: 'other-child-secret' } },
      }),
      now: NOW,
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.body).not.toContain('other-child-secret');

    const client = database({ program: campProgram(), participant, session: owned });
    const update = await sessions.handler({
      httpMethod: 'PATCH',
      headers: { cookie: `cc_student_play=${token}`, ...RUNTIME_HEADERS },
      rawQuery: `sessionId=${SESSION_ID}`,
      body: JSON.stringify({ action: 'activity', resumePayload: { route: '/play/next' } }),
    }, {}, { client, now: NOW });
    expect(update.statusCode).toBe(200);
    expect(client.calls).toContain('kid_play_sessions:update');
  });

  test('rejects anonymous play-session reads, inserts, and updates', async () => {
    const client = database({
      program: familyProgram(),
      session: { id: SESSION_ID, resume_payload: { route: 'hidden-session' } },
    });
    const read = await sessions.handler({ httpMethod: 'GET', headers: { ...RUNTIME_HEADERS }, rawQuery: `sessionId=${SESSION_ID}` }, {}, { client });
    const write = await sessions.handler({
      httpMethod: 'POST',
      headers: { ...RUNTIME_HEADERS },
      body: JSON.stringify({ action: 'student_launch', participantId: STUDENT_ID }),
    }, {}, { client });
    const update = await sessions.handler({
      httpMethod: 'PATCH',
      headers: { ...RUNTIME_HEADERS },
      rawQuery: `sessionId=${SESSION_ID}`,
      body: JSON.stringify({ action: 'activity' }),
    }, {}, { client });
    expect(read.statusCode).toBe(401);
    expect(write.statusCode).toBe(401);
    expect(update.statusCode).toBe(401);
    expect(read.body).not.toContain('hidden-session');
    expect(client.calls).not.toContain('kid_play_sessions:insert');
    expect(client.calls).not.toContain('kid_play_sessions:update');
  });
});
