const { assessProgramTypeTransition } = require('../programTypeTransition');

describe('program type transitions', () => {
  test('allows a camp program to become a teacher classroom without a portal change', () => {
    const decision = assessProgramTypeTransition('Camp / Youth Program', 'Teacher / Classroom');
    expect(decision).toMatchObject({
      allowed: true,
      reason: 'label_only',
      dbType: 'Teacher / Classroom',
      accountContext: 'classroom',
      portalType: 'facilitator',
      portalChange: false,
      confirmationRequired: false,
    });
  });

  test('requires confirmation when the portal kind changes and blocks independent family', () => {
    expect(assessProgramTypeTransition('Camp / Youth Program', 'Homeschool Group')).toMatchObject({
      allowed: true,
      confirmationRequired: true,
      portalType: 'family',
    });
    expect(assessProgramTypeTransition('Camp / Youth Program', 'Independent Family')).toMatchObject({
      allowed: false,
      reason: 'independent_family_authorization',
    });
    expect(assessProgramTypeTransition('independent_family', 'Teacher / Classroom').allowed).toBe(false);
  });
});
