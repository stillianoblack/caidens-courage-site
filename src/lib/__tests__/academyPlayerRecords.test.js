const fs = require('fs');
const path = require('path');
const { signStudentPlay } = require('../../../netlify/functions/_lib/academyAccess');
const records = require('../../../netlify/functions/academy-player-records');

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
        upsert: (row, options) => {
          calls.push(`${table}:upsert`);
          calls.push({ row, options });
          return Promise.resolve({ error: null });
        },
        maybeSingle: async () => {
          if (table === 'pilot_programs') return { data: state.program || null, error: null };
          if (table === 'participants') return { data: state.participant || null, error: null };
          if (table === 'player_wallets') return { data: state.wallet || null, error: null };
          return { data: null, error: null };
        },
        then: (resolve, reject) => Promise.resolve(
          table === 'academy_entitlements'
            ? { data: state.entitlements || [], error: null }
            : table === 'player_progress'
              ? { data: state.progress || [], error: null }
              : table === 'player_badges'
                ? { data: state.badges || [], error: null }
                : { data: [], error: null },
        ).then(resolve, reject),
      };
      return api;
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

function ownStudent() {
  return { id: STUDENT_ID, role: 'student', program_code: 'FAM-A', student_pin_enabled: true };
}

const RUNTIME_HEADERS = {
  'x-cc-deploy-context': 'production',
  'x-cc-supabase-project': 'bnopaocdqkknjzmmkaen',
};

function familyHeaders() {
  return {
    'x-family-program-code': 'FAM-A',
    'x-family-access-code': 'CODE-A',
    ...RUNTIME_HEADERS,
  };
}

function read(file) {
  return fs.readFileSync(path.join(process.cwd(), file), 'utf8');
}

function progressRow(participantId, missionId) {
  return {
    id: 'progress-1',
    participant_id: participantId,
    week_id: 'week-1',
    mission_id: missionId,
    mission_title: `${missionId} title`,
    coins_earned: 10,
    completed_at: '2026-11-01T00:00:00Z',
  };
}

describe('academy player records', () => {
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

  test('prepares a non-destructive player-record migration and keeps the gate off', () => {
    const sql = read('supabase/migrations/20261111_close_anonymous_player_records.sql');
    expect(sql).toContain('revoke all privileges on table public.player_progress from public, anon, authenticated');
    expect(sql).toContain('revoke all privileges on table public.player_wallets from public, anon, authenticated');
    expect(sql).toContain('revoke all privileges on table public.player_badges from public, anon, authenticated');
    expect(sql).toContain('grant select, insert, update on table public.player_progress to service_role');
    expect(sql).toContain('drop policy if exists "player_progress_anon_select"');
    expect(sql).toContain('drop policy if exists "player_wallets_anon_update"');
    expect(sql).toContain('drop policy if exists "player_badges_anon_insert"');
    expect(sql).not.toMatch(/\b(delete|update)\s+from\b/i);
    expect(sql).toContain('Does not enable ACADEMY_MEMBERSHIP_GATE_ENABLED');
    expect(read('netlify/functions/_lib/academyMembership.js')).toContain("=== 'true'");
  });

  test('moves browser progress, wallet, and badge access to the server', () => {
    [
      'src/lib/completeMissionWithSupabase.ts',
      'src/lib/missionRewardClaimService.ts',
      'src/lib/rewardClaimService.ts',
      'src/lib/participantQuestService.ts',
      'src/lib/monthlyChallengeProgress.ts',
      'src/lib/characterDiscoveryService.ts',
      'src/lib/playerInventoryModel.ts',
      'src/lib/familyPlayerProgressDisplay.ts',
      'src/lib/getCourageInTheDarkProgress.ts',
      'src/lib/adventureWeekProgress.ts',
      'src/hooks/useFocusCoinWallet.ts',
    ].forEach((file) => {
      const source = read(file);
      expect(source).not.toContain(".from('player_progress')");
      expect(source).not.toContain(".from('player_wallets')");
      expect(source).not.toContain(".from('player_badges')");
    });
    expect(read('src/lib/supabaseClient.js')).not.toContain('SERVICE_ROLE');
    expect(read('src/lib/playerRecordApi.ts')).not.toContain('adminAuth');
  });

  test('denies anonymous and cross-student reads and writes', async () => {
    const client = database({
      progress: [progressRow(OTHER_STUDENT_ID, 'secret-mission')],
      wallet: { participant_id: OTHER_STUDENT_ID, total_coins: 40, updated_at: null },
    });
    const anonymous = await records.handler({ httpMethod: 'GET', headers: {}, rawQuery: `participantId=${STUDENT_ID}` }, {}, {
      client,
      env: OPEN_ENV,
      now: NOW,
    });
    expect(anonymous.statusCode).toBe(401);
    expect(anonymous.body).not.toContain('secret-mission');
    expect(client.calls).toEqual([]);

    const cross = await records.handler({
      httpMethod: 'GET',
      headers: familyHeaders(),
      rawQuery: `participantId=${OTHER_STUDENT_ID}`,
    }, {}, {
      client: database({
        program: familyProgram(),
        participant: { id: OTHER_STUDENT_ID, role: 'student', program_code: 'OTHER' },
        progress: [progressRow(OTHER_STUDENT_ID, 'secret-mission')],
      }),
      env: ENV,
      now: NOW,
    });
    expect(cross.statusCode).toBe(403);
    expect(cross.body).not.toContain('secret-mission');

    const write = await records.handler({
      httpMethod: 'POST',
      headers: {},
      body: JSON.stringify({ participantId: STUDENT_ID, record: 'wallet', totalCoins: 99 }),
    }, {}, { client, env: OPEN_ENV, now: NOW });
    expect(write.statusCode).toBe(401);
    expect(client.calls).toEqual([]);
  });

  test('allows a family, a student, and a camp to use their own records', async () => {
    const owned = {
      program: familyProgram(),
      participant: ownStudent(),
      progress: [
        progressRow(STUDENT_ID, 'own-mission'),
        progressRow(OTHER_STUDENT_ID, 'secret-mission'),
      ],
      wallet: { participant_id: STUDENT_ID, total_coins: 12, updated_at: '2026-11-01T00:00:00Z' },
      badges: [{ participant_id: STUDENT_ID, badge_name: 'Own Badge', week_id: 'week-1', mission_id: 'own-mission' }],
    };
    const family = await records.handler({
      httpMethod: 'GET',
      headers: familyHeaders(),
      rawQuery: `participantId=${STUDENT_ID}`,
    }, {}, { client: database(owned), env: ENV, now: NOW });
    const familyBody = JSON.parse(family.body);
    expect(family.statusCode).toBe(200);
    expect(familyBody.progress.map((row) => row.mission_id)).toEqual(['own-mission']);
    expect(familyBody.wallet.total_coins).toBe(12);
    expect(familyBody.badges.map((row) => row.badge_name)).toEqual(['Own Badge']);
    expect(family.body).not.toContain('secret-mission');

    const cookie = signStudentPlay(STUDENT_ID, ENV, NOW);
    const student = await records.handler({
      httpMethod: 'POST',
      headers: { cookie: `cc_student_play=${cookie}`, ...RUNTIME_HEADERS },
      body: JSON.stringify({
        participantId: STUDENT_ID,
        record: 'progress',
        weekId: 'week-1',
        missionId: 'own-mission',
        characterId: 'caiden',
        missionTitle: 'Courage by the Bridge',
        characterName: 'Caiden',
        coinsEarned: 5,
      }),
    }, {}, {
      client: database({ program: campProgram(), participant: { ...ownStudent(), program_code: 'CAMP-A' } }),
      env: ENV,
      now: NOW,
    });
    expect(student.statusCode).toBe(200);

    const campClient = database({
      program: campProgram(),
      participant: { id: STUDENT_ID, role: 'student', program_code: 'CAMP-A' },
    });
    const camp = await records.handler({
      httpMethod: 'POST',
      headers: {
        'x-camp-program-id': CAMP_ID,
        'x-camp-program-code': 'CAMP-A',
        'x-camp-access-code': 'CAMP-CODE',
        ...RUNTIME_HEADERS,
      },
      body: JSON.stringify({
        participantId: STUDENT_ID,
        record: 'badge',
        weekId: 'week-1',
        missionId: 'camp-mission',
        badgeName: 'Camp Badge',
      }),
    }, {}, { client: campClient, env: ENV, now: NOW });
    expect(camp.statusCode).toBe(200);
    const badgeWrite = campClient.calls.find((call) => call && call.options);
    expect(badgeWrite.options).toEqual({ onConflict: 'participant_id,badge_name', ignoreDuplicates: true });
    expect(badgeWrite.row.participant_id).toBe(STUDENT_ID);
    expect(badgeWrite.row.badge_name).toBe('Camp Badge');
  });

  test('saves a badge once, repeats it without moving ownership, and saves a quest chest', async () => {
    const owned = {
      program: familyProgram(),
      participant: ownStudent(),
    };
    const badgeBody = {
      participantId: STUDENT_ID,
      record: 'badge',
      weekId: 'week-1',
      missionId: 'quest-monthly-focus-flame-badge',
      badgeName: 'Focus Flame Badge',
    };
    const firstClient = database(owned);
    const first = await records.handler({
      httpMethod: 'POST',
      headers: familyHeaders(),
      body: JSON.stringify(badgeBody),
    }, {}, { client: firstClient, env: OPEN_ENV, now: NOW });
    const repeatClient = database(owned);
    const repeat = await records.handler({
      httpMethod: 'POST',
      headers: familyHeaders(),
      body: JSON.stringify(badgeBody),
    }, {}, { client: repeatClient, env: OPEN_ENV, now: NOW });
    expect(first.statusCode).toBe(200);
    expect(repeat.statusCode).toBe(200);
    for (const client of [firstClient, repeatClient]) {
      const write = client.calls.find((call) => call && call.options);
      expect(write.options.onConflict).toBe('participant_id,badge_name');
      expect(write.options.ignoreDuplicates).toBe(true);
      expect(write.row.participant_id).toBe(STUDENT_ID);
      expect(write.row.badge_name).toBe('Focus Flame Badge');
    }

    const chestClient = database(owned);
    const chestBody = {
      participantId: STUDENT_ID,
      record: 'progress',
      weekId: 'week-1',
      missionId: 'quest-weekly-explorer-chest',
      characterId: 'complete_week_missions',
      missionTitle: 'Weekly Quest',
      characterName: 'Explorer Chest',
      rewardItem: 'Explorer Chest',
      coinsEarned: 0,
    };
    const chest = await records.handler({
      httpMethod: 'POST',
      headers: familyHeaders(),
      body: JSON.stringify(chestBody),
    }, {}, { client: chestClient, env: OPEN_ENV, now: NOW });
    const chestRepeat = await records.handler({
      httpMethod: 'POST',
      headers: familyHeaders(),
      body: JSON.stringify(chestBody),
    }, {}, { client: chestClient, env: OPEN_ENV, now: NOW });
    expect(chest.statusCode).toBe(200);
    expect(chestRepeat.statusCode).toBe(200);
    const chestWrite = chestClient.calls.find((call) => call && call.row && call.row.mission_id === 'quest-weekly-explorer-chest');
    expect(chestWrite.options).toEqual({ onConflict: 'participant_id,mission_id', ignoreDuplicates: true });
    expect(chestWrite.row).toEqual(expect.objectContaining({
      participant_id: STUDENT_ID,
      character_id: 'complete_week_missions',
      mission_title: 'Weekly Quest',
      character_name: 'Explorer Chest',
    }));

    const missing = await records.handler({
      httpMethod: 'POST',
      headers: familyHeaders(),
      body: JSON.stringify({
        participantId: STUDENT_ID,
        record: 'progress',
        weekId: 'week-1',
        missionId: 'quest-weekly-explorer-chest',
        coinsEarned: 0,
      }),
    }, {}, { client: database(owned), env: OPEN_ENV, now: NOW });
    expect(missing.statusCode).toBe(400);
    expect(JSON.parse(missing.body).code).toBe('progress_identity_required');

    const missionClient = database(owned);
    const mission = await records.handler({
      httpMethod: 'POST',
      headers: familyHeaders(),
      body: JSON.stringify({
        participantId: STUDENT_ID,
        record: 'progress',
        weekId: 'week-1',
        missionId: 'courage-by-the-bridge',
        characterId: 'caiden',
        missionTitle: 'Courage by the Bridge',
        characterName: 'Caiden',
        coinsEarned: 10,
      }),
    }, {}, { client: missionClient, env: OPEN_ENV, now: NOW });
    expect(mission.statusCode).toBe(200);
    const missionWrite = missionClient.calls.find((call) => call && call.row);
    expect(missionWrite.row.character_id).toBe('caiden');
    expect(missionWrite.row.mission_title).toBe('Courage by the Bridge');
    expect(missionWrite.row.character_name).toBe('Caiden');

    const walletClient = database(owned);
    const wallet = await records.handler({
      httpMethod: 'POST',
      headers: familyHeaders(),
      body: JSON.stringify({ participantId: STUDENT_ID, record: 'wallet', totalCoins: 18 }),
    }, {}, { client: walletClient, env: OPEN_ENV, now: NOW });
    expect(wallet.statusCode).toBe(200);
    const walletWrite = walletClient.calls.find((call) => call && call.row);
    expect(walletWrite.options.onConflict).toBe('participant_id');
    expect(walletWrite.row).toEqual(expect.objectContaining({
      participant_id: STUDENT_ID,
      total_coins: 18,
    }));
    expect(read('src/lib/participantQuestService.ts')).toContain('character_id: questKey');
    expect(read('src/lib/participantQuestService.ts')).toContain('mission_title: questTitle');
    expect(read('src/lib/participantQuestService.ts')).toContain('character_name: rewardLabel');
    expect(read('netlify/functions/academy-player-records.js')).not.toContain("from('academy_entitlements')");
  });

  test('keeps saved progress after expiry and blocks a new reward while the gate is on', async () => {
    const expired = {
      program: familyProgram(),
      participant: ownStudent(),
      entitlements: [{ kind: 'bundle_included', status: 'active', ends_at: '2026-12-10T00:00:00Z', promise_source: null }],
      progress: [progressRow(STUDENT_ID, 'saved-mission')],
      wallet: { participant_id: STUDENT_ID, total_coins: 8, updated_at: null },
    };
    const read = await records.handler({
      httpMethod: 'GET',
      headers: familyHeaders(),
      rawQuery: `participantId=${STUDENT_ID}`,
    }, {}, { client: database(expired), env: ENV, now: new Date('2026-12-11T00:00:00Z') });
    expect(read.statusCode).toBe(200);
    expect(JSON.parse(read.body).progress[0].mission_id).toBe('saved-mission');
    expect(JSON.parse(read.body).progressRetained).toBe(true);

    const writeClient = database(expired);
    const write = await records.handler({
      httpMethod: 'POST',
      headers: familyHeaders(),
      body: JSON.stringify({ participantId: STUDENT_ID, record: 'wallet', totalCoins: 80 }),
    }, {}, { client: writeClient, env: ENV, now: new Date('2026-12-11T00:00:00Z') });
    expect(write.statusCode).toBe(403);
    expect(writeClient.calls).toEqual([]);

    const openClient = database({ program: familyProgram(), participant: ownStudent() });
    const open = await records.handler({
      httpMethod: 'POST',
      headers: familyHeaders(),
      body: JSON.stringify({ participantId: STUDENT_ID, record: 'wallet', totalCoins: 8 }),
    }, {}, { client: openClient, env: OPEN_ENV, now: NOW });
    expect(open.statusCode).toBe(200);
    expect(openClient.calls.some((call) => call === 'player_wallets:upsert')).toBe(true);
  });

  test('does not accept a program code as proof of ownership', async () => {
    const client = database({ program: familyProgram(), participant: ownStudent() });
    const response = await records.handler({
      httpMethod: 'POST',
      headers: familyHeaders(),
      body: JSON.stringify({ participantId: STUDENT_ID, programCode: 'FAM-A', record: 'wallet', totalCoins: 1 }),
    }, {}, { client, env: OPEN_ENV, now: NOW });
    expect(response.statusCode).toBe(400);
    expect(client.calls).toEqual([]);
  });
});
