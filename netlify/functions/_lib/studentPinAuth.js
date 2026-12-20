const {
  authorizeFamilyCompatibilitySession,
  participantAccessibleToFamily,
} = require('./familyCompatibilityAuth');
const { authorizeCampProgram } = require('./campCompatibilityAuth');

async function authorizeStudentPinAccess(event, supabase, participant) {
  const family = await authorizeFamilyCompatibilitySession(event, supabase);
  if (family.program) {
    const allowed = await participantAccessibleToFamily(
      supabase,
      participant,
      family.program.program_code,
      family,
    );
    if (!allowed) return { status: 403, code: 'family_student_mismatch' };
    return { actor: 'family', program: family.program };
  }

  const camp = await authorizeCampProgram(event, supabase);
  if (camp.program) {
    if (!participant || participant.role !== 'student' || participant.program_code !== camp.program.program_code) {
      return { status: 403, code: 'camp_participant_mismatch' };
    }
    return { actor: 'facilitator', program: camp.program };
  }

  return {
    status: camp.status || family.status || 401,
    code: camp.code || family.code || 'missing_session',
  };
}

module.exports = {
  authorizeStudentPinAccess,
};
