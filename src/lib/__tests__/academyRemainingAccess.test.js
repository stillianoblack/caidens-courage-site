const fs = require('fs');
const path = require('path');
const { signStudentPlay } = require('../../../netlify/functions/_lib/academyAccess');
const { requireAdmin } = require('../../../netlify/functions/_lib/adminAuth');
const months = require('../../../netlify/functions/academy-adventure-months');
const assets = require('../../../netlify/functions/academy-adventure-asset');
const rewards = require('../../../netlify/functions/academy-reward-claims');
const adventures = require('../../../netlify/functions/academy-adventures');

const FAMILY_ID = '9c247ffd-5b8f-4bf5-8ea9-c9958e017089';
const CAMP_ID = '8b136eec-4a7e-4ae4-8d98-b8847d906078';
const STUDENT_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_STUDENT_ID = '22222222-2222-4222-8222-222222222222';
const ENV = {
  ACADEMY_MEMBERSHIP_GATE_ENABLED: 'true',
  ACADEMY_CLAIM_CODE_KEY: 'test-student-session-key',
};
const OPEN_ENV = { ACADEMY_CLAIM_CODE_KEY: 'test-student-session-key' };
const NOW = new Date('2026-11-10T00:00:00Z');

function database(state = {}) {
  const calls = [];
  const client = {
    calls,
    from(table) {
      const api = {
        select: () => api,
        eq: () => api,
        neq: () => api,
        order: () => api,
        update: () => api,
        insert: () => api,
        upsert: () => {
          calls.push(`${table}:upsert`);
          return Promise.resolve({ error: null });
        },
        maybeSingle: async () => {
          if (table === 'pilot_programs') return { data: state.program || null, error: null };
          if (table === 'participants') return { data: state.participant || null, error: null };
          if (table === 'adventure_months') return { data: state.writtenMonth || null, error: null };
          if (table === 'adventures') return { data: state.writtenModule || null, error: null };
          return { data: null, error: null };
        },
        then: (resolve, reject) => Promise.resolve(
          table === 'academy_entitlements'
            ? { data: state.entitlements || [], error: null }
            : table === 'adventure_months'
              ? { data: state.months || [], error: null }
              : table === 'player_reward_claims'
                ? { data: state.claims || [], error: null }
                : { data: [], error: null },
        ).then(resolve, reject),
      };
      return api;
    },
    storage: {
      from() {
        return {
          createSignedUploadUrl: async (objectPath) => {
            calls.push('signed-upload');
            return {
              data: { signedUrl: 'https://example.test/sign', token: 'upload-token', path: objectPath },
              error: null,
            };
          },
        };
      },
    },
  };
  return client;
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

function familyHeaders() {
  return {
    'x-family-program-code': 'FAM-A',
    'x-family-access-code': 'CODE-A',
    'x-cc-deploy-context': 'production',
    'x-cc-supabase-project': 'bnopaocdqkknjzmmkaen',
  };
}

function read(file) {
  return fs.readFileSync(path.join(process.cwd(), file), 'utf8');
}

describe('remaining academy data access', () => {
  const previousKey = process.env.ACADEMY_CLAIM_CODE_KEY;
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
    if (previousContext == null) delete process.env.CONTEXT;
    else process.env.CONTEXT = previousContext;
    if (previousProductionRef == null) delete process.env.PRODUCTION_SUPABASE_PROJECT_REF;
    else process.env.PRODUCTION_SUPABASE_PROJECT_REF = previousProductionRef;
  });

  test('prepares SQL for months, uploads, and reward claims without removing public asset reads', () => {
    const sql = read('supabase/migrations/20261110_close_remaining_anonymous_academy_access.sql');
    expect(sql).toContain('revoke all privileges on table public.adventure_months from public, anon, authenticated');
    expect(sql).toContain('revoke all privileges on table public.player_reward_claims from public, anon, authenticated');
    expect(sql).toContain('drop policy if exists adventure_months_select_all');
    expect(sql).toContain('drop policy if exists "player_reward_claims_anon_all"');
    expect(sql).toContain('drop policy if exists "anon upload adventure asset files"');
    expect(sql).toContain('drop policy if exists "anon update adventure asset files"');
    expect(sql).not.toContain('public read adventure asset files');
    expect(sql).toContain('Does not enable ACADEMY_MEMBERSHIP_GATE_ENABLED');
    expect(typeof requireAdmin).toBe('function');
  });

  test('moves month, upload, and reward callers off anonymous browser writes', () => {
    expect(read('src/lib/adventureMonthService.ts')).not.toContain(".from('adventure_months')");
    expect(read('src/lib/adventureMonthService.ts')).toContain('academy-adventure-months');
    expect(read('src/lib/adventureModuleService.ts')).toContain('uploadToSignedUrl');
    expect(read('src/lib/adventureModuleService.ts')).not.toContain('.upload(path, file');
    expect(read('src/lib/characterDiscoveryService.ts')).not.toContain("from('player_reward_claims')");
    expect(read('src/lib/playerInventoryModel.ts')).not.toContain("from('player_reward_claims')");
    expect(read('src/lib/monthlyChallengeProgress.ts')).not.toContain("from('player_reward_claims')");
    expect(read('src/lib/rewardClaimService.ts')).not.toContain("from('player_reward_claims')");
    expect(read('src/lib/supabaseClient.js')).not.toContain('SERVICE_ROLE');
    expect(read('src/lib/academyActorHeaders.ts')).not.toContain('adminAuth');
  });

  test('denies anonymous premium month metadata and allows entitled, camp, and gate-off reads', async () => {
    const published = { id: 'm-1', month_title: 'Visible month', is_published: true, sort_order: 1 };
    const hidden = { id: 'm-2', month_title: 'Secret month metadata', is_published: false, sort_order: 2 };
    const rows = [published, hidden];
    const anonymous = await months.handler({ httpMethod: 'GET', headers: {}, rawQuery: 'scope=family' }, {}, {
      client: database({ months: rows }),
      env: ENV,
      now: NOW,
      requireAdmin: null,
    });
    expect(anonymous.statusCode).toBe(401);
    expect(anonymous.body).not.toContain('Secret month metadata');

    const entitled = await months.handler({ httpMethod: 'GET', headers: familyHeaders(), rawQuery: 'scope=family' }, {}, {
      client: database({
        program: familyProgram(),
        entitlements: [{ kind: 'bundle_included', status: 'active', ends_at: '2027-02-08T04:04:02.027Z', promise_source: null }],
        months: rows,
      }),
      env: ENV,
      now: NOW,
      requireAdmin: null,
    });
    expect(entitled.statusCode).toBe(200);
    expect(JSON.parse(entitled.body).months.map((row) => row.month_title)).toEqual(['Visible month']);

    const expired = await months.handler({ httpMethod: 'GET', headers: familyHeaders(), rawQuery: 'scope=family' }, {}, {
      client: database({
        program: familyProgram(),
        entitlements: [{ kind: 'bundle_included', status: 'active', ends_at: '2026-12-10T00:00:00Z', promise_source: null }],
        months: rows,
      }),
      env: ENV,
      now: new Date('2026-12-11T00:00:00Z'),
      requireAdmin: null,
    });
    expect(expired.statusCode).toBe(403);
    expect(expired.body).not.toContain('Secret month metadata');

    const camp = await months.handler({
      httpMethod: 'GET',
      headers: {
        'x-camp-program-id': CAMP_ID,
        'x-camp-program-code': 'CAMP-A',
        'x-camp-access-code': 'CAMP-CODE',
        'x-cc-deploy-context': 'production',
        'x-cc-supabase-project': 'bnopaocdqkknjzmmkaen',
      },
      rawQuery: 'scope=all',
    }, {}, {
      client: database({ program: campProgram(), months: rows }),
      env: ENV,
      now: NOW,
      requireAdmin: null,
    });
    expect(camp.statusCode).toBe(200);
    expect(JSON.parse(camp.body).months).toHaveLength(2);

    const open = await months.handler({ httpMethod: 'GET', headers: familyHeaders(), rawQuery: 'scope=family' }, {}, {
      client: database({ program: familyProgram(), months: rows }),
      env: OPEN_ENV,
      now: NOW,
      requireAdmin: null,
    });
    expect(open.statusCode).toBe(200);
    expect(JSON.parse(open.body).months).toHaveLength(1);
  });

  test('allows an admin to edit a module and sign an upload, and denies other uploads', async () => {
    const edited = await adventures.handler({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({ action: 'create', module: { title: 'Admin week', week_number: 1, status: 'active' } }),
    }, {}, {
      client: database({ writtenModule: { id: 'mod-1', title: 'Admin week', status: 'active', week_number: 1 } }),
      env: ENV,
      now: NOW,
      requireAdmin: async () => ({ context: { ok: true } }),
    });
    expect(edited.statusCode).toBe(200);
    expect(JSON.parse(edited.body).module.title).toBe('Admin week');

    const client = database();
    const upload = await assets.handler({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({ path: 'week-1/hero.png', contentType: 'image/png' }),
    }, {}, { client, requireAdmin: async () => ({ context: { ok: true } }) });
    expect(upload.statusCode).toBe(200);
    expect(JSON.parse(upload.body).token).toBe('upload-token');
    expect(upload.body).not.toContain('SERVICE_ROLE');
    expect(client.calls).toContain('signed-upload');

    const denied = await assets.handler({
      httpMethod: 'POST',
      headers: familyHeaders(),
      body: JSON.stringify({ path: 'week-1/hero.png', contentType: 'image/png' }),
    }, {}, { client: database(), requireAdmin: null });
    expect(denied.statusCode).toBe(401);
    const traversal = await assets.handler({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({ path: '../secret.pdf', contentType: 'application/pdf' }),
    }, {}, { client: database(), requireAdmin: async () => ({ context: { ok: true } }) });
    expect(traversal.statusCode).toBe(400);
  });

  test('enforces reward-claim ownership and keeps saved claims readable after expiry', async () => {
    const token = signStudentPlay(STUDENT_ID, ENV, NOW);
    const student = {
      id: STUDENT_ID,
      role: 'student',
      program_code: 'CAMP-A',
      first_name: 'Alex',
      student_pin_enabled: true,
    };
    const owned = await rewards.handler({
      httpMethod: 'GET',
      headers: { cookie: `cc_student_play=${token}` },
      rawQuery: `participantId=${STUDENT_ID}`,
    }, {}, {
      client: database({
        program: campProgram(),
        participant: student,
        claims: [{ participant_id: STUDENT_ID, reward_key: 'month:1:badge', reward_name: 'Own badge', claimed_at: '2026-11-01T00:00:00Z' }],
      }),
      env: ENV,
      now: NOW,
    });
    expect(owned.statusCode).toBe(200);
    expect(JSON.parse(owned.body).claims[0].reward_key).toBe('month:1:badge');

    const crossed = await rewards.handler({
      httpMethod: 'GET',
      headers: { cookie: `cc_student_play=${token}` },
      rawQuery: `participantId=${OTHER_STUDENT_ID}`,
    }, {}, {
      client: database({
        program: campProgram(),
        participant: student,
        claims: [{ participant_id: OTHER_STUDENT_ID, reward_key: 'secret', reward_name: 'Other student reward', claimed_at: null }],
      }),
      env: ENV,
      now: NOW,
    });
    expect(crossed.statusCode).toBe(403);
    expect(crossed.body).not.toContain('Other student reward');

    const saved = await rewards.handler({
      httpMethod: 'GET',
      headers: familyHeaders(),
      rawQuery: `participantId=${STUDENT_ID}`,
    }, {}, {
      client: database({
        program: familyProgram(),
        participant: { id: STUDENT_ID, role: 'student', program_code: 'FAM-A' },
        entitlements: [{ kind: 'bundle_included', status: 'active', ends_at: '2026-12-10T00:00:00Z', promise_source: null }],
        claims: [{ participant_id: STUDENT_ID, reward_key: 'month:1:badge', reward_name: 'Saved badge', claimed_at: null }],
      }),
      env: ENV,
      now: new Date('2026-12-11T00:00:00Z'),
    });
    expect(saved.statusCode).toBe(200);
    expect(JSON.parse(saved.body).claims[0].reward_name).toBe('Saved badge');

    const client = database({
      program: familyProgram(),
      participant: { id: STUDENT_ID, role: 'student', program_code: 'FAM-A' },
      entitlements: [{ kind: 'bundle_included', status: 'active', ends_at: '2026-12-10T00:00:00Z', promise_source: null }],
    });
    const write = await rewards.handler({
      httpMethod: 'POST',
      headers: familyHeaders(),
      body: JSON.stringify({ participantId: STUDENT_ID, rewardKey: 'month:2:badge', rewardName: 'New badge' }),
    }, {}, { client, env: ENV, now: new Date('2026-12-11T00:00:00Z') });
    expect(write.statusCode).toBe(403);
    expect(client.calls).not.toContain('player_reward_claims:upsert');

    const campWrite = await rewards.handler({
      httpMethod: 'POST',
      headers: { cookie: `cc_student_play=${token}` },
      body: JSON.stringify({ participantId: STUDENT_ID, rewardKey: 'month:1:badge', rewardName: 'Own badge' }),
    }, {}, {
      client: database({ program: campProgram(), participant: student }),
      env: ENV,
      now: NOW,
    });
    expect(campWrite.statusCode).toBe(200);

    const anonymous = await rewards.handler({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({ participantId: STUDENT_ID, rewardKey: 'month:1:badge', rewardName: 'Injected' }),
    }, {}, { client: database(), env: ENV, now: NOW });
    expect(anonymous.statusCode).toBe(401);
    expect(anonymous.body).not.toContain('Injected');
  });
});
