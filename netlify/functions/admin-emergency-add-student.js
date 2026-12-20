const { json, requireAdmin } = require('./_lib/adminAuth');
const { writeAdminAudit } = require('./_lib/adminAudit');

const GRADE_RE = /^(K|[1-8]|kindergarten)$/i;

function normalizeGrade(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (/^k(indergarten)?$/i.test(raw)) return 'K';
  if (/^[1-8]$/.test(raw)) return raw;
  return GRADE_RE.test(raw) ? raw.toUpperCase() : null;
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
    return json(400, { success: false, message: 'Invalid request.' }, auth.context.correlationId);
  }

  const childFirstName = String(body.childFirstName || '').trim();
  const childNickname = String(body.childNickname || '').trim();
  const campProgramCode = String(body.campProgramCode || '').trim().toUpperCase();
  const gradeLevel = normalizeGrade(body.gradeLevel);
  const groupName = String(body.groupName || '').trim() || null;
  const parentEmail = String(body.parentEmail || '').trim().toLowerCase();
  const displayName = childNickname || childFirstName;

  if (!childFirstName) return json(400, { success: false, displayName, message: 'Child first name is required.' }, auth.context.correlationId);
  if (!campProgramCode) return json(400, { success: false, displayName, message: 'Program/camp code is required.' }, auth.context.correlationId);
  if (!gradeLevel) return json(400, { success: false, displayName, message: 'Grade level is required.' }, auth.context.correlationId);

  const program = await supabase
    .from('pilot_programs')
    .select('program_code, program_name, pilot_status')
    .eq('program_code', campProgramCode)
    .maybeSingle();
  if (program.error || !program.data) {
    return json(404, { success: false, displayName, message: 'Pilot program not found.' }, auth.context.correlationId);
  }
  if (program.data.pilot_status === 'archived') {
    return json(403, { success: false, displayName, message: 'Students cannot be added to an archived program.' }, auth.context.correlationId);
  }

  const existing = await supabase
    .from('participants')
    .select('id, program_code')
    .eq('program_code', campProgramCode)
    .eq('role', 'student')
    .eq('first_name', childFirstName)
    .eq('nickname', displayName)
    .maybeSingle();

  let participantId = existing.data?.id || null;
  if (!participantId) {
    const inserted = await supabase
      .from('participants')
      .insert({
        role: 'student',
        nickname: displayName,
        first_name: childFirstName,
        program_code: campProgramCode,
        group_name: groupName,
        grade_level: gradeLevel,
      })
      .select('id')
      .single();
    if (inserted.error || !inserted.data?.id) {
      return json(500, { success: false, displayName, message: 'Student could not be added.' }, auth.context.correlationId);
    }
    participantId = inserted.data.id;
  } else if (existing.data.program_code !== campProgramCode) {
    return json(403, { success: false, displayName, message: 'Student does not belong to this program.' }, auth.context.correlationId);
  } else {
    await supabase.from('participants').update({ grade_level: gradeLevel }).eq('id', participantId).eq('program_code', campProgramCode);
  }

  if (parentEmail) {
    const existingLink = await supabase
      .from('student_family_links')
      .select('id')
      .eq('student_id', participantId)
      .eq('camp_program_code', campProgramCode)
      .maybeSingle();
    if (!existingLink.data) {
      await supabase.from('student_family_links').insert({
        student_id: participantId,
        camp_program_code: campProgramCode,
        parent_email: parentEmail,
        parent_first_name: 'Parent',
        parent_last_name: 'Pending',
        parent_claimed: false,
      });
    }
  }

  await writeAdminAudit(supabase, {
    action: existing.data ? 'admin_emergency_reuse_student' : 'admin_emergency_add_student',
    metadata: { programCode: campProgramCode, participantId },
  });

  return json(200, {
    success: true,
    participantId,
    displayName,
    familyAccessCode: null,
    facilitatorAccessCode: null,
    message: existing.data
      ? `${displayName} already exists in ${program.data.program_name || campProgramCode}; reused the existing student instead of creating a duplicate.`
      : `${displayName} was added to ${program.data.program_name || campProgramCode}.`,
  }, auth.context.correlationId);
};
