import { resolveExistingStudentParticipant } from '../pilotTrackingService';

jest.mock('../portalAcademyRecordsApi', () => ({
  hasAuthorizedAcademySession: () => true,
  fetchAuthorizedRoster: jest.fn(),
}));

const { fetchAuthorizedRoster } = jest.requireMock('../portalAcademyRecordsApi') as {
  fetchAuthorizedRoster: jest.Mock;
};

describe('participant duplicate guard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('resolves an existing participant through the authorized roster before creating another child', async () => {
    fetchAuthorizedRoster.mockResolvedValue([
      {
        id: '1416658d-dc22-4fa3-a48d-c415d12d2a69',
        nickname: 'London 5th Grade',
        first_name: 'London',
        last_name: null,
        created_at: '2026-01-01T00:00:00.000Z',
      },
    ]);

    await expect(
      resolveExistingStudentParticipant({
        programCode: 'CAMP-GDI-2026',
        firstName: 'London',
        nickname: 'London Player',
        parentEmail: 'parent@example.com',
      }),
    ).resolves.toMatchObject({
      participantId: '1416658d-dc22-4fa3-a48d-c415d12d2a69',
      reason: 'student_identity',
    });
  });

  test('logs duplicate candidates and returns the first authorized identity match', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchAuthorizedRoster.mockResolvedValue([
      {
        id: 'oldest-child',
        nickname: 'London 5th Grade',
        first_name: 'London',
        last_name: null,
        created_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'duplicate-child',
        nickname: 'London Player',
        first_name: 'London',
        last_name: null,
        created_at: '2026-02-01T00:00:00.000Z',
      },
    ]);

    await expect(
      resolveExistingStudentParticipant({
        programCode: 'CAMP-GDI-2026',
        firstName: 'London',
        nickname: 'London Player',
      }),
    ).resolves.toEqual({
      participantId: 'oldest-child',
      reason: 'student_identity',
      duplicateCandidateIds: ['duplicate-child'],
    });

    expect(errorSpy).toHaveBeenCalledWith(
      '[DUPLICATE_STUDENT_PARTICIPANT_DETECTED]',
      expect.objectContaining({
        program_code: 'CAMP-GDI-2026',
        participant_ids: ['oldest-child', 'duplicate-child'],
      }),
    );
    errorSpy.mockRestore();
  });
});
