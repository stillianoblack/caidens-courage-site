const mockFrom = jest.fn();

jest.mock('../../../netlify/functions/_lib/crmAuth', () => ({
  correlationId: () => 'child-session-correlation',
  getServerSupabase: () => ({ from: mockFrom }),
  json: (statusCode: number, body: Record<string, unknown>) => ({
    statusCode,
    headers: { 'X-Correlation-Id': 'child-session-correlation' },
    body: JSON.stringify({ ...body, correlationId: 'child-session-correlation' }),
  }),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const endpoint = require('../../../netlify/functions/family-child-session');

const program = {
  id: '9c247ffd-5b8f-4bf5-8ea9-c9958e017089',
  program_code: 'CMP-ABC123',
  program_type: 'independent_family',
  family_access_code: 'FAM-ABC123',
};
const participantId = '11111111-1111-4111-8111-111111111111';
const sessionId = '22222222-2222-4222-8222-222222222222';
const runtimeHeaders = {
  'x-cc-deploy-context': 'production',
  'x-cc-supabase-project': 'bnopaocdqkknjzmmkaen',
};

function query(result: Record<string, unknown>) {
  const value: Record<string, jest.Mock> = {};
  ['select', 'eq', 'neq', 'in', 'order', 'not', 'limit', 'insert', 'update'].forEach((method) => {
    value[method] = jest.fn(() => value);
  });
  value.maybeSingle = jest.fn().mockResolvedValue(result);
  value.single = jest.fn().mockResolvedValue(result);
  value.then = jest.fn((resolve) => Promise.resolve(result).then(resolve));
  return value;
}

function event(body: Record<string, unknown>, headers = true) {
  return {
    httpMethod: 'POST',
    headers: headers
      ? {
          ...runtimeHeaders,
          'x-family-program-code': program.program_code,
          'x-family-access-code': program.family_access_code,
        }
      : runtimeHeaders,
    body: JSON.stringify(body),
  };
}

describe('family child session endpoint', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CONTEXT = 'production';
    process.env.PRODUCTION_SUPABASE_PROJECT_REF = 'bnopaocdqkknjzmmkaen';
  });

  test('returns only allowlisted child-session resume metadata', () => {
    expect(endpoint._test.sanitizeResumePayload({
      route: '/play/session/example/weekly-adventures',
      module: 'week-1',
      week: 1,
      participant_baseline_complete: false,
      access_code: 'must-not-leak',
      student_pin: 'must-not-leak',
      email: 'must-not-leak@example.com',
      rawParticipant: { id: participantId },
    })).toEqual({
      route: '/play/session/example/weekly-adventures',
      module: 'week-1',
      week: 1,
      participant_baseline_complete: false,
    });
  });

  test('hydrates the canonical selected B-4 in the public play-session payload', () => {
    const session = endpoint._test.publicSession({
      id: sessionId,
      child_id: participantId,
      participant_id: participantId,
      organization_id: program.id,
      session_source: 'family_home',
      device_mode: 'home_device',
      status: 'active',
      resume_payload: null,
    }, {
      nickname: 'Nova',
      first_name: 'Nova',
      b4_variant_key: 'fusion',
      b4_variant_selected_at: '2026-08-01T00:00:00.000Z',
    });

    expect(session.resume_payload).toEqual(expect.objectContaining({
      participant_b4_variant_key: 'fusion',
      participant_b4_variant_selected: true,
    }));
  });

  test('returns only sanitized participant directory fields for a camp program', async () => {
    const participantQuery = query({
      data: [{
        id: participantId,
        nickname: 'Ace',
        first_name: 'Trace',
        last_name: 'Tester',
        role: 'student',
        program_code: 'CAMP-TEST',
        created_at: '2026-07-17T00:00:00.000Z',
        grade_level: '3',
        grade_band: '2-3',
        allow_stretch_level: true,
        b4_variant_key: 'courage',
        b4_variant_selected_at: null,
        email: 'must-not-leak@example.com',
        student_pin: 'must-not-leak',
      }],
      error: null,
    });
    const result = await endpoint._test.participantDirectoryForCamp(
      { from: () => participantQuery },
      'CAMP-TEST',
    );
    expect(result.participants).toEqual([{
      id: participantId,
      nickname: 'Ace',
      first_name: 'Trace',
      last_name: 'Tester',
      role: 'student',
      program_code: 'CAMP-TEST',
      created_at: '2026-07-17T00:00:00.000Z',
      grade_level: '3',
      grade_band: '2-3',
      allow_stretch_level: true,
      b4_variant_key: 'courage',
      b4_variant_selected_at: null,
      pin_status: 'missing',
    }]);
  });

  test('falls back to the known-good minimal roster projection when optional columns are unavailable', async () => {
    const missingOptionalColumn = query({
      data: null,
      error: { code: '42703', message: 'column participants.grade_band does not exist' },
    });
    const minimalQuery = query({
      data: [{
        id: participantId,
        nickname: 'Ace',
        first_name: 'Trace',
        role: 'student',
        program_code: 'CAMP-TEST',
        created_at: '2026-07-17T00:00:00.000Z',
      }],
      error: null,
    });
    const from = jest.fn()
      .mockReturnValueOnce(missingOptionalColumn)
      .mockReturnValueOnce(missingOptionalColumn)
      .mockReturnValueOnce(missingOptionalColumn)
      .mockReturnValueOnce(minimalQuery);

    const result = await endpoint._test.participantDirectoryForCamp({ from }, 'CAMP-TEST');

    expect(from).toHaveBeenCalledTimes(4);
    expect(result.participants).toEqual([
      expect.objectContaining({
        id: participantId,
        nickname: 'Ace',
        first_name: 'Trace',
      }),
    ]);
  });

  test('rejects anonymous launch before participant access is evaluated', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'pilot_programs') return query({ data: null, error: null });
      throw new Error(`Unexpected table ${table}`);
    });
    const response = await endpoint.handler(event({ participantId }, false));
    expect(response.statusCode).toBe(401);
  });

  test('continues when only the optional CRM audit table is unavailable', async () => {
    const insert = jest.fn().mockResolvedValue({
      data: null,
      error: { code: 'PGRST205', message: "Could not find the table 'public.admin_audit_events' in the schema cache" },
    });
    const available = await endpoint._test.recordLaunchAudit(
      { from: () => ({ insert }) },
      'child-session-correlation',
      participantId,
      false,
    );
    expect(available).toBe(true);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  test('creates a facilitator camp session through the server and reconciles duplicate launches', async () => {
    const campProgram = {
      id: program.id,
      program_code: 'CAMP-TEST',
      program_type: 'camp',
    };
    const participant = {
      id: participantId,
      role: 'student',
      program_code: campProgram.program_code,
      first_name: 'Trace',
      nickname: 'Ace',
      grade_level: '3',
    };
    const created = {
      id: sessionId,
      child_id: participantId,
      participant_id: participantId,
      organization_id: campProgram.id,
      launched_by_user_id: null,
      session_source: 'facilitator_roster_launch',
      device_mode: 'shared_camp_device',
      status: 'active',
      started_at: '2026-07-17T00:00:00.000Z',
      last_activity_at: '2026-07-17T00:00:00.000Z',
      ended_at: null,
      ended_reason: null,
      device_label: null,
      resume_payload: { participant_display_name: 'Ace' },
      created_at: '2026-07-17T00:00:00.000Z',
      updated_at: '2026-07-17T00:00:00.000Z',
    };
    let kidSessionRead = 0;
    const insert = jest.fn(() => query({ data: created, error: null }));
    const supabase = {
      from: (table: string) => {
        if (table === 'participants') return query({ data: participant, error: null });
        if (table === 'kid_play_sessions') {
          const result = kidSessionRead++ === 0
            ? { data: [], error: null }
            : { data: [created], error: null };
          const q = query(result);
          q.insert = insert;
          q.update = jest.fn(() => query({ data: null, error: null }));
          return q;
        }
        if (table === 'admin_audit_events') {
          const q = query({ data: null, error: null });
          q.insert = jest.fn(() => query({ data: null, error: null }));
          return q;
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const result = await endpoint._test.launchCampSession(
      supabase,
      campProgram,
      participantId,
      {},
      'camp-launch-correlation',
    );
    expect(result.session.id).toBe(sessionId);
    expect(result.reused).toBe(false);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({
      child_id: participantId,
      participant_id: participantId,
      organization_id: campProgram.id,
      session_source: 'facilitator_roster_launch',
      device_mode: 'shared_camp_device',
    }));
  });

  test('returns an active-elsewhere conflict instead of creating a second camp session', async () => {
    const existing = {
      id: sessionId,
      child_id: participantId,
      participant_id: participantId,
      organization_id: program.id,
      session_source: 'facilitator_roster_launch',
      device_mode: 'shared_camp_device',
      status: 'active',
      resume_payload: null,
    };
    const insert = jest.fn();
    const supabase = {
      from: (table: string) => {
        if (table === 'participants') return query({
          data: { id: participantId, role: 'student', program_code: 'CAMP-TEST' },
          error: null,
        });
        if (table === 'kid_play_sessions') {
          const q = query({ data: [existing], error: null });
          q.insert = insert;
          return q;
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const result = await endpoint._test.launchCampSession(
      supabase,
      { id: program.id, program_code: 'CAMP-TEST' },
      participantId,
      {},
      'camp-conflict-correlation',
    );
    expect(result.status).toBe(409);
    expect(result.code).toBe('camp_session_active_elsewhere');
    expect(result.conflict.id).toBe(sessionId);
    expect(insert).not.toHaveBeenCalled();
  });

  test('rejects a participant from another family', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'pilot_programs') return query({ data: program, error: null });
      if (table === 'participants') {
        return query({
          data: { id: participantId, role: 'student', program_code: 'CMP-OTHER' },
          error: null,
        });
      }
      if (table === 'student_family_links') return query({ data: null, error: null });
      throw new Error(`Unexpected table ${table}`);
    });
    const response = await endpoint.handler(event({ participantId }));
    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body).code).toBe('participant_access_denied');
  });

  test('authorizes a claimed linked child and resolves the child program for play', async () => {
    const childProgram = {
      id: '33333333-3333-4333-8333-333333333333',
      program_code: 'CAMP-LINKED',
      program_name: 'Linked Academy',
      program_type: 'camp',
    };
    const participant = {
      id: participantId,
      role: 'student',
      program_code: childProgram.program_code,
      first_name: 'Nova',
      nickname: 'Nova',
    };
    const supabase = {
      from: (table: string) => {
        if (table === 'participants') return query({ data: participant, error: null });
        if (table === 'student_family_links') {
          return query({
            data: {
              id: 'family-link-1',
              student_id: participantId,
              family_program_code: program.program_code,
              parent_claimed: true,
            },
            error: null,
          });
        }
        if (table === 'pilot_programs') return query({ data: childProgram, error: null });
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const result = await endpoint._test.participantForFamily(
      supabase,
      participantId,
      program.program_code,
    );
    expect(result.participant).toEqual(participant);
    expect(result.childProgram).toEqual(childProgram);
  });

  test('reuses the exact active family child session without inserting another', async () => {
    const existing = {
      id: sessionId,
      child_id: participantId,
      participant_id: participantId,
      organization_id: program.id,
      launched_by_user_id: null,
      session_source: 'family_home',
      device_mode: 'home_device',
      status: 'active',
      started_at: '2026-07-15T00:00:00.000Z',
      last_activity_at: '2026-07-15T00:00:00.000Z',
      ended_at: null,
      ended_reason: null,
      device_label: null,
      resume_payload: null,
      created_at: '2026-07-15T00:00:00.000Z',
      updated_at: '2026-07-15T00:00:00.000Z',
    };
    const sessionInsert = jest.fn();
    mockFrom.mockImplementation((table: string) => {
      if (table === 'pilot_programs') return query({ data: program, error: null });
      if (table === 'participants') {
        return query({
          data: {
            id: participantId,
            role: 'student',
            program_code: program.program_code,
            first_name: 'Trace',
            nickname: 'Ace',
            student_pin_enabled: true,
            student_pin_hash: 'redacted',
            student_pin_fingerprint: 'redacted',
          },
          error: null,
        });
      }
      if (table === 'kid_play_sessions') {
        const q = query({ data: [existing], error: null });
        q.update = jest.fn(() => query({ data: { ...existing, resume_payload: { participant_display_name: 'Ace' } }, error: null }));
        q.insert = sessionInsert;
        return q;
      }
      if (table === 'admin_audit_events') {
        const q = query({ data: null, error: null });
        q.insert = jest.fn(() => query({ data: null, error: null }));
        return q;
      }
      throw new Error(`Unexpected table ${table}`);
    });

    const response = await endpoint.handler(event({ participantId }));
    const body = JSON.parse(response.body);
    expect(response.statusCode).toBe(200);
    expect(body.reused).toBe(true);
    expect(body.session.id).toBe(sessionId);
    expect(body.session.resume_payload).toEqual(
      expect.objectContaining({
        participant_display_name: 'Ace',
        participant_first_name: 'Trace',
      }),
    );
    expect(body.session).not.toHaveProperty('student_pin_hash');
    expect(sessionInsert).not.toHaveBeenCalled();
  });

  test('saves grade through the validated child session without rewriting grade band', async () => {
    const existing = {
      id: sessionId,
      child_id: participantId,
      participant_id: participantId,
      organization_id: program.id,
      session_source: 'family_home',
      status: 'active',
    };
    const participantQuery = query({
      data: { id: participantId, role: 'student', program_code: program.program_code },
      error: null,
    });
    const updateGrade = jest.fn(() => query({
      data: { id: participantId, grade_level: '3' },
      error: null,
    }));
    participantQuery.update = updateGrade;
    mockFrom.mockImplementation((table: string) => {
      if (table === 'pilot_programs') return query({ data: program, error: null });
      if (table === 'kid_play_sessions') return query({ data: existing, error: null });
      if (table === 'participants') return participantQuery;
      throw new Error(`Unexpected table ${table}`);
    });

    const response = await endpoint.handler({
      ...event({ action: 'grade', gradeLevel: '3' }),
      httpMethod: 'PATCH',
      rawQuery: `sessionId=${sessionId}`,
    });
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).gradeLevel).toBe('3');
    expect(updateGrade).toHaveBeenCalledWith({ grade_level: '3' });
  });

  test('persists a completed baseline once and marks the exact child session complete', async () => {
    const existing = {
      id: sessionId,
      child_id: participantId,
      participant_id: participantId,
      organization_id: program.id,
      session_source: 'family_home',
      status: 'active',
      resume_payload: { route: '/weekly-adventures' },
    };
    const participant = {
      id: participantId,
      role: 'student',
      program_code: program.program_code,
      grade_level: '3',
    };
    const assessmentInsert = jest.fn(() => query({ data: null, error: null }));
    const sessionUpdate = jest.fn((patch) =>
      query({ data: { ...existing, ...patch }, error: null }),
    );

    mockFrom.mockImplementation((table: string) => {
      if (table === 'pilot_programs') return query({ data: program, error: null });
      if (table === 'participants') return query({ data: participant, error: null });
      if (table === 'assessment_results_v2') {
        const q = query({ data: [], error: null });
        q.insert = assessmentInsert;
        return q;
      }
      if (table === 'assessment_results') {
        return query({ data: null, error: null });
      }
      if (table === 'kid_play_sessions') {
        const q = query({ data: existing, error: null });
        q.update = sessionUpdate;
        return q;
      }
      throw new Error(`Unexpected table ${table}`);
    });

    const response = await endpoint.handler({
      ...event({
        action: 'baseline',
        record: {
          completedModules: ['feelings', 'reading', 'focus-moves'],
          feelingsScore: 8,
          readingScore: 4,
          focusMovesScore: 4,
          completedAt: '2026-07-15T15:25:00.000Z',
        },
      }),
      httpMethod: 'PATCH',
      rawQuery: `sessionId=${sessionId}`,
    });

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).baselineComplete).toBe(true);
    expect(assessmentInsert).toHaveBeenCalledTimes(1);
    expect(sessionUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        resume_payload: expect.objectContaining({ participant_baseline_complete: true }),
      }),
    );
  });
});

export {};
