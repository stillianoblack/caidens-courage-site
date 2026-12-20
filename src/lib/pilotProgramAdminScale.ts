import { fetchAllPilotProgramsForAdmin } from './pilotProgramService';

/** Counts student-role participants for a pilot program code. */
export async function fetchPilotProgramStudentCount(programCode: string): Promise<number> {
  const code = programCode.trim();
  if (!code) return 0;
  const loaded = await fetchAllPilotProgramsForAdmin('');
  const match = loaded.programs.find((program) => program.program_code === code);
  return Number((match as { admin_student_count?: number } | undefined)?.admin_student_count ?? 0);
}
