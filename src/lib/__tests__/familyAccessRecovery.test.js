const fs = require('fs');
const path = require('path');
const {
  handleFamilyAccessRecovery,
  PUBLIC_CODE_FAILURE,
  PUBLIC_DELIVERY_FAILURE,
  PUBLIC_REQUEST_MESSAGE,
  PUBLIC_VERIFIED,
} = require('../../../netlify/functions/family-access-recovery');
const {
  createMemoryFamilyRecoveryStore,
  createRequestLimiter,
  findEligibleAccount,
  hashFamilyRecoveryCode,
  readFamilyRecoveryCookie,
  readFamilyRecoverySession,
} = require('../../../netlify/functions/_lib/familyAccessRecovery');
const { familyAccessVerificationEmailText } = require('../../../netlify/functions/_lib/emailProvider');

const ORIGIN = 'https://caidens-courage-staging.netlify.app';
const CODE = '12345678';
const FAMILY_CODE = 'FAMILY-EXAMPLE-ONLY';
const START = new Date('2026-11-09T16:00:00.000Z');
const ENV = { ACADEMY_CLAIM_CODE_KEY: 'unit-test-family-recovery-key', URL: ORIGIN };

function account(overrides = {}) {
  return {
    id: 'program-family',
    program_name: 'Testing Family',
    program_type: 'independent_family',
    admin_email: 'parent@example.com',
    family_access_code: FAMILY_CODE,
    pilot_status: 'active',
    ...overrides,
  };
}

function harness(accounts = [account()]) {
  const state = { accounts, sends: [], verificationResult: { success: true }, instructionsResult: { success: true } };
  const store = createMemoryFamilyRecoveryStore();
  return {
    state,
    store,
    deps(extra = {}) {
      return {
        publicOrigin: ORIGIN,
        accounts: state.accounts,
        store,
        limiter: createRequestLimiter(),
        now: START,
        code: CODE,
        env: ENV,
        mailer: {
          async sendVerification(input) {
            state.sends.push({ kind: 'verification', ...input });
            if (state.verificationResult instanceof Error) throw state.verificationResult;
            return state.verificationResult;
          },
          async sendInstructions(input) {
            state.sends.push({ kind: 'instructions', ...input });
            if (state.instructionsResult instanceof Error) throw state.instructionsResult;
            return state.instructionsResult;
          },
        },
        ...extra,
      };
    },
  };
}

function post(tools, body = {}, extra) {
  return handleFamilyAccessRecovery({
    httpMethod: 'POST',
    headers: { 'x-nf-client-connection-ip': '203.0.113.10' },
    body: JSON.stringify({
      action: 'request',
      familyName: 'Testing Family',
      email: 'parent@example.com',
      ...body,
    }),
  }, tools.deps(extra));
}

describe('family access recovery', () => {
  test('matches only one active independent family by display name and admin email', () => {
    const programs = [
      account(),
      account({ id: 'teacher', program_type: 'Teacher / Classroom', family_access_code: 'FAM-OTHER' }),
      account({ id: 'other-name', program_name: 'Another Family' }),
      account({ id: 'paused', pilot_status: 'paused' }),
    ];

    expect(findEligibleAccount(programs, ' Parent@Example.com ', '  testing   family ').id).toBe('program-family');
    expect(findEligibleAccount(programs, 'parent@example.com', 'Testing School TD')).toBeNull();
    expect(findEligibleAccount(programs, 'missing@example.com', 'Testing Family')).toBeNull();
    expect(findEligibleAccount([
      account({ id: 'one' }),
      account({ id: 'two' }),
    ], 'parent@example.com', 'Testing Family')).toBeNull();
  });

  test('emails a verification code without returning the family code or account', async () => {
    const tools = harness();
    const response = await post(tools);
    const body = JSON.parse(response.body);

    expect(response.statusCode).toBe(200);
    expect(body).toEqual({ message: PUBLIC_REQUEST_MESSAGE, status: 'accepted' });
    expect(response.body).not.toContain(CODE);
    expect(response.body).not.toContain(FAMILY_CODE);
    expect(response.body).not.toContain('parent@example.com');
    expect(response.body).not.toContain('program-family');
    expect(tools.state.sends).toEqual([
      expect.objectContaining({ kind: 'verification', to: 'parent@example.com', code: CODE }),
    ]);
    expect(familyAccessVerificationEmailText(CODE)).not.toContain(FAMILY_CODE);
    expect(tools.store.rows).toHaveLength(1);
    expect(tools.store.rows[0].codeHash).toBe(hashFamilyRecoveryCode(CODE, ENV));
    expect(tools.store.rows[0].codeHash).not.toContain(CODE);
  });

  test('uses the same public response for an unknown email or the wrong family name', async () => {
    const unknown = harness([]);
    const wrongName = harness();
    const unknownResponse = await post(unknown, { email: 'nobody@example.com' });
    const wrongNameResponse = await post(wrongName, { familyName: 'CMP-NOT-A-NAME' });

    expect(JSON.parse(unknownResponse.body)).toEqual({ message: PUBLIC_REQUEST_MESSAGE, status: 'accepted' });
    expect(JSON.parse(wrongNameResponse.body)).toEqual({ message: PUBLIC_REQUEST_MESSAGE, status: 'accepted' });
    expect(unknown.state.sends).toHaveLength(0);
    expect(wrongName.state.sends).toHaveLength(0);
    expect(wrongName.store.rows).toHaveLength(0);
  });

  test('opens a host-only recovery session after the verification code is confirmed', async () => {
    const tools = harness();
    await post(tools);
    const response = await post(tools, { action: 'confirm', code: CODE });
    const session = readFamilyRecoverySession(readFamilyRecoveryCookie(response.headers['Set-Cookie']), ENV, START);

    expect(JSON.parse(response.body)).toEqual({ message: PUBLIC_VERIFIED, status: 'verified' });
    expect(response.body).not.toContain(FAMILY_CODE);
    expect(response.body).not.toContain(CODE);
    expect(response.body).not.toContain('program-family');
    expect(response.body).not.toContain('parent@example.com');
    expect(tools.state.sends.filter((message) => message.kind === 'instructions')).toHaveLength(0);
    expect(response.headers['Set-Cookie']).toContain('cc_family_recovery=');
    expect(response.headers['Set-Cookie']).toContain('HttpOnly');
    expect(response.headers['Set-Cookie']).toContain('Secure');
    expect(response.headers['Set-Cookie']).toContain('SameSite=Lax');
    expect(response.headers['Set-Cookie']).not.toMatch(/Domain=/i);
    expect(response.headers['Set-Cookie']).not.toContain(FAMILY_CODE);
    expect(response.headers['Set-Cookie']).not.toContain(CODE);
    expect(session).toMatchObject({ programId: 'program-family', scope: 'family-recovery-activation' });
    expect(session.emailBinding).not.toContain('parent@example.com');
  });

  test('rejects an expired, reused, or incorrect code without sending instructions', async () => {
    const expired = harness();
    await post(expired);
    const expiredResponse = await post(expired, { action: 'confirm', code: CODE }, {
      now: new Date(START.getTime() + 11 * 60 * 1000),
    });
    expect(JSON.parse(expiredResponse.body)).toEqual({ message: PUBLIC_CODE_FAILURE, status: 'invalid' });
    expect(expiredResponse.headers['Set-Cookie']).toBeUndefined();
    expect(expired.state.sends.filter((message) => message.kind === 'instructions')).toHaveLength(0);

    const reused = harness();
    await post(reused);
    await post(reused, { action: 'confirm', code: CODE });
    reused.state.sends = [];
    const reusedResponse = await post(reused, { action: 'confirm', code: CODE });
    expect(JSON.parse(reusedResponse.body)).toEqual({ message: PUBLIC_CODE_FAILURE, status: 'invalid' });
    expect(reusedResponse.headers['Set-Cookie']).toBeUndefined();
    expect(reused.state.sends).toHaveLength(0);

    const incorrect = harness();
    await post(incorrect);
    const incorrectResponse = await post(incorrect, { action: 'confirm', code: '00000000' });
    expect(JSON.parse(incorrectResponse.body)).toEqual({ message: PUBLIC_CODE_FAILURE, status: 'invalid' });
    expect(incorrect.store.rows[0].attemptCount).toBe(1);
    expect(incorrect.state.sends.filter((message) => message.kind === 'instructions')).toHaveLength(0);
  });

  test('limits repeated recovery emails for one parent address', async () => {
    const tools = harness();
    const first = await post(tools);
    const second = await post(tools, {}, { now: new Date(START.getTime() + 1000), code: '22222222' });
    const later = await post(tools, {}, { now: new Date(START.getTime() + 61 * 1000), code: '33333333' });
    const fourth = await post(tools, {}, { now: new Date(START.getTime() + 122 * 1000), code: '44444444' });
    const fifth = await post(tools, {}, { now: new Date(START.getTime() + 183 * 1000), code: '55555555' });

    expect(JSON.parse(first.body)).toEqual({ message: PUBLIC_REQUEST_MESSAGE, status: 'accepted' });
    expect(JSON.parse(second.body)).toEqual({ message: PUBLIC_REQUEST_MESSAGE, status: 'accepted' });
    expect(JSON.parse(fifth.body)).toEqual({ message: PUBLIC_REQUEST_MESSAGE, status: 'accepted' });
    expect(tools.state.sends.filter((message) => message.kind === 'verification').map((message) => message.code))
      .toEqual([CODE, '33333333', '44444444']);
    expect(later.statusCode).toBe(200);
    expect(fourth.statusCode).toBe(200);
    expect(tools.store.rows).toHaveLength(3);
  });

  test('does not leave a usable code or reveal it when email delivery fails', async () => {
    const requestFailure = harness();
    requestFailure.state.verificationResult = { success: false };
    const requestResponse = await post(requestFailure);
    const confirmAfterFailure = await post(requestFailure, { action: 'confirm', code: CODE });

    expect(JSON.parse(requestResponse.body)).toEqual({ message: PUBLIC_DELIVERY_FAILURE, status: 'delivery_failed' });
    expect(requestResponse.body).not.toContain(CODE);
    expect(requestFailure.store.rows[0].consumedAt).toBeTruthy();
    expect(JSON.parse(confirmAfterFailure.body)).toEqual({ message: PUBLIC_CODE_FAILURE, status: 'invalid' });
    expect(requestFailure.state.sends.filter((message) => message.kind === 'instructions')).toHaveLength(0);

    const sessionFailure = harness();
    await post(sessionFailure);
    const failedSession = await post(sessionFailure, { action: 'confirm', code: CODE }, {
      sessionFactory() {
        throw new Error('session unavailable');
      },
    });
    expect(JSON.parse(failedSession.body)).toEqual({ message: PUBLIC_DELIVERY_FAILURE, status: 'delivery_failed' });
    expect(failedSession.body).not.toContain(FAMILY_CODE);
    expect(failedSession.headers['Set-Cookie']).toBeUndefined();
    expect(sessionFailure.store.rows[0].consumedAt).toBeNull();
  });

  test('stops repeated requests from the same address before looking up an account', async () => {
    const tools = harness();
    const limiter = createRequestLimiter({ limit: 1, windowMs: 60 * 1000 });
    await post(tools, {}, { limiter });
    tools.state.sends = [];
    const limited = await post(tools, {}, { limiter, now: new Date(START.getTime() + 1000), code: '99999999' });

    expect(JSON.parse(limited.body)).toEqual({ message: PUBLIC_REQUEST_MESSAGE, status: 'accepted' });
    expect(tools.state.sends).toHaveLength(0);
  });

  test('keeps recovery records service-role only and does not rewrite family accounts', () => {
    const sql = fs.readFileSync(
      path.join(__dirname, '../../../supabase/migrations/20261109_family_access_recovery.sql'),
      'utf8',
    );

    expect(sql).toContain('create table if not exists public.family_access_recoveries');
    expect(sql).toContain('code_hash text not null');
    expect(sql).not.toContain('code text');
    expect(sql).not.toContain('family_access_code =');
    expect(sql).not.toContain('insert into public.pilot_programs');
    expect(sql).not.toContain('academy_bundle_claims');
    expect(sql).not.toContain('academy_entitlements');
    expect(sql).toContain('enable row level security');
    expect(sql).toContain('revoke all on table public.family_access_recoveries from public, anon, authenticated');
    expect(sql).toContain('grant select, insert, update on table public.family_access_recoveries to service_role');
    expect(sql).toContain('grant execute on function public.issue_family_access_recovery(uuid, text, timestamptz) to service_role');
    expect(sql).not.toContain('to anon');
    expect(sql).toContain("hashtext('family_access_recovery')");
    expect(sql).toContain("interval '10 minutes'");
    expect(sql).toContain("interval '60 seconds'");
    expect(sql).toContain('recent_count >= 3');
    expect(sql).toContain('attempt_count <= 5');
    expect(sql).not.toMatch(/\b(drop|delete|truncate)\b/i);
  });

  test('rejects a replayed code and an expired recovery session', async () => {
    const tools = harness();
    await post(tools);
    const verified = await post(tools, { action: 'confirm', code: CODE });
    const cookie = verified.headers['Set-Cookie'];
    const replay = await post(tools, { action: 'confirm', code: CODE });
    const current = await handleFamilyAccessRecovery({
      httpMethod: 'POST',
      headers: { cookie },
      body: JSON.stringify({ action: 'session' }),
    }, tools.deps());
    const expired = await handleFamilyAccessRecovery({
      httpMethod: 'POST',
      headers: { cookie },
      body: JSON.stringify({ action: 'session' }),
    }, tools.deps({ now: new Date(START.getTime() + 31 * 60 * 1000) }));

    expect(JSON.parse(replay.body)).toEqual({ message: PUBLIC_CODE_FAILURE, status: 'invalid' });
    expect(JSON.parse(current.body)).toEqual({ status: 'verified', message: PUBLIC_VERIFIED });
    expect(current.body).not.toContain('program-family');
    expect(current.body).not.toContain(FAMILY_CODE);
    expect(JSON.parse(expired.body)).toEqual({ status: 'absent' });
  });

  test('continues only the verified family into the family portal', async () => {
    const tools = harness([account({
      program_code: 'CMP-EXAMPLE',
      admin_first_name: 'Parent',
      group_name: 'Testing Family',
      age_range: 'Ages 8–10',
      facilitator_access_code: 'FAC-DO-NOT-GRANT',
    })]);
    await post(tools);
    const verified = await post(tools, { action: 'confirm', code: CODE });
    const cookie = verified.headers['Set-Cookie'];
    const continued = await handleFamilyAccessRecovery({
      httpMethod: 'POST',
      headers: { cookie },
      body: JSON.stringify({ action: 'continue' }),
    }, tools.deps());
    const body = JSON.parse(continued.body);
    const expired = await handleFamilyAccessRecovery({
      httpMethod: 'POST',
      headers: { cookie },
      body: JSON.stringify({ action: 'continue' }),
    }, tools.deps({ now: new Date(START.getTime() + 31 * 60 * 1000) }));
    const teacher = harness([account({
      id: 'program-family',
      program_type: 'Teacher / Classroom',
      program_code: 'CMP-EXAMPLE',
    })]);
    await post(teacher);
    const teacherVerified = await post(teacher, { action: 'confirm', code: CODE });

    expect(body).toMatchObject({
      status: 'verified',
      role: 'family',
      program: {
        id: 'program-family',
        programType: 'Independent Family',
        facilitatorAccessCode: null,
        familyAccessCode: FAMILY_CODE,
      },
    });
    expect(body.role).not.toBe('facilitator');
    expect(body.role).not.toBe('student');
    expect(continued.body).not.toContain('FAC-DO-NOT-GRANT');
    expect(JSON.parse(expired.body)).toEqual({ status: 'absent' });
    expect(teacherVerified.headers?.['Set-Cookie']).toBeUndefined();
  });

  test('does not open a session for the wrong family name', async () => {
    const tools = harness();
    await post(tools);
    const response = await post(tools, { action: 'confirm', code: CODE, familyName: 'Another Family' });

    expect(JSON.parse(response.body)).toEqual({ message: PUBLIC_CODE_FAILURE, status: 'invalid' });
    expect(response.headers['Set-Cookie']).toBeUndefined();
    expect(tools.store.rows[0].consumedAt).toBeNull();
  });
});
