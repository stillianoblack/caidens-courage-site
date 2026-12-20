export {};

const adminAuth = require('../../../netlify/functions/_lib/adminAuth');

jest.mock('../../../netlify/functions/_lib/adminAuth', () => ({
  json: (statusCode: number, body: unknown, id: string) => ({
    statusCode,
    headers: { 'X-Correlation-Id': id },
    body: JSON.stringify(body),
  }),
  requireAdmin: jest.fn(),
}));

const { handler } = require('../../../netlify/functions/admin-pilot-program-edit');

const current = {
  id: 'program-id',
  program_code: 'CMP-AMHK3U',
  program_name: 'BEIA',
  group_name: 'Morning',
  program_type: 'Camp / Youth Program',
  account_context: 'camp',
  portal_type: 'facilitator',
  pricing_tier: 'camp_pilot',
  payment_status: 'pending',
  facilitator_access_code: 'FAC-KEEP',
  family_access_code: 'FAM-KEEP',
};

function supabaseFor() {
  const writes: Array<Record<string, unknown>> = [];
  const from = jest.fn((table: string) => {
    const chain: Record<string, jest.Mock | Record<string, unknown>> = {};
    chain.select = jest.fn(() => chain);
    chain.eq = jest.fn(() => chain);
    chain.update = jest.fn((payload: Record<string, unknown>) => {
      writes.push({ table, payload });
      chain.updated = payload;
      return chain;
    });
    chain.insert = jest.fn((payload: Record<string, unknown>) => {
      writes.push({ table, payload });
      return Promise.resolve({ error: null });
    });
    chain.maybeSingle = jest.fn(async () => {
      if (table !== 'pilot_programs') return { data: null, error: null };
      if (chain.updated) {
        return {
          data: {
            ...current,
            ...chain.updated,
          },
          error: null,
        };
      }
      return { data: current, error: null };
    });
    return chain;
  });
  return { from, writes };
}

describe('admin program edit endpoint', () => {
  beforeEach(() => jest.clearAllMocks());

  test('rejects a facilitator or signed-out request', async () => {
    adminAuth.requireAdmin.mockResolvedValue({
      response: { statusCode: 401, body: JSON.stringify({ error: 'Authentication required.' }) },
    });
    const response = await handler({
      httpMethod: 'POST',
      body: JSON.stringify({ programCode: current.program_code, displayName: 'BEIA', programType: 'Teacher / Classroom' }),
    });
    expect(response.statusCode).toBe(401);
  });

  test('changes camp to teacher classroom and preserves billing and access codes', async () => {
    const supabase = supabaseFor();
    adminAuth.requireAdmin.mockResolvedValue({
      context: { correlationId: 'edit-1', supabase },
    });
    const response = await handler({
      httpMethod: 'POST',
      body: JSON.stringify({
        programCode: current.program_code,
        displayName: 'BEIA',
        groupName: 'Morning',
        programType: 'Teacher / Classroom',
      }),
    });
    const body = JSON.parse(response.body);
    expect(response.statusCode).toBe(200);
    expect(body.program).toMatchObject({
      programCode: 'CMP-AMHK3U',
      programType: 'Teacher / Classroom',
    });
    const programWrite = supabase.writes.find((write) => write.table === 'pilot_programs');
    expect(programWrite?.payload).toMatchObject({
      program_type: 'Teacher / Classroom',
      account_context: 'classroom',
      portal_type: 'facilitator',
    });
    expect(programWrite?.payload).not.toHaveProperty('pricing_tier');
    expect(programWrite?.payload).not.toHaveProperty('payment_status');
    expect(programWrite?.payload).not.toHaveProperty('program_code');
    expect(programWrite?.payload).not.toHaveProperty('facilitator_access_code');
    const audit = supabase.writes.find((write) => write.table === 'integration_logs');
    expect(audit?.payload).toMatchObject({
      event_name: 'program_type_updated',
      metadata: {
        previousType: 'Camp / Youth Program',
        nextType: 'Teacher / Classroom',
        actor: 'super_admin',
      },
    });
  });

  test('blocks an independent family transition before writing', async () => {
    const supabase = supabaseFor();
    adminAuth.requireAdmin.mockResolvedValue({
      context: { correlationId: 'edit-2', supabase },
    });
    const response = await handler({
      httpMethod: 'POST',
      body: JSON.stringify({
        programCode: current.program_code,
        displayName: 'BEIA',
        groupName: 'Morning',
        programType: 'Independent Family',
      }),
    });
    expect(response.statusCode).toBe(400);
    expect(supabase.writes).toHaveLength(0);
  });
});
