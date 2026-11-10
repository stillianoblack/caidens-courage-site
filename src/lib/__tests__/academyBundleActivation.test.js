const {
  HARDCOVER_BUNDLE_KEY,
  PAPERBACK_BUNDLE_KEY,
  hashClaimCode,
  planCommerceRefund,
} = require('../../../netlify/functions/_lib/academyMembership');
const {
  activateBundleForSignedInFamily,
  buildAcademyHandoffCookie,
  establishBundleHandoff,
  expectedEndsAt,
  publicActivationBody,
  readAcademyHandoff,
  readBundleHandoff,
} = require('../../../netlify/functions/_lib/academyBundleActivation');
const { handleBundleExchange } = require('../../../netlify/functions/academy-bundle-exchange');
const { handleBundleClaim } = require('../../../netlify/functions/academy-bundle-claim');
const { handleBundleVerification } = require('../../../netlify/functions/academy-bundle-verification');
const {
  confirmActivationVerification,
  createMemoryVerificationStore,
  sendActivationVerification,
} = require('../../../netlify/functions/_lib/academyActivationVerification');
const { createSupabaseBundleStore } = require('../../../netlify/functions/_lib/academyBundleStore');
const { RECOVERED_FOUNDERS_RESERVE_SESSION_ID } = require('../../../netlify/functions/_lib/activationPreviewGuard');
const { createFamilyRecoverySession } = require('../../../netlify/functions/_lib/familyAccessRecovery');

const NOW = new Date('2026-11-03T15:30:00.000Z');
const INVITE = 'invite-fixture-token';
const HANDOFF = 'handoff-fixture-secret';
const PURCHASE_EMAIL = 'parent@example.com';

function memoryStore(overrides = {}) {
  const tokens = overrides.tokens || [{
    id: 'invite-1',
    claimId: 'claim-1',
    purpose: 'invitation',
    tokenHash: hashClaimCode(INVITE),
    expiresAt: '2026-11-03T16:00:00.000Z',
    usedAt: null,
  }];
  const claims = overrides.claims || [{
    id: 'claim-1',
    productKey: HARDCOVER_BUNDLE_KEY,
    customerEmail: PURCHASE_EMAIL,
    durationDays: 90,
    purchaseVerifiedAt: '2026-11-01T00:00:00.000Z',
    claimDeadlineAt: '2026-12-01T00:00:00.000Z',
    activatedAt: null,
    entitlementId: null,
    checkoutSessionId: 'cs_test_existing',
  }];
  const families = overrides.families || [{
    id: 'program-1',
    adminEmail: PURCHASE_EMAIL,
    accessCode: 'FAM-EXAMPLE',
  }];
  const orders = overrides.orders || [{
    sessionId: 'cs_test_existing',
    status: 'paid',
    productKey: HARDCOVER_BUNDLE_KEY,
  }];
  const entitlements = overrides.entitlements || [];
  const lookups = [];
  let loseNextUpdate = false;
  return {
    tokens,
    claims,
    entitlements,
    lookups,
    orderWrites: 0,
    claimWrites: 0,
    loseNextUpdate() {
      loseNextUpdate = true;
    },
    async tokenByHash(hash) {
      return tokens.find((token) => token.tokenHash === hash) || null;
    },
    async claimById(id) {
      return claims.find((claim) => claim.id === id) || null;
    },
    async insertActivationToken(row) {
      tokens.push({
        id: `handoff-${tokens.length + 1}`,
        claimId: row.claimId,
        purpose: 'activation',
        tokenHash: row.tokenHash,
        expiresAt: row.expiresAt,
        usedAt: null,
      });
    },
    async familyByAccessCode(code) {
      lookups.push(code);
      return families.find((family) => family.accessCode === code) || null;
    },
    async familyById(id) {
      return families.find((family) => family.id === id) || null;
    },
    async orderBySession(sessionId) {
      return orders.find((order) => order.sessionId === sessionId) || null;
    },
    async activeEntitlementForOrder(sessionId) {
      return entitlements.find((item) => item.orderReference === sessionId && item.kind === 'bundle_included' && item.status !== 'canceled') || null;
    },
    async insertEntitlement(entitlement) {
      const row = { id: `ent-${entitlements.length + 1}`, ...entitlement };
      entitlements.push(row);
      return { id: row.id };
    },
    async activateClaim({ claimId, entitlementId, activatedAt }) {
      const claim = claims.find((item) => item.id === claimId);
      if (!claim || claim.activatedAt) return false;
      if (loseNextUpdate) {
        loseNextUpdate = false;
        return false;
      }
      claim.activatedAt = activatedAt;
      claim.entitlementId = entitlementId;
      return true;
    },
    async cancelEntitlement(id) {
      const entitlement = entitlements.find((item) => item.id === id);
      if (entitlement) entitlement.status = 'canceled';
    },
    async markTokenUsed(id, usedAt) {
      const token = tokens.find((item) => item.id === id);
      if (token && !token.usedAt) token.usedAt = usedAt;
    },
  };
}

function activeGrants(store) {
  return store.entitlements.filter((item) => item.kind === 'bundle_included' && item.status === 'active');
}

describe('bundle invitation handoff', () => {
  test('keeps a ready invitation across a later visit without the email token', async () => {
    const store = memoryStore();
    const opened = await establishBundleHandoff({
      store,
      invitationToken: INVITE,
      now: NOW,
      secret: HANDOFF,
    });
    const response = publicActivationBody(opened);
    expect(response).toEqual({
      granted: false,
      ready: true,
      days: 90,
      productKey: HARDCOVER_BUNDLE_KEY,
    });
    expect(JSON.stringify(response)).not.toContain(INVITE);
    expect(JSON.stringify(response)).not.toContain(HANDOFF);
    expect(opened.cookie).toContain('HttpOnly');
    expect(opened.cookie).toContain('Secure');
    expect(opened.cookie).not.toContain(INVITE);
    expect(readAcademyHandoff(opened.cookie)).toBe(HANDOFF);
    expect(store.tokens.find((token) => token.id === 'invite-1').usedAt).toBeNull();
    expect(opened.cookie).not.toMatch(/Domain=/i);
    expect(store.orderWrites).toBe(0);
    expect(store.claimWrites).toBe(0);

    const returned = await readBundleHandoff({ store, handoffSecret: HANDOFF, now: NOW });
    expect(publicActivationBody(returned)).toMatchObject({ ready: true, days: 90 });
    expect(JSON.stringify(publicActivationBody(returned))).not.toContain(HANDOFF);
  });

  test('http exchange ignores a posted invitation token and resumes only from the host-only cookie', async () => {
    const store = memoryStore();
    const posted = await handleBundleExchange({
      httpMethod: 'POST',
      headers: { 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ token: INVITE }),
    }, { store, now: NOW, secret: HANDOFF });
    expect(JSON.parse(posted.body).ready).not.toBe(true);
    expect(posted.headers['Set-Cookie']).toBeUndefined();
    expect(posted.body).not.toContain(INVITE);
    expect(store.tokens.filter((token) => token.purpose === 'activation')).toHaveLength(0);

    const opened = await establishBundleHandoff({ store, invitationToken: INVITE, now: NOW, secret: HANDOFF });
    const first = {
      body: JSON.stringify(publicActivationBody(opened)),
      headers: { 'Set-Cookie': opened.cookie },
    };
    const firstBody = JSON.parse(first.body);
    expect(firstBody).toEqual({
      granted: false,
      ready: true,
      days: 90,
      productKey: HARDCOVER_BUNDLE_KEY,
    });
    expect(first.body).not.toContain(INVITE);
    expect(first.body).not.toContain(HANDOFF);
    expect(first.headers['Set-Cookie']).toContain('HttpOnly');
    expect(first.headers['Set-Cookie']).not.toMatch(/Domain=/i);
    expect(first.headers['Set-Cookie']).not.toContain(INVITE);

    const second = await handleBundleExchange({
      httpMethod: 'POST',
      headers: { cookie: first.headers['Set-Cookie'] },
      body: JSON.stringify({}),
    }, { store, now: NOW });
    expect(JSON.parse(second.body)).toMatchObject({ ready: true, days: 90 });
    expect(second.body).not.toContain(HANDOFF);
    expect(second.headers['Set-Cookie']).toBeUndefined();
  });

  test('an expired invitation does not open the activation page', async () => {
    const store = memoryStore({
      tokens: [{
        id: 'invite-1',
        claimId: 'claim-1',
        purpose: 'invitation',
        tokenHash: hashClaimCode(INVITE),
        expiresAt: '2026-11-03T15:00:00.000Z',
        usedAt: null,
      }],
    });
    const opened = await establishBundleHandoff({
      store,
      invitationToken: INVITE,
      now: NOW,
      secret: HANDOFF,
    });
    expect(opened).toMatchObject({ ok: false, reason: 'token_expired' });
    expect(opened.cookie).toBeUndefined();
    expect(store.tokens.filter((token) => token.purpose === 'activation')).toHaveLength(0);
  });

  test('a consumed invitation does not open another handoff', async () => {
    const store = memoryStore({
      tokens: [{
        id: 'invite-1',
        claimId: 'claim-1',
        purpose: 'invitation',
        tokenHash: hashClaimCode(INVITE),
        expiresAt: '2026-11-03T16:00:00.000Z',
        usedAt: '2026-11-03T15:10:00.000Z',
      }],
    });
    const opened = await establishBundleHandoff({
      store,
      invitationToken: INVITE,
      now: NOW,
      secret: HANDOFF,
    });
    expect(opened).toMatchObject({ ok: false, reason: 'token_used' });
    expect(opened.cookie).toBeUndefined();
    expect(store.tokens.filter((token) => token.purpose === 'activation')).toHaveLength(0);
  });

  test('an expired handoff does not grant access and can be replaced by recovery', async () => {
    const store = memoryStore({
      tokens: [{
        id: 'handoff-old',
        claimId: 'claim-1',
        purpose: 'activation',
        tokenHash: hashClaimCode(HANDOFF),
        expiresAt: '2026-11-03T15:00:00.000Z',
        usedAt: null,
      }],
    });
    const resumed = await readBundleHandoff({ store, handoffSecret: HANDOFF, now: NOW });
    expect(resumed).toMatchObject({ ok: false, reason: 'token_expired' });
    const blocked = await activateBundleForSignedInFamily({
      store,
      verificationStore: createMemoryVerificationStore(),
      handoffSecret: HANDOFF,
      ownerSecret: 'owner-secret',
      now: NOW,
    });
    expect(blocked).toMatchObject({ ok: false, reason: 'token_expired' });
    expect(activeGrants(store)).toHaveLength(0);
    expect(store.claims[0].activatedAt).toBeNull();
  });

  test('cookie helper round-trips without using browser storage keys', () => {
    const cookie = buildAcademyHandoffCookie(HANDOFF);
    expect(readAcademyHandoff(`theme=light; ${cookie}; other=1`)).toBe(HANDOFF);
    expect(cookie).not.toContain('localStorage');
    expect(cookie).not.toContain('sessionStorage');
  });
});

describe('bundle activation for a signed-in family', () => {
  function recordingMailer() {
    const messages = [];
    return {
      messages,
      async send(payload) {
        messages.push(payload);
        return { success: true };
      },
    };
  }

  async function openAndActivate(store, { accessCode = 'FAM-EXAMPLE', now = NOW, env, verificationStore = createMemoryVerificationStore(), mailer = recordingMailer(), code = '12345678' } = {}) {
    await establishBundleHandoff({ store, invitationToken: INVITE, now, secret: HANDOFF });
    const sent = await sendActivationVerification({
      store,
      verificationStore,
      handoffSecret: HANDOFF,
      familyAccessCode: accessCode,
      now,
      env,
      mailer,
      code,
    });
    if (!sent.ok) return { result: sent, verificationStore, mailer };
    const confirmed = await confirmActivationVerification({
      store,
      verificationStore,
      handoffSecret: HANDOFF,
      code,
      now,
      authorizationSecret: 'owner-secret',
    });
    if (!confirmed.ok) return { result: confirmed, verificationStore, mailer };
    const result = await activateBundleForSignedInFamily({
      store,
      verificationStore,
      handoffSecret: HANDOFF,
      ownerSecret: 'owner-secret',
      now,
      env,
    });
    return { result, verificationStore, mailer };
  }

  test('preparation cannot activate the recovered founders reserve claim', async () => {
    const store = memoryStore({
      claims: [{
        id: 'claim-1',
        productKey: HARDCOVER_BUNDLE_KEY,
        customerEmail: PURCHASE_EMAIL,
        durationDays: 90,
        purchaseVerifiedAt: '2026-11-01T00:00:00.000Z',
        claimDeadlineAt: '2026-12-01T00:00:00.000Z',
        activatedAt: null,
        entitlementId: null,
        checkoutSessionId: RECOVERED_FOUNDERS_RESERVE_SESSION_ID,
      }],
      orders: [{
        sessionId: RECOVERED_FOUNDERS_RESERVE_SESSION_ID,
        status: 'paid',
        productKey: HARDCOVER_BUNDLE_KEY,
      }],
    });
    const blocked = await openAndActivate(store, { env: {} });
    expect(blocked.result).toMatchObject({ ok: false, granted: false, reason: 'recovered_claim_locked' });
    expect(blocked.mailer.messages).toHaveLength(0);
    expect(activeGrants(store)).toHaveLength(0);
    expect(store.claims[0].activatedAt).toBeNull();
    expect(store.orderWrites).toBe(0);
    expect(store.claimWrites).toBe(0);
  });

  test('new and existing families activate the original claim once', async () => {
    const store = memoryStore();
    const first = await openAndActivate(store);
    expect(first.result).toMatchObject({ granted: true, duplicate: false });
    expect(first.result.startsAt).toBe(NOW.toISOString());
    expect(first.result.startsAt).not.toBe(store.claims[0].purchaseVerifiedAt);
    expect(first.result.endsAt).toBe(expectedEndsAt(NOW, 90));
    expect(first.mailer.messages[0].to).toBe(PURCHASE_EMAIL);
    expect(JSON.stringify(first.result)).not.toContain('12345678');
    expect(activeGrants(store)).toHaveLength(1);
    expect(activeGrants(store)[0]).toMatchObject({
      familyProgramId: 'program-1',
      customerEmail: PURCHASE_EMAIL,
      orderReference: 'cs_test_existing',
      kind: 'bundle_included',
    });

    const second = await activateBundleForSignedInFamily({
      store,
      verificationStore: first.verificationStore,
      handoffSecret: HANDOFF,
      ownerSecret: 'owner-secret',
      now: new Date('2026-11-03T15:40:00.000Z'),
    });
    expect(second).toMatchObject({ granted: true, duplicate: true });
    expect(activeGrants(store)).toHaveLength(1);
    expect(store.orderWrites).toBe(0);
    expect(store.claimWrites).toBe(0);
    expect(store.claims).toHaveLength(1);
  });

  test('a 30-day paperback bundle starts on activation', async () => {
    const store = memoryStore({
      claims: [{
        id: 'claim-1',
        productKey: PAPERBACK_BUNDLE_KEY,
        customerEmail: PURCHASE_EMAIL,
        durationDays: 30,
        purchaseVerifiedAt: '2026-10-01T00:00:00.000Z',
        claimDeadlineAt: '2026-12-01T00:00:00.000Z',
        activatedAt: null,
        entitlementId: null,
        checkoutSessionId: 'cs_test_existing',
      }],
      orders: [{ sessionId: 'cs_test_existing', status: 'paid', productKey: PAPERBACK_BUNDLE_KEY }],
    });
    const result = await openAndActivate(store);
    expect(result.result.startsAt).toBe(NOW.toISOString());
    expect(result.result.endsAt).toBe(expectedEndsAt(NOW, 30));
    expect(activeGrants(store)).toHaveLength(1);
  });

  test('rejects a family access code that does not belong to the purchase email', async () => {
    const store = memoryStore({
      families: [
        { id: 'program-other', adminEmail: 'other@example.com', accessCode: 'FAM-OTHER' },
        { id: 'program-1', adminEmail: PURCHASE_EMAIL, accessCode: 'FAM-EXAMPLE' },
      ],
    });
    await establishBundleHandoff({ store, invitationToken: INVITE, now: NOW, secret: HANDOFF });
    const verificationStore = createMemoryVerificationStore();
    const mailer = { messages: [], async send(payload) { this.messages.push(payload); return { success: true }; } };
    const mismatched = await handleBundleVerification({
      httpMethod: 'POST',
      headers: { cookie: buildAcademyHandoffCookie(HANDOFF) },
      body: JSON.stringify({
        action: 'send',
        programCode: 'CMP-EXAMPLE',
        familyAccessCode: 'FAM-OTHER',
        parentEmail: PURCHASE_EMAIL,
      }),
    }, { store, verificationStore, now: NOW, mailer });
    expect(mismatched.statusCode).toBe(409);
    expect(JSON.parse(mismatched.body)).toMatchObject({ error: 'email_mismatch', granted: false });
    expect(mismatched.body).not.toContain(PURCHASE_EMAIL);
    expect(store.lookups).toEqual(['FAM-OTHER']);
    expect(mailer.messages).toHaveLength(0);
    expect(activeGrants(store)).toHaveLength(0);

    const ignoredBody = await handleBundleClaim({
      httpMethod: 'POST',
      headers: { cookie: buildAcademyHandoffCookie(HANDOFF) },
      body: JSON.stringify({
        programCode: 'CMP-EXAMPLE',
        familyAccessCode: 'FAM-EXAMPLE',
        parentEmail: PURCHASE_EMAIL,
      }),
    }, { store, verificationStore, now: NOW });
    expect(ignoredBody.statusCode).toBe(409);
    expect(JSON.parse(ignoredBody.body)).toMatchObject({ error: 'verification_required', granted: false });
    expect(store.lookups).toEqual(['FAM-OTHER']);
    expect(activeGrants(store)).toHaveLength(0);
  });

  test('does not grant a refunded purchase and still revokes an included entitlement on a full refund', async () => {
    const store = memoryStore({
      orders: [{ sessionId: 'cs_test_existing', status: 'refunded', productKey: HARDCOVER_BUNDLE_KEY }],
    });
    const result = await openAndActivate(store);
    expect(result.result).toMatchObject({ ok: false, reason: 'purchase_not_verified' });
    expect(activeGrants(store)).toHaveLength(0);
    expect(store.claims[0].activatedAt).toBeNull();

    expect(planCommerceRefund({
      order: { productKey: HARDCOVER_BUNDLE_KEY, amountCents: 7599, currency: 'usd' },
      charge: { refunded: true, amount_refunded: 7599, currency: 'usd' },
      entitlement: { kind: 'bundle_included', status: 'active' },
    })).toMatchObject({ revoke: true, reason: 'full_refund' });
    expect(planCommerceRefund({
      order: { productKey: HARDCOVER_BUNDLE_KEY, amountCents: 7599, currency: 'usd' },
      charge: { refunded: true, amount_refunded: 7599, currency: 'usd' },
      entitlement: { kind: 'unrestricted_promise', status: 'active', promiseSource: 'founders_guardian_language' },
    }).revoke).toBe(false);
  });

  test('a lost activation update cannot leave a second active entitlement', async () => {
    const store = memoryStore();
    store.loseNextUpdate();
    const lost = await openAndActivate(store);
    expect(lost.result).toMatchObject({ granted: true, duplicate: true });
    expect(activeGrants(store)).toHaveLength(0);
    expect(store.entitlements).toHaveLength(1);
    expect(store.entitlements[0].status).toBe('canceled');
    expect(store.claims[0].activatedAt).toBeNull();
  });

  test('links an existing included entitlement instead of inserting another', async () => {
    const store = memoryStore({
      entitlements: [{
        id: 'ent-existing',
        kind: 'bundle_included',
        status: 'active',
        startsAt: '2026-11-03T15:00:00.000Z',
        orderReference: 'cs_test_existing',
      }],
    });
    const result = await openAndActivate(store);
    expect(result.result.duplicate).toBe(true);
    expect(store.entitlements).toHaveLength(1);
    expect(store.claims[0].entitlementId).toBe('ent-existing');
  });

  test('a verified family recovery session activates the paid claim without another family email', async () => {
    const store = memoryStore();
    const env = { ACADEMY_CLAIM_CODE_KEY: 'unit-test-family-recovery-key' };
    await establishBundleHandoff({ store, invitationToken: INVITE, now: NOW, secret: HANDOFF });
    const recoveryToken = createFamilyRecoverySession({
      account: { id: 'program-1', email: PURCHASE_EMAIL },
      now: NOW,
      env,
    });
    const verificationStore = createMemoryVerificationStore();
    const result = await activateBundleForSignedInFamily({
      store,
      verificationStore,
      handoffSecret: HANDOFF,
      recoveryToken,
      now: NOW,
      env,
    });

    expect(result).toMatchObject({ granted: true, duplicate: false });
    expect(result.endsAt).toBe(expectedEndsAt(NOW, 90));
    expect(activeGrants(store)).toHaveLength(1);
    expect(activeGrants(store)[0].familyProgramId).toBe('program-1');
    expect(verificationStore.rows).toHaveLength(0);
    expect(JSON.stringify(result)).not.toContain(recoveryToken);

    const repeat = await activateBundleForSignedInFamily({
      store,
      verificationStore,
      handoffSecret: HANDOFF,
      recoveryToken,
      now: new Date(NOW.getTime() + 60 * 1000),
      env,
    });
    expect(repeat).toMatchObject({ granted: true, duplicate: true });
    expect(activeGrants(store)).toHaveLength(1);
  });

  test('a recovery session for a different email cannot activate the purchase', async () => {
    const store = memoryStore({
      families: [
        { id: 'program-other', adminEmail: 'other@example.com', accessCode: 'FAM-OTHER' },
        { id: 'program-1', adminEmail: PURCHASE_EMAIL, accessCode: 'FAM-EXAMPLE' },
      ],
    });
    const env = { ACADEMY_CLAIM_CODE_KEY: 'unit-test-family-recovery-key' };
    await establishBundleHandoff({ store, invitationToken: INVITE, now: NOW, secret: HANDOFF });
    const recoveryToken = createFamilyRecoverySession({
      account: { id: 'program-other', email: 'other@example.com' },
      now: NOW,
      env,
    });
    const result = await activateBundleForSignedInFamily({
      store,
      verificationStore: createMemoryVerificationStore(),
      handoffSecret: HANDOFF,
      ownerSecret: 'owner-secret',
      recoveryToken,
      now: NOW,
      env,
    });

    expect(result).toMatchObject({ ok: false, granted: false, reason: 'email_mismatch' });
    expect(activeGrants(store)).toHaveLength(0);
    expect(store.claims[0].activatedAt).toBeNull();
  });

  test('an expired recovery session does not activate the claim', async () => {
    const store = memoryStore();
    const env = { ACADEMY_CLAIM_CODE_KEY: 'unit-test-family-recovery-key' };
    await establishBundleHandoff({ store, invitationToken: INVITE, now: NOW, secret: HANDOFF });
    const recoveryToken = createFamilyRecoverySession({
      account: { id: 'program-1', email: PURCHASE_EMAIL },
      now: new Date(NOW.getTime() - 31 * 60 * 1000),
      env,
    });
    const result = await activateBundleForSignedInFamily({
      store,
      verificationStore: createMemoryVerificationStore(),
      handoffSecret: HANDOFF,
      recoveryToken,
      now: NOW,
      env,
    });

    expect(result).toMatchObject({ ok: false, granted: false, reason: 'recovery_session_expired' });
    expect(activeGrants(store)).toHaveLength(0);
  });

  test('a separate 90-day activation leaves the existing 30-day entitlement unchanged', async () => {
    const paperbackEnds = '2026-12-03T15:30:00.000Z';
    const store = memoryStore({
      claims: [{
        id: 'claim-90',
        productKey: HARDCOVER_BUNDLE_KEY,
        customerEmail: PURCHASE_EMAIL,
        durationDays: 90,
        purchaseVerifiedAt: '2026-11-01T00:00:00.000Z',
        claimDeadlineAt: '2026-12-01T00:00:00.000Z',
        activatedAt: null,
        entitlementId: null,
        checkoutSessionId: 'cs_test_90',
      }],
      tokens: [{
        id: 'invite-90',
        claimId: 'claim-90',
        purpose: 'invitation',
        tokenHash: hashClaimCode(INVITE),
        expiresAt: '2026-11-03T16:00:00.000Z',
        usedAt: null,
      }],
      orders: [{ sessionId: 'cs_test_90', status: 'paid', productKey: HARDCOVER_BUNDLE_KEY }],
      entitlements: [{
        id: 'ent-30',
        familyProgramId: 'program-1',
        customerEmail: PURCHASE_EMAIL,
        kind: 'bundle_included',
        status: 'active',
        startsAt: '2026-11-03T15:30:00.000Z',
        endsAt: paperbackEnds,
        productKey: PAPERBACK_BUNDLE_KEY,
        orderReference: 'cs_test_30',
      }],
    });
    const env = { ACADEMY_CLAIM_CODE_KEY: 'unit-test-family-recovery-key' };
    await establishBundleHandoff({ store, invitationToken: INVITE, now: NOW, secret: HANDOFF });
    const result = await activateBundleForSignedInFamily({
      store,
      verificationStore: createMemoryVerificationStore(),
      handoffSecret: HANDOFF,
      recoveryToken: createFamilyRecoverySession({
        account: { id: 'program-1', email: PURCHASE_EMAIL },
        now: NOW,
        env,
      }),
      now: NOW,
      env,
    });
    const paperback = store.entitlements.find((item) => item.id === 'ent-30');
    const reserve = store.entitlements.find((item) => item.orderReference === 'cs_test_90');

    expect(result).toMatchObject({ granted: true, duplicate: false, endsAt: expectedEndsAt(NOW, 90) });
    expect(paperback).toMatchObject({
      endsAt: paperbackEnds,
      productKey: PAPERBACK_BUNDLE_KEY,
      status: 'active',
      orderReference: 'cs_test_30',
    });
    expect(reserve).toMatchObject({
      productKey: HARDCOVER_BUNDLE_KEY,
      orderReference: 'cs_test_90',
      endsAt: expectedEndsAt(NOW, 90),
    });
    expect(reserve.endsAt).not.toBe(paperback.endsAt);
    expect(store.entitlements.filter((item) => item.status === 'active')).toHaveLength(2);
  });

  test('the recovered founders reserve claim stays locked with a family recovery session', async () => {
    const store = memoryStore({
      claims: [{
        id: 'claim-1',
        productKey: HARDCOVER_BUNDLE_KEY,
        customerEmail: PURCHASE_EMAIL,
        durationDays: 90,
        purchaseVerifiedAt: '2026-11-01T00:00:00.000Z',
        claimDeadlineAt: '2026-12-01T00:00:00.000Z',
        activatedAt: null,
        entitlementId: null,
        checkoutSessionId: RECOVERED_FOUNDERS_RESERVE_SESSION_ID,
      }],
      orders: [{
        sessionId: RECOVERED_FOUNDERS_RESERVE_SESSION_ID,
        status: 'paid',
        productKey: HARDCOVER_BUNDLE_KEY,
      }],
    });
    const env = { ACADEMY_CLAIM_CODE_KEY: 'unit-test-family-recovery-key' };
    await establishBundleHandoff({ store, invitationToken: INVITE, now: NOW, secret: HANDOFF });
    const result = await activateBundleForSignedInFamily({
      store,
      verificationStore: createMemoryVerificationStore(),
      handoffSecret: HANDOFF,
      recoveryToken: createFamilyRecoverySession({
        account: { id: 'program-1', email: PURCHASE_EMAIL },
        now: NOW,
        env,
      }),
      now: NOW,
      env,
    });

    expect(result).toMatchObject({ ok: false, granted: false, reason: 'recovered_claim_locked' });
    expect(activeGrants(store)).toHaveLength(0);
  });
});

describe('supabase family lookup', () => {
  test('uses the family access code and not the program code', async () => {
    const filters = [];
    const client = {
      from(table) {
        const api = {
          select() { return api; },
          eq(column, value) {
            filters.push({ table, column, value });
            return api;
          },
          maybeSingle: async () => ({ data: null, error: null }),
        };
        return api;
      },
    };
    await createSupabaseBundleStore(client).familyByAccessCode('FAM-EXAMPLE');
    expect(filters).toEqual([
      { table: 'pilot_programs', column: 'family_access_code', value: 'FAM-EXAMPLE' },
    ]);
  });
});
