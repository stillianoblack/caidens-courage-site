const PROGRAM_TYPE_OPTIONS = Object.freeze([
  'Camp / Youth Program',
  'Teacher / Classroom',
  'After-School Program',
  'School',
  'District',
  'Homeschool Group',
  'Independent Family',
]);

const ACCOUNT_CONTEXT = Object.freeze({
  'Camp / Youth Program': 'camp',
  'Teacher / Classroom': 'classroom',
  'After-School Program': 'after_school',
  'School': 'school',
  'District': 'district',
  'Homeschool Group': 'homeschool_group',
  'Independent Family': 'household',
});

function canonicalProgramType(value) {
  const text = String(value || '').trim();
  if (text === 'independent_family') return 'Independent Family';
  return PROGRAM_TYPE_OPTIONS.includes(text) ? text : null;
}

function portalKind(type) {
  return type === 'Homeschool Group' || type === 'Independent Family' ? 'family' : 'facilitator';
}

function assessProgramTypeTransition(fromValue, toValue) {
  const fromType = canonicalProgramType(fromValue);
  const toType = canonicalProgramType(toValue);
  if (!fromType || !toType) {
    return { allowed: false, reason: 'unknown_type', fromType, toType, portalChange: false, confirmationRequired: false };
  }
  if (fromType === toType) {
    return {
      allowed: true,
      reason: 'unchanged',
      fromType,
      toType,
      dbType: toType === 'Independent Family' ? 'independent_family' : toType,
      accountContext: ACCOUNT_CONTEXT[toType],
      portalType: portalKind(toType),
      portalChange: false,
      confirmationRequired: false,
    };
  }
  if (fromType === 'Independent Family' || toType === 'Independent Family') {
    return {
      allowed: false,
      reason: 'independent_family_authorization',
      fromType,
      toType,
      portalChange: portalKind(fromType) !== portalKind(toType),
      confirmationRequired: true,
    };
  }
  const portalChange = portalKind(fromType) !== portalKind(toType);
  return {
    allowed: true,
    reason: portalChange ? 'portal_change' : 'label_only',
    fromType,
    toType,
    dbType: toType,
    accountContext: ACCOUNT_CONTEXT[toType],
    portalType: portalKind(toType),
    portalChange,
    confirmationRequired: portalChange,
  };
}

module.exports = {
  PROGRAM_TYPE_OPTIONS,
  assessProgramTypeTransition,
  canonicalProgramType,
};
