import { normalizeGradeLevelStorage, type GradeLevel } from '../data/gradeLevelOptions';
import { postAdminFunction } from './adminAuthorizedApi';

export type AdminEmergencyAddStudentInput = {
  childFirstName: string;
  childNickname?: string;
  gradeLevel: GradeLevel;
  parentEmail?: string;
  campProgramCode: string;
  groupName?: string;
  notes?: string;
};

export type AdminEmergencyAddStudentResult = {
  success: boolean;
  participantId?: string;
  displayName: string;
  familyAccessCode?: string | null;
  facilitatorAccessCode?: string | null;
  message: string;
};

function childDisplayName(firstName: string, nickname?: string): string {
  return nickname?.trim() || firstName.trim();
}

export async function createAdminEmergencyStudent(
  input: AdminEmergencyAddStudentInput,
): Promise<AdminEmergencyAddStudentResult> {
  const childFirstName = input.childFirstName.trim();
  const campProgramCode = input.campProgramCode.trim();
  const gradeLevel = normalizeGradeLevelStorage(input.gradeLevel);
  const displayName = childDisplayName(childFirstName, input.childNickname);

  if (!childFirstName) {
    return { success: false, displayName, message: 'Child first name is required.' };
  }
  if (!campProgramCode) {
    return { success: false, displayName, message: 'Program/camp code is required.' };
  }
  if (!gradeLevel) {
    return { success: false, displayName, message: 'Grade level is required.' };
  }

  const result = await postAdminFunction<AdminEmergencyAddStudentResult>(
    '/.netlify/functions/admin-emergency-add-student',
    {
      childFirstName,
      childNickname: input.childNickname,
      gradeLevel,
      parentEmail: input.parentEmail,
      campProgramCode,
      groupName: input.groupName,
      notes: input.notes,
    },
  );
  if (!result.payload) {
    return { success: false, displayName, message: 'Admin student changes require an authorized server endpoint.' };
  }
  return result.payload;
}
