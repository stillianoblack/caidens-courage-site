import type { ActivePilotProgram } from '../types/pilotProgram';

export const FAMILY_ACCOUNT_FALLBACK_LABEL = 'My Account';

type AccountProgram = Pick<
  ActivePilotProgram,
  'groupName' | 'programName' | 'programCode' | 'familyAccessCode'
> | null;

function formattedCode(code: string | null | undefined): string {
  const trimmed = code?.trim() || '';
  if (!trimmed) return '';
  const withoutSuffix = trimmed.replace(/-FAMILY$/i, '');
  return withoutSuffix.replace(/^FAMILY-/i, '') || withoutSuffix;
}

function opaqueLabels(program: AccountProgram): Set<string> {
  const labels = [
    program?.programCode,
    program?.familyAccessCode,
    formattedCode(program?.programCode),
    formattedCode(program?.familyAccessCode),
  ];
  return new Set(
    labels
      .map((value) => value?.trim().toLowerCase() ?? '')
      .filter((value) => value.length > 0),
  );
}

/** Trusted Family name for the account menu. Codes and program identifiers are not labels. */
export function resolveFamilyAccountLabel(program: AccountProgram): string {
  const hidden = opaqueLabels(program);
  const candidates = [program?.groupName, program?.programName];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (!trimmed) continue;
    if (hidden.has(trimmed.toLowerCase())) continue;
    if (/^(family|cmp|fac)-/i.test(trimmed)) continue;
    return trimmed;
  }
  return FAMILY_ACCOUNT_FALLBACK_LABEL;
}
