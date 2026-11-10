import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../portal-design-system';
import FamilyAccessRecovery from './FamilyAccessRecovery';
import PortalAccessForm from './PortalAccessForm';
import { continueVerifiedFamily } from '../../lib/familyRecoveryContinuation';

jest.mock('../../lib/familyRecoveryContinuation', () => ({
  continueVerifiedFamily: jest.fn(() => '/story/books/claim'),
}));

jest.mock('../../config/lastPilotProgram', () => ({
  readLastPilotProgram: () => null,
}));
jest.mock('../../lib/portalReturnRestore', () => ({
  dismissPortalWelcomeBack: jest.fn(),
  hasActivePortalProgramSession: () => false,
  hasSavedPortalReturnSession: () => false,
  restoreSavedPortalReturnSession: () => null,
}));
jest.mock('../../lib/rememberedProgramAccess', () => ({ switchRememberedProgram: jest.fn() }));

function renderGateway() {
  return render(
    <MemoryRouter>
      <ToastProvider>
      <PortalAccessForm
        variant="hero"
        accessCode=""
        parentEmail=""
        error={null}
        onAccessCodeChange={jest.fn()}
        onParentEmailChange={jest.fn()}
        onSubmit={(event) => event.preventDefault()}
        onPortalIntentChange={jest.fn()}
      />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('family access recovery form', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (_url: string, options?: { body?: string }) => {
      const request = JSON.parse(String(options?.body || '{}'));
      if (request.action === 'session') return { ok: true, json: async () => ({ status: 'absent' }) };
      return {
        ok: true,
        json: async () => ({
          message: 'If a family account matches, a verification code is on its way to that email. It expires in 10 minutes and works once.',
          status: 'accepted',
        }),
      };
    });
    global.fetch = fetchMock as typeof fetch;
  });

  test('asks the parent for a family name and posts the code in the request body', async () => {
    render(<FamilyAccessRecovery onClose={jest.fn()} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText('Family name'), { target: { value: 'Testing Family' } });
    fireEvent.change(screen.getByLabelText('Parent email'), { target: { value: 'parent@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Email a verification code' }));

    await waitFor(() => expect(fetchMock.mock.calls.some((call) => JSON.parse(String(call[1]?.body || '{}')).action === 'request')).toBe(true));
    const requestCall = fetchMock.mock.calls.find((call) => JSON.parse(String(call[1]?.body || '{}')).action === 'request');
    const [url, options] = requestCall || [];
    expect(url).toBe('/.netlify/functions/family-access-recovery');
    expect(url).not.toContain('code=');
    expect(options.method).toBe('POST');
    expect(options.credentials).toBe('include');
    expect(JSON.parse(options.body)).toEqual({
      action: 'request',
      familyName: 'Testing Family',
      email: 'parent@example.com',
    });
    expect(screen.queryByText('FAMILY-EXAMPLE-ONLY')).not.toBeInTheDocument();
    expect(await screen.findByLabelText('Verification code')).toBeInTheDocument();
  });

  test('shows a persistent confirmation and the next action after verification', async () => {
    fetchMock.mockImplementation(async (_url: string, options?: { body?: string }) => {
      const request = JSON.parse(String(options?.body || '{}'));
      if (request.action === 'session') return { ok: true, json: async () => ({ status: 'absent' }) };
      if (request.action === 'confirm') {
        return {
          ok: true,
          json: async () => ({
            status: 'verified',
            message: 'Your family email is verified. Continue to activate the Academy access included with your purchase. The next email is the purchase code.',
          }),
        };
      }
      if (request.action === 'continue') {
        return {
          ok: true,
          json: async () => ({
            status: 'verified',
            role: 'family',
            program: {
              id: 'program-family',
              programName: 'Testing Family',
              programCode: 'CMP-EXAMPLE',
              programType: 'Independent Family',
              adminFirstName: 'Parent',
              adminEmail: 'parent@example.com',
              estimatedStudents: 1,
              ageRange: 'Ages 8–10',
              groupName: 'Testing Family',
              familyAccessCode: 'FAMILY-EXAMPLE-ONLY',
              facilitatorAccessCode: null,
              pricingTier: 'independent_family',
              paymentStatus: 'pending',
              pilotStatus: 'active',
              agreedAt: '',
            },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          status: 'accepted',
          message: 'If a family account matches, a verification code is on its way to that email. It expires in 10 minutes and works once.',
        }),
      };
    });
    render(<FamilyAccessRecovery onClose={jest.fn()} />);
    fireEvent.change(screen.getByLabelText('Family name'), { target: { value: 'Testing Family' } });
    fireEvent.change(screen.getByLabelText('Parent email'), { target: { value: 'parent@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Email a verification code' }));
    fireEvent.change(await screen.findByLabelText('Verification code'), { target: { value: '12345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify code' }));

    expect(await screen.findByRole('heading', { name: 'Family email verified' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue to activation' })).toBeInTheDocument();
    expect(screen.queryByText('FAMILY-EXAMPLE-ONLY')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Verify code' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue to activation' }));
    await waitFor(() => expect(continueVerifiedFamily).toHaveBeenCalledWith(expect.objectContaining({
      programType: 'Independent Family',
      facilitatorAccessCode: null,
      familyAccessCode: 'FAMILY-EXAMPLE-ONLY',
    })));
    const continueCall = fetchMock.mock.calls.find((call) => JSON.parse(String(call[1]?.body || '{}')).action === 'continue');
    expect(String(continueCall?.[0])).toBe('/.netlify/functions/family-access-recovery');
    expect(String(continueCall?.[0])).not.toContain('code=');
    expect(continueCall?.[1].credentials).toBe('include');
  });

  test('keeps the verification code and offers another try when delivery fails', async () => {
    fetchMock.mockImplementation(async (_url: string, options?: { body?: string }) => {
      const request = JSON.parse(String(options?.body || '{}'));
      if (request.action === 'session') return { ok: true, json: async () => ({ status: 'absent' }) };
      return {
        ok: true,
        json: async () => ({
          status: 'delivery_failed',
          message: 'We could not send that email. Try again in a moment.',
        }),
      };
    });
    render(<FamilyAccessRecovery onClose={jest.fn()} />);
    fireEvent.change(screen.getByLabelText('Family name'), { target: { value: 'Testing Family' } });
    fireEvent.change(screen.getByLabelText('Parent email'), { target: { value: 'parent@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Email a verification code' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not send that email. Try again in a moment.');
    expect(screen.getByRole('button', { name: 'Email a verification code' })).toBeEnabled();
    expect(screen.queryByLabelText('Verification code')).not.toBeInTheDocument();
  });

  test('does not advance when the recovery endpoint does not return a message', async () => {
    fetchMock.mockImplementation(async (_url: string, options?: { body?: string }) => {
      const request = JSON.parse(String(options?.body || '{}'));
      if (request.action === 'session') return { ok: true, json: async () => ({ status: 'absent' }) };
      return {
        ok: true,
        json: async () => { throw new Error('not json'); },
      };
    });
    render(<FamilyAccessRecovery onClose={jest.fn()} />);

    fireEvent.change(screen.getByLabelText('Family name'), { target: { value: 'Testing Family' } });
    fireEvent.change(screen.getByLabelText('Parent email'), { target: { value: 'parent@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Email a verification code' }));

    expect(await screen.findByText('We could not finish that request. Try again in a moment.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Verification code')).not.toBeInTheDocument();
  });

  test('keeps facilitator recovery on the program form and gives parents the family form', async () => {
    const view = renderGateway();
    fireEvent.click(screen.getByRole('button', { name: 'Uncle T: Guide the Program' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Forgot your code?' }));
    expect(screen.getByText('Organization / Program Name')).toBeInTheDocument();
    expect(screen.queryByLabelText('Family name')).not.toBeInTheDocument();

    view.unmount();
    renderGateway();
    fireEvent.click(screen.getByRole('button', { name: 'Dr. Victoria: Support the Journey' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Forgot your code?' }));
    expect(screen.getByLabelText('Family name')).toBeInTheDocument();
    expect(screen.queryByText('Organization / Program Name')).not.toBeInTheDocument();
  });
});
