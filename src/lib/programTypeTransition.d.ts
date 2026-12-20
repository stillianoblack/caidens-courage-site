export const PROGRAM_TYPE_OPTIONS: readonly [
  'Camp / Youth Program',
  'Teacher / Classroom',
  'After-School Program',
  'School',
  'District',
  'Homeschool Group',
  'Independent Family',
];

export type CanonicalProgramType = (typeof PROGRAM_TYPE_OPTIONS)[number];

export type ProgramTypeTransition = {
  allowed: boolean;
  reason: 'unknown_type' | 'unchanged' | 'independent_family_authorization' | 'portal_change' | 'label_only';
  fromType: CanonicalProgramType | null;
  toType: CanonicalProgramType | null;
  dbType?: string;
  accountContext?: string;
  portalType?: 'family' | 'facilitator';
  portalChange: boolean;
  confirmationRequired: boolean;
};

export function canonicalProgramType(value: string | null | undefined): CanonicalProgramType | null;
export function assessProgramTypeTransition(
  fromValue: string | null | undefined,
  toValue: string | null | undefined,
): ProgramTypeTransition;
