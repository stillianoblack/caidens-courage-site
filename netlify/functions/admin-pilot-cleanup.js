const { json, requireAdmin } = require('./_lib/adminAuth');
const { writeAdminAudit } = require('./_lib/adminAudit');
const { protectionDecision } = require('./_lib/adminProgramProtection');

const CLEANUP_TABLES = [
  ['pilot_programs', 'program_code'],
  ['participants', 'program_code'],
  ['assessment_results_v2', 'program_code'],
  ['assessment_results', 'program_code'],
  ['module_results', 'program_code'],
  ['student_gallery_items', 'program_code'],
  ['family_child_goals', 'program_code'],
  ['program_goals', 'program_code'],
];

function normalizeCode(value) {
  return String(value || '').trim().toUpperCase();
}

async function countEq(supabase, table, column, value) {
  const { count, error } = await supabase
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq(column, value);
  if (error) {
    return { table, count: 0, note: 'Count unavailable' };
  }
  return { table, count: count ?? 0 };
}

async function loadProgram(supabase, code) {
  const withProtection = await supabase
    .from('pilot_programs')
    .select('program_code, program_name, pilot_status, protection_level')
    .eq('program_code', code)
    .maybeSingle();
  if (!withProtection.error) return withProtection;
  return supabase
    .from('pilot_programs')
    .select('program_code, program_name, pilot_status')
    .eq('program_code', code)
    .maybeSingle();
}

async function archiveColumnsAvailable(supabase) {
  const probe = await supabase.from('pilot_programs').select('archived_at, archived_by').limit(1);
  return !probe.error;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method not allowed.' }, 'method-not-allowed');
  }
  const auth = await requireAdmin(event);
  if (auth.response) return auth.response;
  const supabase = auth.context.supabase;

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Invalid request.' }, auth.context.correlationId);
  }

  const action = String(body.action || '').trim();
  const code = normalizeCode(body.programCode);
  if (!code) return json(400, { error: 'Program code is required.' }, auth.context.correlationId);

  try {
    if (action === 'preview') {
      const program = await loadProgram(supabase, code);
      if (program.error) return json(500, { error: 'Program lookup failed.' }, auth.context.correlationId);
      if (!program.data) {
        return json(200, {
          programCode: code,
          programName: '',
          pilotStatus: '',
          canArchive: false,
          canDelete: false,
          canRegenerateCodes: false,
          canChangePortalType: false,
          protectionLevel: 'testing',
          archiveColumnsAvailable: false,
          tables: [],
          error: 'Pilot program not found.',
        }, auth.context.correlationId);
      }
      const tables = [];
      for (const [table, column] of CLEANUP_TABLES) {
        tables.push(await countEq(supabase, table, column, code));
      }
      const links = await supabase
        .from('student_family_links')
        .select('id', { count: 'exact', head: true })
        .or(`camp_program_code.eq.${code},family_program_code.eq.${code}`);
      tables.push({
        table: 'student_family_links',
        count: links.error ? 0 : (links.count ?? 0),
        ...(links.error ? { note: 'Count unavailable' } : {}),
      });
      const archiveDecision = protectionDecision(program.data, 'archive');
      const deleteDecision = protectionDecision(program.data, 'delete');
      await writeAdminAudit(supabase, {
        action: 'admin_cleanup_preview',
        metadata: { programCode: code },
      });
      return json(200, {
        programCode: code,
        programName: program.data.program_name ?? '',
        pilotStatus: program.data.pilot_status ?? '',
        canArchive: archiveDecision.allowed,
        canDelete: deleteDecision.allowed,
        canRegenerateCodes: false,
        canChangePortalType: false,
        protectionLevel: program.data.protection_level || 'testing',
        archiveColumnsAvailable: await archiveColumnsAvailable(supabase),
        tables,
      }, auth.context.correlationId);
    }

    const program = await loadProgram(supabase, code);
    if (program.error || !program.data) {
      return json(404, { success: false, message: 'Pilot program not found.' }, auth.context.correlationId);
    }

    if (action === 'archive') {
      const decision = protectionDecision(program.data, 'archive');
      if (!decision.allowed) {
        return json(403, { success: false, message: decision.message }, auth.context.correlationId);
      }
      const patch = { pilot_status: 'archived' };
      if (await archiveColumnsAvailable(supabase)) {
        patch.archived_at = new Date().toISOString();
        patch.archived_by = 'admin';
      }
      const updated = await supabase.from('pilot_programs').update(patch).eq('program_code', code);
      if (updated.error) return json(500, { success: false, message: 'Program could not be archived.' }, auth.context.correlationId);
      await writeAdminAudit(supabase, { action: 'admin_cleanup_archive', metadata: { programCode: code } });
      return json(200, { success: true, message: 'Pilot archived. Active portals will no longer unlock this program.' }, auth.context.correlationId);
    }

    if (action === 'restore') {
      const patch = { pilot_status: 'active' };
      if (await archiveColumnsAvailable(supabase)) {
        patch.archived_at = null;
        patch.archived_by = null;
      }
      const updated = await supabase.from('pilot_programs').update(patch).eq('program_code', code);
      if (updated.error) return json(500, { success: false, message: 'Program could not be restored.' }, auth.context.correlationId);
      await writeAdminAudit(supabase, { action: 'admin_cleanup_restore', metadata: { programCode: code } });
      return json(200, { success: true, message: 'Pilot restored to active status.' }, auth.context.correlationId);
    }

    if (action === 'delete') {
      const decision = protectionDecision(program.data, 'delete');
      if (!decision.allowed) {
        return json(403, { success: false, message: decision.message }, auth.context.correlationId);
      }
      const deleted = await supabase.from('pilot_programs').delete().eq('program_code', code);
      if (deleted.error) return json(500, { success: false, message: 'Program could not be deleted.' }, auth.context.correlationId);
      await writeAdminAudit(supabase, { action: 'admin_cleanup_delete', metadata: { programCode: code } });
      return json(200, { success: true, message: 'Pilot program row deleted. Related records were not hard-deleted.' }, auth.context.correlationId);
    }

    if (action === 'estimated_range') {
      const range = String(body.estimatedStudentCountRange || '').trim() || null;
      const updated = await supabase
        .from('pilot_programs')
        .update({ estimated_student_count_range: range })
        .eq('program_code', code);
      if (updated.error) return json(500, { success: false, message: 'Estimated student range could not be updated.' }, auth.context.correlationId);
      await writeAdminAudit(supabase, { action: 'admin_cleanup_estimated_range', metadata: { programCode: code } });
      return json(200, { success: true, message: 'Estimated student range updated.' }, auth.context.correlationId);
    }

    if (action === 'protection_level') {
      const level = String(body.protectionLevel || '').trim().toLowerCase();
      const updated = await supabase
        .from('pilot_programs')
        .update({ protection_level: level })
        .eq('program_code', code);
      if (updated.error) return json(500, { success: false, message: 'Protection level could not be updated.' }, auth.context.correlationId);
      await writeAdminAudit(supabase, { action: 'admin_cleanup_protection_level', metadata: { programCode: code } });
      return json(200, { success: true, message: `Protection level updated to ${level}.` }, auth.context.correlationId);
    }

    return json(400, { error: 'Unknown cleanup action.' }, auth.context.correlationId);
  } catch (err) {
    return json(500, { error: 'Cleanup request failed.' }, auth.context.correlationId);
  }
};
