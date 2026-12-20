const {
  handlePortalCodeRecovery,
  PUBLIC_CODE_FAILURE,
  PUBLIC_REQUEST_MESSAGE,
} = require('../../../netlify/functions/portal-code-recovery');
const {
  createMemoryPortalRecoveryStore,
  hashPortalRecoveryCode,
} = require('../../../netlify/functions/_lib/portalCodeRecovery');

const START = new Date('2026-12-19T16:00:00.000Z');
const ENV = { ACADEMY_CLAIM_CODE_KEY: 'unit-test-portal-recovery-key' };
const CODE = '12345678';

function program(overrides = {}) {
  return {
    id: 'program-camp',
    program_name: 'Browser Camp',
    program_code: 'CAMP-BROWSER',
    program_type: 'camp',
    admin_first_name: 'Facilitator',
    admin_email: 'facilitator.browser@example.test',
    estimated_students: 3,
    age_range: 'Mixed Ages',
    group_name: 'Browser Camp',
    family_access_code: 'CAMP-BROWSER-FAMILY',
    facilitator_access_code: 'CAMP-BROWSER-FAC',
    pricing_tier: 'camp',
    payment_status: 'paid',
    pilot_status: 'active',
    agreed_at: '',
    created_at: START.toISOString(),
    ...overrides,
  };
}

function harness(programs = [program()]) {
  const state = { programs, sends: [] };
  const store = createMemoryPortalRecoveryStore();
  return {
    state,
    store,
    deps(extra = {}) {
      return {
        skipRuntimeCheck: true,
        skipOriginCheck: true,
        programs: state.programs,
        store,
        now: START,
        code: CODE,
        env: ENV,
        mailer: {
          async sendVerification(input) {
            state.sends.push(input);
            return { success: true };
          },
        },
        ...extra,
      };
    },
  };
}

function post(tools, body = {}, extra) {
  return handlePortalCodeRecovery({
    httpMethod: 'POST',
    headers: {},
    body: JSON.stringify({
      action: 'request',
      programName: 'Browser Camp',
      adminEmail: 'facilitator.browser@example.test',
      ...body,
    }),
  }, tools.deps(extra));
}

describe('portal code recovery', () => {
  test('request never returns access codes and uses a generic message', async () => {
    const tools = harness();
    const known = await post(tools);
    const unknown = await post(tools, { adminEmail: 'missing@example.test' });
    const knownBody = JSON.parse(known.body);
    const unknownBody = JSON.parse(unknown.body);

    expect(known.statusCode).toBe(200);
    expect(unknown.statusCode).toBe(200);
    expect(knownBody.message).toBe(PUBLIC_REQUEST_MESSAGE);
    expect(unknownBody.message).toBe(PUBLIC_REQUEST_MESSAGE);
    expect(knownBody.match).toBeUndefined();
    expect(unknownBody.match).toBeUndefined();
    expect(JSON.stringify(knownBody)).not.toContain('CAMP-BROWSER-FAC');
    expect(JSON.stringify(knownBody)).not.toContain('CAMP-BROWSER-FAMILY');
    expect(tools.state.sends).toHaveLength(1);
    expect(tools.state.sends[0].code).toBe(CODE);
  });

  test('legitimate confirmation returns recovered program access once', async () => {
    const tools = harness();
    await post(tools);
    const confirmed = await post(tools, { action: 'confirm', code: CODE });
    const body = JSON.parse(confirmed.body);
    expect(body.status).toBe('verified');
    expect(body.match.program.facilitatorAccessCode).toBe('CAMP-BROWSER-FAC');

    const replay = await post(tools, { action: 'confirm', code: CODE });
    const replayBody = JSON.parse(replay.body);
    expect(replayBody.status).toBe('invalid');
    expect(replayBody.message).toBe(PUBLIC_CODE_FAILURE);
    expect(replayBody.match).toBeNull();
  });

  test('invalid and expired codes fail closed', async () => {
    const tools = harness();
    await post(tools);
    const invalid = await post(tools, { action: 'confirm', code: '00000000' });
    expect(JSON.parse(invalid.body).status).toBe('invalid');

    const expired = await post(tools, { action: 'confirm', code: CODE }, {
      now: new Date(START.getTime() + 11 * 60 * 1000),
    });
    expect(JSON.parse(expired.body).status).toBe('invalid');
  });

  test('cross-program confirmation cannot reuse another program code', async () => {
    const tools = harness([
      program(),
      program({
        id: 'program-other',
        program_name: 'Other Camp',
        program_code: 'CAMP-OTHER',
        family_access_code: 'CAMP-OTHER-FAMILY',
        facilitator_access_code: 'CAMP-OTHER-FAC',
      }),
    ]);
    await post(tools);
    const crossed = await post(tools, {
      action: 'confirm',
      programName: 'Other Camp',
      code: CODE,
    });
    const body = JSON.parse(crossed.body);
    expect(body.status).toBe('invalid');
    expect(JSON.stringify(body)).not.toContain('CAMP-OTHER-FAC');
  });

  test('attempt limit consumes the recovery after repeated failures', async () => {
    const tools = harness();
    await post(tools);
    for (let i = 0; i < 5; i += 1) {
      await post(tools, { action: 'confirm', code: '00000000' });
    }
    const exhausted = await post(tools, { action: 'confirm', code: CODE });
    expect(JSON.parse(exhausted.body).status).toBe('invalid');
    expect(hashPortalRecoveryCode(CODE, ENV)).toHaveLength(64);
  });
});
