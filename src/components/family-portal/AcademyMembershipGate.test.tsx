import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import AcademyMembershipGate from './AcademyMembershipGate';

function renderGate() {
  return render(
    <AcademyMembershipGate>
      <div>Premium activity</div>
    </AcademyMembershipGate>,
  );
}

describe('academy membership gate', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  test('keeps premium content available while the gate is off', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ enforced: false, allowed: true, reason: 'gate_disabled', progressRetained: true }),
    })) as jest.Mock;
    renderGate();
    expect(await screen.findByText('Premium activity')).toBeInTheDocument();
  });

  test('shows the coming-soon family preview without a purchase link', async () => {
    localStorage.setItem('activePortalRole', 'family');
    sessionStorage.setItem('cc-family-portal-unlock', '1');
    localStorage.setItem('activeAccessCode', 'CODE-A');
    localStorage.setItem('activePilotProgram', JSON.stringify({
      id: 'family-a',
      programCode: 'FAM-A',
      programName: 'Testing Family',
      programType: 'Independent Family',
      familyAccessCode: 'CODE-A',
    }));
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        enforced: true,
        allowed: false,
        reason: 'membership_expired',
        progressRetained: true,
        audience: 'family',
      }),
    })) as jest.Mock;
    renderGate();
    expect(await screen.findByRole('heading', { name: 'Academy access has ended' })).toBeInTheDocument();
    expect(screen.getByText(/progress stay saved/)).toBeInTheDocument();
    expect(screen.getByText('$12.99/month')).toBeInTheDocument();
    expect(screen.getByText('$129/year')).toBeInTheDocument();
    expect(screen.getAllByText('Coming soon')).toHaveLength(2);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText(/\$9\.99/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\$99/)).not.toBeInTheDocument();
  });

  test('does not show family prices to a student', async () => {
    localStorage.setItem('cc-student-pin-session', JSON.stringify({
      participantId: '11111111-1111-4111-8111-111111111111',
      programCode: 'CAMP-1',
      displayName: 'Alex',
      verifiedAt: '2026-11-10T00:00:00Z',
    }));
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        enforced: true,
        allowed: false,
        reason: 'membership_required',
        progressRetained: true,
        audience: 'student',
      }),
    })) as jest.Mock;
    renderGate();
    expect(await screen.findByRole('heading', { name: 'This activity is not available' })).toBeInTheDocument();
    expect(screen.queryByText('$12.99/month')).not.toBeInTheDocument();
    expect(screen.queryByText('Premium activity')).not.toBeInTheDocument();
  });

  test('shows retry instead of premium content when the status request fails', async () => {
    global.fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as jest.Mock;
    renderGate();
    expect(await screen.findByRole('heading', { name: 'Academy access could not be confirmed' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(screen.queryByText('Premium activity')).not.toBeInTheDocument();
    expect(screen.queryByText('$12.99/month')).not.toBeInTheDocument();
  });

  test('shows the activity after a failed status check is retried successfully', async () => {
    const fetchMock = jest.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          enforced: true,
          allowed: true,
          reason: 'authorized_program',
          audience: 'program',
          progressRetained: true,
        }),
      });
    global.fetch = fetchMock as jest.Mock;
    renderGate();
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Premium activity')).toBeInTheDocument();
  });

  test('keeps an allowed family activity available when the gate is on', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        enforced: true,
        allowed: true,
        reason: 'bundle_included',
        audience: 'family',
        progressRetained: true,
      }),
    })) as jest.Mock;
    renderGate();
    expect(await screen.findByText('Premium activity')).toBeInTheDocument();
  });
});
