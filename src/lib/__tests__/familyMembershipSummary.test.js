const { summarizeFamilyMembership, proposedAnnualSavingsCents } = require('../../../netlify/functions/_lib/familyMembershipSummary');
const { handler } = require('../../../netlify/functions/academy-family-membership');

const NOW = new Date('2026-11-10T04:00:00.000Z');
const LATER = '2027-02-07T08:00:00.000Z';
const SOONER = '2026-12-07T08:00:00.000Z';

function eligibleClaim(overrides = {}) {
  return {
    productKey: 'courage_adventure_bundle',
    durationDays: 90,
    activatedAt: null,
    purchaseVerifiedAt: '2026-11-07T00:00:00.000Z',
    claimDeadlineAt: '2027-01-07T00:00:00.000Z',
    checkoutSessionId: 'cs_test_open',
    ...overrides,
  };
}

function paidOrder(overrides = {}) {
  return {
    checkoutSessionId: 'cs_test_open',
    status: 'paid',
    productKey: 'courage_adventure_bundle',
    ...overrides,
  };
}

describe('family membership summary', () => {
  test('keeps overlapping entitlements and shows the later end date', () => {
    const entitlements = [
      {
        kind: 'bundle_included',
        status: 'active',
        endsAt: SOONER,
        productKey: 'courage_adventure_paperback_bundle',
      },
      {
        kind: 'bundle_included',
        status: 'active',
        endsAt: LATER,
        productKey: 'courage_adventure_bundle',
      },
    ];
    const summary = summarizeFamilyMembership({
      programType: 'independent_family',
      entitlements,
      now: NOW,
    });

    expect(summary).toEqual({
      state: 'active',
      bundleLabel: "Founder's Reserve",
      accessThrough: new Date(LATER).toISOString(),
      claimAvailable: false,
    });
    expect(entitlements[0].endsAt).toBe(SOONER);
    expect(entitlements[1].endsAt).toBe(LATER);
  });

  test('offers a claim only for a verified unactivated purchase on this family', () => {
    const summary = summarizeFamilyMembership({
      programType: 'independent_family',
      claims: [eligibleClaim()],
      orders: [paidOrder()],
      now: NOW,
    });
    expect(summary.state).toBe('claim');
    expect(summary.claimAvailable).toBe(true);
  });

  test('does not offer a claim from an unverified purchase', () => {
    const summary = summarizeFamilyMembership({
      programType: 'independent_family',
      claims: [eligibleClaim({ purchaseVerifiedAt: null })],
      orders: [paidOrder()],
      now: NOW,
    });
    expect(summary.state).toBe('explore');
  });

  test('describes expired access without a payment demand', () => {
    const summary = summarizeFamilyMembership({
      programType: 'independent_family',
      entitlements: [
        {
          kind: 'bundle_included',
          status: 'active',
          endsAt: '2026-11-01T00:00:00.000Z',
          productKey: 'courage_adventure_paperback_bundle',
        },
      ],
      now: NOW,
    });
    expect(summary.state).toBe('expired');
    expect(summary.accessThrough).toBe(new Date('2026-11-01T00:00:00.000Z').toISOString());
  });

  test('keeps school and pilot access out of bundle membership', () => {
    const summary = summarizeFamilyMembership({
      programType: 'camp',
      entitlements: [
        {
          kind: 'bundle_included',
          status: 'active',
          endsAt: LATER,
          productKey: 'courage_adventure_bundle',
        },
      ],
      claims: [eligibleClaim()],
      orders: [paidOrder()],
      now: NOW,
    });
    expect(summary.state).toBe('program');
    expect(summary.claimAvailable).toBe(false);
  });

  test('keeps the recovered founders claim locked', () => {
    const { RECOVERED_FOUNDERS_RESERVE_SESSION_ID } = require('../../../netlify/functions/_lib/activationPreviewGuard');
    const summary = summarizeFamilyMembership({
      programType: 'independent_family',
      claims: [eligibleClaim({ checkoutSessionId: RECOVERED_FOUNDERS_RESERVE_SESSION_ID })],
      orders: [paidOrder({ checkoutSessionId: RECOVERED_FOUNDERS_RESERVE_SESSION_ID })],
      env: {},
      now: NOW,
    });
    expect(summary.state).toBe('explore');
  });

  test('calculates the proposed annual savings', () => {
    expect(proposedAnnualSavingsCents()).toBe(2688);
  });
});

function clientFor(tables) {
  return {
    from(name) {
      const rows = tables[name] || [];
      const filters = [];
      const matches = (row) =>
        filters.every(([column, value, op]) => {
          if (op === 'neq') return row[column] !== value;
          if (op === 'in') return value.includes(row[column]);
          return row[column] === value;
        });
      const api = {
        select() {
          return api;
        },
        eq(column, value) {
          filters.push([column, value, 'eq']);
          return api;
        },
        neq(column, value) {
          filters.push([column, value, 'neq']);
          return api;
        },
        in(column, value) {
          filters.push([column, value, 'in']);
          return api;
        },
        maybeSingle() {
          return Promise.resolve({ data: rows.find(matches) || null, error: null });
        },
        then(resolve, reject) {
          return Promise.resolve({ data: rows.filter(matches), error: null }).then(resolve, reject);
        },
      };
      return api;
    },
  };
}

function familyRecord(overrides) {
  return {
    id: 'family-a',
    program_code: 'FAM-A',
    program_type: 'independent_family',
    family_access_code: 'CODE-A',
    admin_email: 'owner@example.test',
    pilot_status: 'active',
    ...overrides,
  };
}

function membershipEvent(headers = {}, body = '{}') {
  return {
    httpMethod: 'POST',
    headers: {
      'x-cc-deploy-context': 'deploy-preview',
      'x-cc-supabase-project': 'staging-project',
      ...headers,
    },
    body,
  };
}

describe('academy family membership read', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      CONTEXT: 'deploy-preview',
      REACT_APP_SUPABASE_EXPECTED_PROJECT_REF: 'staging-project',
      PRODUCTION_SUPABASE_PROJECT_REF: 'bnopaocdqkknjzmmkaen',
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  const programs = [
    familyRecord(),
    familyRecord({
      id: 'family-b',
      program_code: 'FAM-B',
      family_access_code: 'CODE-B',
      admin_email: 'other@example.test',
    }),
    familyRecord({
      id: 'camp-1',
      program_code: 'CAMP-1',
      program_type: 'Camp / Youth Program',
      family_access_code: 'CAMP-CODE',
      admin_email: 'camp@example.test',
    }),
    familyRecord({
      id: 'class-1',
      program_code: 'CLASS-1',
      program_type: 'Teacher / Classroom',
      family_access_code: 'CLASS-CODE',
      admin_email: 'teacher@example.test',
    }),
  ];

  function membershipClient() {
    return clientFor({
      pilot_programs: programs,
      academy_entitlements: [
        {
          family_program_id: 'family-a',
          kind: 'bundle_included',
          status: 'active',
          ends_at: LATER,
          product_key: 'courage_adventure_bundle',
        },
        {
          family_program_id: 'family-b',
          kind: 'bundle_included',
          status: 'active',
          ends_at: SOONER,
          product_key: 'courage_adventure_paperback_bundle',
        },
      ],
      academy_bundle_claims: [],
      bookstore_orders: [],
    });
  }

  test('a valid family credential pair returns only that family membership', async () => {
    const response = await handler(
      membershipEvent({
        'X-Family-Program-Code': 'FAM-A',
        'X-Family-Access-Code': 'CODE-A',
      }),
      {},
      { client: membershipClient(), now: NOW, env: {} },
    );
    const body = JSON.parse(response.body);

    expect(response.statusCode).toBe(200);
    expect(body).toEqual({
      state: 'active',
      bundleLabel: "Founder's Reserve",
      accessThrough: new Date(LATER).toISOString(),
      claimAvailable: false,
    });
    expect(response.body).not.toContain('owner@example.test');
    expect(response.body).not.toContain('CODE-A');
    expect(response.body).not.toContain(SOONER);
  });

  test('rejects a program code without its family access code', async () => {
    const response = await handler(
      membershipEvent({ 'X-Family-Program-Code': 'FAM-A' }, JSON.stringify({ programCode: 'FAM-A' })),
      {},
      { client: membershipClient(), now: NOW, env: {} },
    );
    expect(response.statusCode).toBe(401);
    expect(JSON.parse(response.body)).toEqual({ error: 'membership_unavailable' });
  });

  test('rejects a wrong family access code', async () => {
    const response = await handler(
      membershipEvent({
        'X-Family-Program-Code': 'FAM-A',
        'X-Family-Access-Code': 'WRONG-CODE',
      }),
      {},
      { client: membershipClient(), now: NOW, env: {} },
    );
    expect(response.statusCode).toBe(403);
    expect(response.body).not.toContain(LATER);
  });

  test('rejects family A program code paired with family B access code', async () => {
    const response = await handler(
      membershipEvent({
        'X-Family-Program-Code': 'FAM-A',
        'X-Family-Access-Code': 'CODE-B',
      }),
      {},
      { client: membershipClient(), now: NOW, env: {} },
    );
    expect(response.statusCode).toBe(403);
    expect(response.body).not.toContain(LATER);
    expect(response.body).not.toContain(SOONER);
    expect(response.body).not.toContain('CODE-B');
  });

  test.each(['CAMP-1', 'CLASS-1'])('rejects %s educator credentials', async (programCode) => {
    const accessCode = programCode === 'CAMP-1' ? 'CAMP-CODE' : 'CLASS-CODE';
    const response = await handler(
      membershipEvent({
        'X-Family-Program-Code': programCode,
        'X-Family-Access-Code': accessCode,
      }),
      {},
      { client: membershipClient(), now: NOW, env: {} },
    );
    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body)).toEqual({ error: 'membership_unavailable' });
  });
});
