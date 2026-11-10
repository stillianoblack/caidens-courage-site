const {
  authorizeAcademyActor,
  enforcePremiumAccess,
  loadAcademyDecision,
  publicDecision,
  signStudentPlay,
  studentPlayCookie,
  readStudentPlay,
} = require('../../../netlify/functions/_lib/academyAccess');
const { handler } = require('../../../netlify/functions/academy-membership-status');

const FAMILY_ID = '9c247ffd-5b8f-4bf5-8ea9-c9958e017089';
const STUDENT_ID = '11111111-1111-4111-8111-111111111111';
const ENV = {
  ACADEMY_MEMBERSHIP_GATE_ENABLED: 'true',
  ACADEMY_CLAIM_CODE_KEY: 'test-student-session-key',
};
const NOW = new Date('2026-11-10T00:00:00Z');

function database(state) {
  return {
    from(table) {
      const api = {
        select: () => api,
        eq: () => api,
        neq: () => api,
        maybeSingle: async () => {
          if (table === 'pilot_programs') return { data: state.program, error: state.programError || null };
          if (table === 'participants') return { data: state.participant, error: state.participantError || null };
          return { data: null, error: null };
        },
        then: (resolve, reject) => Promise.resolve(
          table === 'academy_entitlements'
            ? { data: state.entitlements || [], error: state.entitlementError || null }
            : { data: state.program ? [state.program] : [], error: null },
        ).then(resolve, reject),
      };
      return api;
    },
  };
}

function familyProgram(overrides = {}) {
  return {
    id: FAMILY_ID,
    program_code: 'FAM-A',
    program_type: 'independent_family',
    family_access_code: 'CODE-A',
    pilot_status: 'active',
    created_at: '2026-11-01T00:00:00Z',
    ...overrides,
  };
}

describe('academy access contract', () => {
  test('keeps premium operations open while the gate is off', async () => {
    const decision = await enforcePremiumAccess(database({}), familyProgram(), {});
    expect(decision).toBeNull();
  });

  test('allows an active family entitlement and denies a missing or expired one', async () => {
    const active = await loadAcademyDecision(database({
      program: familyProgram(),
      entitlements: [{ kind: 'bundle_included', status: 'active', ends_at: '2027-02-08T04:04:02.027Z', promise_source: null }],
    }), familyProgram(), ENV, NOW);
    expect(active).toMatchObject({ allowed: true, reason: 'bundle_included', progressRetained: true });

    const missing = await loadAcademyDecision(database({
      program: familyProgram(),
      entitlements: [],
    }), familyProgram(), ENV, NOW);
    expect(missing).toMatchObject({ allowed: false, reason: 'membership_required', progressRetained: true });

    const expired = await loadAcademyDecision(database({
      program: familyProgram(),
      entitlements: [{ kind: 'bundle_included', status: 'active', ends_at: '2026-12-10T00:00:00Z', promise_source: null }],
    }), familyProgram(), ENV, new Date('2026-12-11T00:00:00Z'));
    expect(expired).toMatchObject({ allowed: false, reason: 'membership_expired', progressRetained: true });
  });

  test('does not grant complimentary access when the cutoff is absent', async () => {
    const decision = await loadAcademyDecision(database({
      program: familyProgram({ created_at: '2020-01-01T00:00:00Z' }),
      entitlements: [],
    }), familyProgram(), ENV, NOW);
    expect(decision.reason).toBe('membership_required');
  });

  test('classifies the family program type as a family account and keeps camps authorized', async () => {
    const family = await loadAcademyDecision(database({
      program: familyProgram({ program_type: 'family' }),
      entitlements: [],
    }), familyProgram({ program_type: 'family' }), ENV, NOW);
    expect(family.reason).toBe('membership_required');

    const camp = await loadAcademyDecision(database({
      program: familyProgram({ program_type: 'Camp / Youth Program' }),
    }), familyProgram({ program_type: 'Camp / Youth Program' }), ENV, NOW);
    expect(camp).toMatchObject({ allowed: true, reason: 'authorized_program' });
  });

  test('fails closed for an independent family when the entitlement read is unavailable', async () => {
    const decision = await enforcePremiumAccess(database({
      program: familyProgram(),
      entitlementError: { message: 'unavailable' },
    }), familyProgram(), ENV, NOW);
    expect(decision).toMatchObject({ status: 503, code: 'academy_access_required', progressRetained: true });
  });

  test('resolves a student from the signed play cookie and rejects a different participant', async () => {
    const token = signStudentPlay(STUDENT_ID, ENV, NOW);
    const event = { headers: { cookie: studentPlayCookie(token, true) } };
    const student = await authorizeAcademyActor(event, database({
      participant: {
        id: STUDENT_ID,
        role: 'student',
        program_code: 'CAMP-1',
        first_name: 'Alex',
        nickname: '',
        grade_level: '3',
        student_pin_enabled: true,
      },
      program: familyProgram({ program_code: 'CAMP-1', program_type: 'Camp / Youth Program' }),
    }), ENV, NOW);
    expect(student.actor).toBe('student');
    expect(student.program.program_type).toBe('Camp / Youth Program');

    const mismatch = readStudentPlay(event, ENV, new Date('2026-11-12T00:00:00Z'));
    expect(mismatch.status).toBe(401);
  });

  test('status responses omit personal data and require an account when the gate is on', async () => {
    const open = await handler({ httpMethod: 'POST', headers: {}, body: '{}' }, {}, { env: {} });
    expect(JSON.parse(open.body)).toMatchObject({ enforced: false, allowed: true, reason: 'gate_disabled' });
    expect(open.body).not.toContain('parentEmail');
    expect(open.body).not.toContain('@');

    const denied = await handler({ httpMethod: 'POST', headers: {}, body: '{}' }, {}, {
      env: ENV,
      now: NOW,
      client: database({}),
    });
    expect(denied.statusCode).toBe(401);
    expect(JSON.parse(denied.body)).toEqual({ error: 'membership_unavailable', progressRetained: true });

    const program = familyProgram();
    const priorEnv = process.env;
    process.env = {
      ...priorEnv,
      CONTEXT: 'deploy-preview',
      REACT_APP_SUPABASE_EXPECTED_PROJECT_REF: 'staging-project',
      PRODUCTION_SUPABASE_PROJECT_REF: 'bnopaocdqkknjzmmkaen',
    };
    const allowed = await handler({
      httpMethod: 'POST',
      headers: {
        'x-family-program-code': 'FAM-A',
        'x-family-access-code': 'CODE-A',
        'x-cc-deploy-context': 'deploy-preview',
        'x-cc-supabase-project': 'staging-project',
      },
      body: '{}',
    }, {}, {
      env: ENV,
      now: NOW,
      client: database({
        program,
        entitlements: [{ kind: 'bundle_included', status: 'active', ends_at: '2027-02-08T04:04:02.027Z', promise_source: null }],
      }),
    });
    const payload = JSON.parse(allowed.body);
    expect(payload).toMatchObject({ allowed: true, audience: 'family', progressRetained: true });
    expect(payload.parentEmail).toBeUndefined();
    expect(Object.keys(payload).sort()).toEqual(['allowed', 'audience', 'enforced', 'expiresAt', 'progressRetained', 'reason']);
    expect(publicDecision(payload, 'student').audience).toBe('student');
    process.env = priorEnv;
  });
});
