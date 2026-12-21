import { normalizeGradeLevelStorage, type GradeLevel } from '../data/gradeLevelOptions';
import { type ParentConnectionStatus } from './studentPinService';
import { buildFamilyClaimUrl } from './familyClaimCode';
import { resolveStudentDisplayNameOrFallback } from './studentDisplayName';
import { queueWelcomeEmail } from './welcomeEmailService';
import {
  createCampCompatibilityParticipant,
  hasCampCompatibilitySession,
} from './campChildSessionApi';

export type CampChildOnboardingInput = {
  childFirstName: string;
  childLastName?: string;
  childNickname?: string;
  connectParentLater?: boolean;
  parentFirstName?: string;
  parentLastName?: string;
  parentEmail?: string;
  parentPhone?: string;
  gradeLevel?: GradeLevel;
  campProgramCode: string;
};

export type CampChildOnboardingResult = {
  success: boolean;
  participantId?: string;
  linkId?: string;
  displayName: string;
  message: string;
  studentPin?: string;
  familyClaimCode?: string;
  familyClaimUrl?: string;
  parentConnectionStatus?: ParentConnectionStatus;
};

/** Backward-compatible entry — parent email optional; omit email to create an unclaimed student with PIN. */
export async function createCampChildWithParentLink(
  input: CampChildOnboardingInput,
): Promise<CampChildOnboardingResult> {
  return createCampChildWithOptionalParent(input);
}

export async function createCampChildWithOptionalParent(
  input: CampChildOnboardingInput,
): Promise<CampChildOnboardingResult> {
  const childFirstName = input.childFirstName.trim();
  const childLastName = input.childLastName?.trim();
  const childNickname = input.childNickname?.trim() || childFirstName;
  const parentEmail = input.parentEmail?.trim() || '';
  const parentLastName = input.parentLastName?.trim() || '';
  const parentFirstName = input.parentFirstName?.trim() || '';
  const campProgramCode = input.campProgramCode.trim();
  const hasParentEmail = Boolean(parentEmail);
  const displayName = resolveStudentDisplayNameOrFallback(
    {
      nickname: childNickname,
      first_name: childFirstName,
      last_name: childLastName,
      display_name: childNickname || childFirstName,
    },
    'Unnamed Student',
  );

  if (!childFirstName || !campProgramCode) {
    return {
      success: false,
      displayName,
      message: 'Child first name and program are required.',
    };
  }

  if (!childLastName && !input.childNickname?.trim()) {
    return {
      success: false,
      displayName,
      message: 'Add a last name or nickname for the student.',
    };
  }

  if (hasParentEmail && (!parentFirstName || !parentLastName)) {
    return {
      success: false,
      displayName,
      message: 'Parent/guardian first and last name are required when adding a parent email.',
    };
  }

  if (!normalizeGradeLevelStorage(input.gradeLevel)) {
    return {
      success: false,
      displayName,
      message: 'Grade level is required so missions match the student profile.',
    };
  }

  try {
    if (hasCampCompatibilitySession()) {
      const created = await createCampCompatibilityParticipant({
        childFirstName,
        childLastName,
        childNickname,
        parentFirstName,
        parentLastName,
        parentEmail,
        parentPhone: input.parentPhone?.trim(),
        gradeLevel: normalizeGradeLevelStorage(input.gradeLevel)!,
      });
      const familyClaimUrl = buildFamilyClaimUrl(created.familyClaimCode);
      if (hasParentEmail) {
        void queueWelcomeEmail({
          parentEmail,
          parentFirstName,
          familyOrProgramName: campProgramCode,
          familyAccessCode: created.familyClaimCode,
          programCode: campProgramCode,
          childName: displayName,
          loginUrl: familyClaimUrl,
          templateType: 'camp_parent',
          programType: 'Camp / Youth Program',
          recipientRole: 'parent_guardian',
          deliveryEventKey: `participant:${created.participantId}:parent-welcome`,
          relatedStudentId: created.participantId,
          relatedProgramId: campProgramCode,
        });
      }
      return {
        success: true,
        participantId: created.participantId,
        linkId: created.linkId,
        displayName: created.displayName,
        studentPin: created.studentPin,
        familyClaimCode: created.familyClaimCode,
        familyClaimUrl,
        parentConnectionStatus: created.parentConnectionStatus,
        message: hasParentEmail
          ? `${created.displayName} was added to camp. Parent can claim access later with the family code and ${parentEmail}.`
          : `${created.displayName} was added. Share the student PIN for game login. Parent can connect later with the family claim link.`,
      };
    }
    return {
      success: false,
      displayName,
      message: 'A facilitator session is required to add a student.',
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not onboard child.';
    return { success: false, displayName, message };
  }
}
