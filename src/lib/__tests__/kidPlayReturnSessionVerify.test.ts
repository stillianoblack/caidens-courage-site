import {
  detectReturnSessionParentEmailMatch,
  verifyReturnSessionParentEmailMatch,
} from '../kidPlayReturnSessionVerify';
import { writeStudentPinSession } from '../studentPinSession';

jest.mock('../familyPortalChildrenApi', () => ({
  hasFamilyCompatibilitySession: () => true,
}));

jest.mock('../campChildSessionApi', () => ({
  hasCampCompatibilitySession: () => false,
}));

jest.mock('../portalAcademyRecordsApi', () => ({
  fetchAuthorizedFamilyLinks: jest.fn(),
}));

const { fetchAuthorizedFamilyLinks } = jest.requireMock('../portalAcademyRecordsApi') as {
  fetchAuthorizedFamilyLinks: jest.Mock;
};

describe('verifyReturnSessionParentEmailMatch', () => {
  beforeEach(() => {
    window.localStorage.clear();
    jest.clearAllMocks();
  });

  test('linked parent email on active student passes without cached parent session', async () => {
    writeStudentPinSession({
      participantId: 'child-caiden',
      programCode: 'FAMILY-MADDOX-2026',
      displayName: 'Caiden',
      verifiedAt: new Date().toISOString(),
    });
    fetchAuthorizedFamilyLinks.mockResolvedValue([
      { student_id: 'child-caiden', parent_email: 'guardian.return@example.test' },
    ]);

    await expect(
      verifyReturnSessionParentEmailMatch({
        email: 'guardian.return@example.test',
        activeStudentId: 'child-caiden',
      }),
    ).resolves.toBe(true);
    expect(detectReturnSessionParentEmailMatch('guardian.return@example.test')).toBe(false);
  });

  test('wrong parent email is rejected when active student is known', async () => {
    fetchAuthorizedFamilyLinks.mockResolvedValue([
      { student_id: 'child-caiden', parent_email: 'guardian.return@example.test' },
    ]);

    await expect(
      verifyReturnSessionParentEmailMatch({
        email: 'other.parent@example.test',
        activeStudentId: 'child-caiden',
      }),
    ).resolves.toBe(false);
  });
});
