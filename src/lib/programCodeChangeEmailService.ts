import { postEngagementDispatch } from './engagementDispatch';

export type ProgramCodeChangeEmailInput = {
  adminEmail?: string | null;
  programName?: string | null;
  programCode?: string | null;
  familyAccessCode?: string | null;
  facilitatorAccessCode?: string | null;
  relatedProgramId?: string | null;
};

export type ProgramCodeChangeEmailResult = {
  success: boolean;
  skipped: boolean;
  reason?: string;
};

export async function queueProgramCodeChangeEmail(
  input: ProgramCodeChangeEmailInput,
): Promise<ProgramCodeChangeEmailResult> {
  const recipientEmail = input.adminEmail?.trim();
  if (!recipientEmail) {
    return { success: false, skipped: true, reason: 'missing_recipient' };
  }

  const programName = input.programName?.trim() || 'your program';
  const programCode = input.programCode?.trim() || 'Updated in your admin portal';
  const familyAccessCode = input.familyAccessCode?.trim() || 'Updated in your admin portal';
  const facilitatorAccessCode = input.facilitatorAccessCode?.trim() || 'Updated in your admin portal';

  try {
    const response = await postEngagementDispatch({
      action: 'welcome',
      recipientEmail,
      emailType: 'program_code_changed',
      programName,
      programCode,
      familyAccessCode,
      facilitatorAccessCode,
      relatedProgramId: input.relatedProgramId?.trim() || programCode,
    });

    if (!response.ok) {
      let reason = `send_failed_${response.status}`;
      try {
        const payload = (await response.json()) as { error?: string };
        reason = payload.error || reason;
      } catch {
        /* keep fallback reason */
      }
      console.info('[PROGRAM_CODE_CHANGE_EMAIL]', {
        recipient_email: recipientEmail,
        success: false,
        skipped: response.status === 503,
        reason,
      });
      return { success: false, skipped: response.status === 503, reason };
    }

    console.info('[PROGRAM_CODE_CHANGE_EMAIL]', {
      recipient_email: recipientEmail,
      success: true,
      skipped: false,
    });
    return { success: true, skipped: false };
  } catch {
    console.info('[PROGRAM_CODE_CHANGE_EMAIL]', {
      recipient_email: recipientEmail,
      success: false,
      skipped: true,
      reason: 'send_function_unavailable',
    });
    return { success: false, skipped: true, reason: 'send_function_unavailable' };
  }
}
