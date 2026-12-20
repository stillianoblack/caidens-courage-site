const fs = require('fs');
const path = require('path');
const {
  RECOVERY_MESSAGE,
  RETURNING_MESSAGE,
  VERIFICATION_MESSAGE,
  claimAdultCampFamily,
  suggestedFamilyProgramCode,
} = require('../../../netlify/functions/_lib/adultCampFamilyClaim');

process.env.LOCAL_SUPABASE_ISOLATED = 'true';
process.env.FAMILY_CLAIM_CODE_KEY = 'test-family-claim-key';

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createMemorySupabase(seed) {
  const state = {
    programs: clone(seed.programs || []),
    participants: clone(seed.participants || []),
    links: clone(seed.links || []),
    assessments: clone(seed.assessments || []),
    verifications: [],
    attempts: [],
    sink: [],
  };

  function tableRows(table) {
    if (table === 'pilot_programs') return state.programs;
    if (table === 'participants') return state.participants;
    if (table === 'student_family_links') return state.links;
    if (table === 'assessment_results') return state.assessments;
    if (table === 'family_claim_verifications') return state.verifications;
    if (table === 'family_claim_attempts') return state.attempts;
    if (table === 'family_claim_email_sink') return state.sink;
    throw new Error(`unexpected table ${table}`);
  }

  function matches(row, filters) {
    return filters.every((filter) => {
      if (filter.op === 'eq') return row[filter.column] === filter.value;
      if (filter.op === 'neq') return row[filter.column] !== filter.value;
      if (filter.op === 'is') return filter.value === null ? row[filter.column] == null : row[filter.column] === filter.value;
      if (filter.op === 'gte') return String(row[filter.column] || '') >= String(filter.value);
      if (filter.op === 'or') return true;
      return false;
    });
  }

  function from(table) {
    const filters = [];
    let action = 'select';
    let payload = null;
    const api = {
      select() {
        return api;
      },
      insert(value) {
        action = 'insert';
        payload = value;
        return api;
      },
      update(value) {
        action = 'update';
        payload = value;
        return api;
      },
      eq(column, value) {
        filters.push({ op: 'eq', column, value });
        return api;
      },
      neq(column, value) {
        filters.push({ op: 'neq', column, value });
        return api;
      },
      is(column, value) {
        filters.push({ op: 'is', column, value });
        return api;
      },
      gte(column, value) {
        filters.push({ op: 'gte', column, value });
        return api;
      },
      or(expression) {
        filters.push({ op: 'or', expression });
        return api;
      },
      order() {
        return api;
      },
      limit() {
        return api;
      },
      async maybeSingle() {
        const rows = tableRows(table).filter((row) => matches(row, filters));
        if (action === 'update') {
          if (!rows.length) return { data: null, error: null };
          Object.assign(rows[0], payload);
          return { data: clone(rows[0]), error: null };
        }
        return { data: rows[0] ? clone(rows[0]) : null, error: null };
      },
      async single() {
        if (action === 'insert') {
          const rows = tableRows(table);
          if (table === 'student_family_links') {
            const duplicate = rows.find(
              (row) =>
                row.student_id === payload.student_id &&
                row.camp_program_code === payload.camp_program_code,
            );
            if (duplicate) {
              return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "student_family_links_student_camp_unique"' } };
            }
          }
          if (table === 'pilot_programs') {
            const duplicate = rows.find((row) => row.program_code === payload.program_code);
            if (duplicate) {
              return { data: null, error: { code: '23505', message: 'duplicate program_code' } };
            }
          }
          const created = { id: `${table}-${rows.length + 1}`, ...payload };
          rows.push(created);
          return { data: clone(created), error: null };
        }
        const rows = tableRows(table).filter((row) => matches(row, filters));
        return { data: rows[0] ? clone(rows[0]) : null, error: rows[0] ? null : { message: 'not found' } };
      },
      then(resolve, reject) {
        if (action === 'insert') {
          return api.single().then(resolve, reject);
        }
        return api.maybeSingle().then(resolve, reject);
      },
    };
    return api;
  }

  async function rpc(name, args) {
    if (name !== 'consume_family_claim_invitation') {
      return { data: null, error: { message: 'unknown rpc' } };
    }
    const student = state.participants.find((row) => row.id === args.p_participant_id);
    if (
      !student ||
      student.family_claim_code !== args.p_claim_code ||
      student.family_claim_code_used_at ||
      student.family_claim_code_revoked_at ||
      (student.family_claim_code_expires_at && new Date(student.family_claim_code_expires_at) <= new Date(args.p_now))
    ) {
      return { data: false, error: null };
    }
    student.family_claim_code_used_at = args.p_now;
    return { data: true, error: null };
  }

  return { from, rpc, state };
}

async function completeAuthorizedClaim(supabase, body) {
  const requested = await claimAdultCampFamily(supabase, campProgram, {
    ...body,
    action: 'request_verification',
  });
  if (requested.code !== 'verification_required') return requested;
  const code = supabase.state.sink[supabase.state.sink.length - 1]?.verification_code;
  return claimAdultCampFamily(supabase, campProgram, {
    ...body,
    action: 'complete_claim',
    verificationCode: code,
  });
}

const campProgram = {
  id: 'camp-1',
  program_code: 'CAMP-TEST',
  program_name: 'Test Camp',
  program_type: 'Camp / Youth Program',
  family_access_code: 'CAMP-TEST-FAMILY',
  pilot_status: 'active',
};

const student = {
  id: '11111111-1111-4111-8111-111111111111',
  role: 'student',
  program_code: 'CAMP-TEST',
  first_name: 'Jordan',
  nickname: 'Jo',
  family_claim_code: 'CLAIM-ABCD-EFGH',
  family_claim_code_used_at: null,
  family_account_id: null,
  guardian_email: 'guardian@example.com',
};

const unclaimedLink = {
  id: 'link-1',
  student_id: student.id,
  camp_program_code: 'CAMP-TEST',
  family_program_code: null,
  parent_email: 'guardian@example.com',
  parent_last_name: 'Lee',
  parent_claimed: false,
  claimed_at: null,
};

const authorizedBody = {
  claimCode: 'CLAIM-ABCD-EFGH',
  parentFirstName: 'Alex',
  parentLastName: 'Lee',
  parentEmail: 'guardian@example.com',
  parentRole: 'Parent',
  childFirstName: 'Jordan',
};

describe('adult camp family claim authorization', () => {
  test('authorized guardian claims an existing unclaimed camp student without inserting a duplicate', async () => {
    const supabase = createMemorySupabase({
      programs: [campProgram],
      participants: [student],
      links: [unclaimedLink],
    });

    const result = await completeAuthorizedClaim(supabase, authorizedBody);
    expect(result.ok).toBe(true);
    expect(supabase.state.links).toHaveLength(1);
    expect(supabase.state.links[0].id).toBe('link-1');
    expect(supabase.state.links[0].parent_claimed).toBe(true);
    expect(supabase.state.links[0].family_program_code).toMatch(/^FAMILY-LEE-/);
    expect(supabase.state.participants[0].id).toBe(student.id);
  });

  test('returning authorized guardian retry reuses the existing claimed relationship', async () => {
    const family = {
      id: 'family-1',
      program_code: 'FAMILY-LEE-2026',
      program_name: 'Lee Family',
      program_type: 'independent_family',
      admin_email: 'guardian@example.com',
      family_access_code: 'FAMILY-LEE-2026-FAMILY',
      pilot_status: 'active',
    };
    const supabase = createMemorySupabase({
      programs: [campProgram, family],
      participants: [{ ...student, family_claim_code_used_at: '2026-12-01T00:00:00.000Z' }],
      links: [{
        ...unclaimedLink,
        family_program_code: family.program_code,
        parent_claimed: true,
        claimed_at: '2026-12-01T00:00:00.000Z',
      }],
    });

    const first = await claimAdultCampFamily(supabase, campProgram, authorizedBody);
    const second = await claimAdultCampFamily(supabase, campProgram, authorizedBody);
    expect(first.ok).toBe(false);
    expect(second.ok).toBe(false);
    expect(first.message).toBe(RETURNING_MESSAGE);
    expect(second.message).toBe(RETURNING_MESSAGE);
    expect(supabase.state.links).toHaveLength(1);
    expect(supabase.state.programs.filter((row) => row.program_type === 'independent_family')).toHaveLength(1);
  });

  test('camp code and child name without a claim code cannot claim a student', async () => {
    const supabase = createMemorySupabase({
      programs: [campProgram],
      participants: [student],
      links: [unclaimedLink],
    });
    const result = await claimAdultCampFamily(supabase, campProgram, {
      ...authorizedBody,
      claimCode: '',
    });
    expect(result.ok).toBe(false);
    expect(result.message).toBe(RECOVERY_MESSAGE);
    expect(supabase.state.links[0].parent_claimed).toBe(false);
  });

  test('unverified email alone cannot claim a student', async () => {
    const supabase = createMemorySupabase({
      programs: [campProgram],
      participants: [student],
      links: [unclaimedLink],
    });
    const result = await claimAdultCampFamily(supabase, campProgram, {
      ...authorizedBody,
      claimCode: 'CLAIM-ZZZZ-YYYY',
      parentEmail: 'guardian@example.com',
    });
    expect(result.ok).toBe(false);
    expect(result.message).toBe(RECOVERY_MESSAGE);
    expect(JSON.stringify(result)).not.toContain('guardian@example.com');
    expect(supabase.state.links[0].parent_claimed).toBe(false);
  });

  test('mismatched stored parent email cannot be overridden by a submitted email', async () => {
    const supabase = createMemorySupabase({
      programs: [campProgram],
      participants: [student],
      links: [unclaimedLink],
    });
    const result = await claimAdultCampFamily(supabase, campProgram, {
      ...authorizedBody,
      parentEmail: 'other-adult@example.com',
    });
    expect(result.ok).toBe(false);
    expect(result.message).toBe(RECOVERY_MESSAGE);
    expect(JSON.stringify(result)).not.toContain('guardian@example.com');
    expect(supabase.state.links[0].parent_claimed).toBe(false);
  });

  test('empty stored parent email does not authorize an arbitrary adult', async () => {
    const supabase = createMemorySupabase({
      programs: [campProgram],
      participants: [{ ...student, guardian_email: null }],
      links: [{ ...unclaimedLink, parent_email: null }],
    });
    const result = await claimAdultCampFamily(supabase, campProgram, {
      ...authorizedBody,
      claimCode: '',
      parentEmail: 'stranger@example.com',
    });
    expect(result.ok).toBe(false);
    expect(supabase.state.links[0].parent_claimed).toBe(false);
    expect(supabase.state.links[0].parent_email).toBeNull();
  });

  test('existing family ownership cannot be overwritten', async () => {
    const otherFamily = {
      id: 'family-other',
      program_code: 'FAMILY-OTHER-2026',
      program_name: 'Other Family',
      program_type: 'independent_family',
      admin_email: 'other@example.com',
      family_access_code: 'FAMILY-OTHER-2026-FAMILY',
      pilot_status: 'active',
    };
    const supabase = createMemorySupabase({
      programs: [campProgram, otherFamily],
      participants: [student],
      links: [{
        ...unclaimedLink,
        family_program_code: otherFamily.program_code,
        parent_email: 'other@example.com',
        parent_claimed: true,
      }],
    });
    const result = await claimAdultCampFamily(supabase, campProgram, authorizedBody);
    expect(result.ok).toBe(false);
    expect(result.message).toBe(RETURNING_MESSAGE);
    expect(JSON.stringify(result)).not.toContain('other@example.com');
    expect(supabase.state.links[0].family_program_code).toBe('FAMILY-OTHER-2026');
    expect(supabase.state.links[0].parent_email).toBe('other@example.com');
  });

  test('two families with the same last name do not share a family program', async () => {
    const existingFamily = {
      id: 'family-lee',
      program_code: suggestedFamilyProgramCode('Lee'),
      program_name: 'Lee Family',
      program_type: 'independent_family',
      admin_email: 'first-lee@example.com',
      family_access_code: `${suggestedFamilyProgramCode('Lee')}-FAMILY`,
      pilot_status: 'active',
    };
    const supabase = createMemorySupabase({
      programs: [campProgram, existingFamily],
      participants: [student],
      links: [unclaimedLink],
    });
    const result = await completeAuthorizedClaim(supabase, authorizedBody);
    expect(result.ok).toBe(true);
    expect(result.program.program_code).not.toBe(existingFamily.program_code);
    expect(result.program.admin_email).toBe('guardian@example.com');
    expect(supabase.state.programs.find((row) => row.program_code === existingFamily.program_code).admin_email)
      .toBe('first-lee@example.com');
  });

  test('mistyped child name does not create a student or claim the roster child', async () => {
    const supabase = createMemorySupabase({
      programs: [campProgram],
      participants: [student],
      links: [unclaimedLink],
    });
    const result = await claimAdultCampFamily(supabase, campProgram, {
      ...authorizedBody,
      childFirstName: 'Jordyn',
    });
    expect(result.ok).toBe(false);
    expect(supabase.state.participants).toHaveLength(1);
    expect(supabase.state.links[0].parent_claimed).toBe(false);
  });

  test('duplicate insert conflict revalidates ownership and does not create a second link', async () => {
    const supabase = createMemorySupabase({
      programs: [campProgram],
      participants: [student],
      links: [],
    });
    const originalFrom = supabase.from.bind(supabase);
    let inserts = 0;
    supabase.from = (table) => {
      const api = originalFrom(table);
      if (table !== 'student_family_links') return api;
      const originalSingle = api.single.bind(api);
      api.single = async () => {
        inserts += 1;
        if (inserts === 1) {
          supabase.state.links.push({
            ...unclaimedLink,
            family_program_code: 'FAMILY-LEE-2026',
            parent_claimed: true,
          });
          supabase.state.programs.push({
            id: 'family-race',
            program_code: 'FAMILY-LEE-2026',
            program_type: 'independent_family',
            admin_email: 'guardian@example.com',
            family_access_code: 'FAMILY-LEE-2026-FAMILY',
            pilot_status: 'active',
            program_name: 'Lee Family',
          });
          return {
            data: null,
            error: { code: '23505', message: 'duplicate key value violates unique constraint "student_family_links_student_camp_unique"' },
          };
        }
        return originalSingle();
      };
      return api;
    };

    const result = await completeAuthorizedClaim(supabase, authorizedBody);
    expect(result.ok).toBe(false);
    expect(supabase.state.links).toHaveLength(1);
  });

  test('historical assessment records remain unchanged during claim', async () => {
    const historical = { id: 'assess-1', email: 'guardian@example.com', total_score: 9 };
    const supabase = createMemorySupabase({
      programs: [campProgram],
      participants: [student],
      links: [unclaimedLink],
      assessments: [historical],
    });
    await completeAuthorizedClaim(supabase, authorizedBody);
    expect(supabase.state.assessments).toEqual([historical]);
  });

  test('first-time claim requires email verification before ownership changes', async () => {
    const supabase = createMemorySupabase({
      programs: [campProgram],
      participants: [student],
      links: [unclaimedLink],
    });
    const requested = await claimAdultCampFamily(supabase, campProgram, authorizedBody);
    expect(requested.ok).toBe(false);
    expect(requested.code).toBe('verification_required');
    expect(requested.message).toBe(VERIFICATION_MESSAGE);
    expect(supabase.state.links[0].parent_claimed).toBe(false);
    expect(supabase.state.sink).toHaveLength(1);
  });

  test('expired and revoked claim codes are rejected', async () => {
    const expired = createMemorySupabase({
      programs: [campProgram],
      participants: [{ ...student, family_claim_code_expires_at: '2020-01-01T00:00:00.000Z' }],
      links: [unclaimedLink],
    });
    const revoked = createMemorySupabase({
      programs: [campProgram],
      participants: [{ ...student, family_claim_code_revoked_at: '2026-12-01T00:00:00.000Z' }],
      links: [unclaimedLink],
    });
    expect((await claimAdultCampFamily(expired, campProgram, authorizedBody)).ok).toBe(false);
    expect((await claimAdultCampFamily(revoked, campProgram, authorizedBody)).ok).toBe(false);
    expect(expired.state.links[0].parent_claimed).toBe(false);
    expect(revoked.state.links[0].parent_claimed).toBe(false);
  });

  test('adult registration no longer uses the client-side camp insert path', () => {
    const flow = fs.readFileSync(path.join(process.cwd(), 'src/components/adult-assessment/AdultGrowthCheckFlow.tsx'), 'utf8');
    const api = fs.readFileSync(path.join(process.cwd(), 'src/lib/adultCampFamilyClaimApi.ts'), 'utf8');
    expect(flow).toContain('claimAdultCampFamilyFromAssessment');
    expect(flow).not.toContain('linkParentChildFromCampAssessment');
    expect(flow).toContain('ADULT_CLAIM_RECOVERY_MESSAGE');
    expect(api).toContain(RECOVERY_MESSAGE);
  });

  test('unique student-camp index remains defined', () => {
    const sql = fs.readFileSync(path.join(process.cwd(), 'supabase/student_family_links_camp_parent_claim.sql'), 'utf8');
    expect(sql).toContain('student_family_links_student_camp_unique');
    expect(sql).toContain('(student_id, camp_program_code)');
  });
});
