
export type ParticipantReassignmentInput = {
  oldProgramCode: string;
  newProgramCode: string;
  participantId?: string;
  nickname?: string;
  firstName?: string;
};

export type ReassignmentTableCount = {
  table: string;
  count: number;
};

export type ParticipantReassignmentPreview = {
  input: ParticipantReassignmentInput;
  participantIds: string[];
  tables: ReassignmentTableCount[];
  log: string[];
  error?: string;
};

function normalizeCode(value: string): string {
  return value.trim().toUpperCase();
}

function normalizeText(value: string | undefined): string {
  return value?.trim() ?? '';
}

function escapeSql(value: string): string {
  return value.replace(/'/g, "''");
}

function buildParticipantFilter(input: ParticipantReassignmentInput): {
  participantIds: string[];
  participantWhereSql: string;
  assessmentLegacyWhereSql: string;
  log: string[];
} {
  const oldCode = normalizeCode(input.oldProgramCode);
  const participantId = normalizeText(input.participantId);
  const nickname = normalizeText(input.nickname);
  const firstName = normalizeText(input.firstName);
  const log: string[] = [
    `old_program_code: ${oldCode}`,
    `new_program_code: ${normalizeCode(input.newProgramCode)}`,
    `participant_id: ${participantId || '(none)'}`,
  ];

  if (participantId) {
    const where = `id = '${escapeSql(participantId)}' AND program_code = '${escapeSql(oldCode)}'`;
    return {
      participantIds: [participantId],
      participantWhereSql: where,
      assessmentLegacyWhereSql: `(student_id = '${escapeSql(participantId)}' OR nickname = (SELECT nickname FROM public.participants WHERE id = '${escapeSql(participantId)}' LIMIT 1) OR child_nickname = (SELECT nickname FROM public.participants WHERE id = '${escapeSql(participantId)}' LIMIT 1)) AND program_code = '${escapeSql(oldCode)}'`,
      log,
    };
  }

  if (!nickname && !firstName) {
    throw new Error('Provide participant_id or nickname/first_name for reassignment matching.');
  }

  const clauses = [`program_code = '${escapeSql(oldCode)}'`];
  if (nickname) clauses.push(`lower(nickname) = lower('${escapeSql(nickname)}')`);
  if (firstName) clauses.push(`lower(first_name) = lower('${escapeSql(firstName)}')`);
  const where = clauses.join(' AND ');
  log.push(`match: nickname=${nickname || '(any)'}, first_name=${firstName || '(any)'}`);

  const legacyClauses = [`program_code = '${escapeSql(oldCode)}'`];
  if (nickname) {
    legacyClauses.push(
      `(lower(nickname) = lower('${escapeSql(nickname)}') OR lower(child_nickname) = lower('${escapeSql(nickname)}'))`,
    );
  }
  if (firstName) {
    legacyClauses.push(`lower(first_name) = lower('${escapeSql(firstName)}')`);
  }

  return {
    participantIds: [],
    participantWhereSql: where,
    assessmentLegacyWhereSql: legacyClauses.join(' AND '),
    log,
  };
}

/** Read-only preview — counts rows that would be reassigned. */
export async function previewParticipantReassignment(
  input: ParticipantReassignmentInput,
): Promise<ParticipantReassignmentPreview> {
  const oldCode = normalizeCode(input.oldProgramCode);
  const newCode = normalizeCode(input.newProgramCode);

  if (!oldCode || !newCode) {
    return {
      input,
      participantIds: [],
      tables: [],
      log: [],
      error: 'Old and new program codes are required.',
    };
  }

  if (oldCode === newCode) {
    return {
      input,
      participantIds: [],
      tables: [],
      log: [],
      error: 'Old and new program codes must be different.',
    };
  }

  const { postAdminFunction } = await import('./adminAuthorizedApi');
  const result = await postAdminFunction<ParticipantReassignmentPreview>(
    '/.netlify/functions/admin-participant-reassignment',
    { ...input, action: 'preview' },
  );
  if (!result.payload) {
    return {
      input,
      participantIds: [],
      tables: [],
      log: [],
      error: 'Participant reassignment requires an authorized server endpoint.',
    };
  }
  return result.payload;
}

/** Generates SQL for manual execution in Supabase — does not run updates. */
export function generateParticipantReassignmentSql(input: ParticipantReassignmentInput): {
  sql: string;
  log: string[];
  error?: string;
} {
  const oldCode = normalizeCode(input.oldProgramCode);
  const newCode = normalizeCode(input.newProgramCode);

  if (!oldCode || !newCode) {
    return { sql: '', log: [], error: 'Old and new program codes are required.' };
  }

  if (oldCode === newCode) {
    return { sql: '', log: [], error: 'Old and new program codes must be different.' };
  }

  try {
    const filter = buildParticipantFilter(input);
    const participantSubquery = `SELECT id FROM public.participants WHERE ${filter.participantWhereSql}`;
    const log = [
      ...filter.log,
      '-- Review counts before running. Execute in a transaction and verify row counts.',
      '-- BEGIN;',
    ];

    const statements = [
      `-- participants (${filter.participantWhereSql})`,
      `UPDATE public.participants SET program_code = '${escapeSql(newCode)}' WHERE ${filter.participantWhereSql};`,
      `-- module_results (participant_id in matched participants)`,
      `UPDATE public.module_results SET program_code = '${escapeSql(newCode)}' WHERE program_code = '${escapeSql(oldCode)}' AND participant_id IN (${participantSubquery});`,
      `-- assessment_results_v2`,
      `UPDATE public.assessment_results_v2 SET program_code = '${escapeSql(newCode)}' WHERE program_code = '${escapeSql(oldCode)}' AND participant_id IN (${participantSubquery});`,
      `-- assessment_results (legacy)`,
      `UPDATE public.assessment_results SET program_code = '${escapeSql(newCode)}' WHERE ${filter.assessmentLegacyWhereSql};`,
      `-- student_gallery_items`,
      `UPDATE public.student_gallery_items SET program_code = '${escapeSql(newCode)}' WHERE program_code = '${escapeSql(oldCode)}' AND (student_nickname IN (SELECT nickname FROM public.participants WHERE ${filter.participantWhereSql}) OR program_code = '${escapeSql(oldCode)}');`,
      '-- COMMIT;',
    ];

    return { sql: statements.join('\n\n'), log };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not generate SQL.';
    return { sql: '', log: [], error: message };
  }
}
