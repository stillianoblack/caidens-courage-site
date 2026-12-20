import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import FamilyHubLayout from './FamilyHubLayout';
import ProgramDashboardPage from './ProgramDashboardPage';
import AdminPortalPage from './AdminPortalPage';
import KidPlayShellNav from '../components/kid-play-shell/KidPlayShellNav';
import { ToastProvider } from '../components/portal-design-system/ToastProvider';
import { AdminAuthProvider } from '../context/AdminAuthContext';

jest.mock('../context/MyAdventuresContext', () => ({
  useMyAdventures: () => ({
    open: false,
    acknowledged: true,
    openDrawer: () => undefined,
    closeDrawer: () => undefined,
    triggerRef: { current: null },
  }),
}));

const MEMBERSHIP = {
  state: 'active',
  bundleLabel: "Founder's Reserve",
  accessThrough: '2027-02-07T20:00:00.000Z',
  claimAvailable: false,
};

function mockViewport(mobile: boolean) {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: mobile && query === '(max-width: 767px)',
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
  })) as unknown as typeof window.matchMedia;
}

function signInFamily() {
  localStorage.setItem('activePortalRole', 'family');
  localStorage.setItem('activeAccessCode', 'CODE-A');
  localStorage.setItem(
    'activePilotProgram',
    JSON.stringify({
      id: 'family-a',
      programCode: 'FAM-A',
      programName: 'Testing Family',
      groupName: 'Testing Family',
      programType: 'Independent Family',
      familyAccessCode: 'CODE-A',
      adminEmail: 'owner@example.test',
      pricingTier: 'independent_family',
    }),
  );
  sessionStorage.setItem('cc-family-portal-unlock', '1');
}

function signInFacilitator() {
  localStorage.setItem('activePortalRole', 'facilitator');
  localStorage.setItem('activeAccessCode', 'CAMP-CODE');
  localStorage.setItem(
    'activePilotProgram',
    JSON.stringify({
      id: 'camp-1',
      programCode: 'CAMP-1',
      programName: 'North Camp',
      groupName: 'North Camp',
      programType: 'Camp / Youth Program',
      familyAccessCode: 'CAMP-CODE',
      facilitatorAccessCode: 'CAMP-CODE',
      pricingTier: 'camp_pilot',
    }),
  );
  sessionStorage.setItem('cc-portal-unlock', 'pilot');
}

function renderHub() {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/family-hub']}>
        <Routes>
          <Route path="/family-hub" element={<FamilyHubLayout />}>
            <Route index element={<div>Family home</div>} />
          </Route>
          <Route path="/portal" element={<div>Portal login</div>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('family hub membership placement', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    signInFamily();
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('academy-family-membership')) {
        return { ok: true, json: async () => MEMBERSHIP } as Response;
      }
      return { ok: false, json: async () => ({}) } as Response;
    }) as jest.Mock;
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.restoreAllMocks();
  });

  test('shows one membership card on the desktop family hub', async () => {
    mockViewport(false);
    renderHub();
    expect(await screen.findByRole('button', { name: 'Membership details' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Membership details' })).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Dashboard sections' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Testing Family menu' })).toBeInTheDocument();
  });

  test('shows one membership card on the mobile family hub', async () => {
    mockViewport(true);
    renderHub();
    expect(await screen.findByRole('button', { name: 'Membership details' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Membership details' })).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Family Portal navigation' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Dashboard sections' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Testing Family menu' })).toBeInTheDocument();
  });
});

describe('membership stays out of other roles', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    global.fetch = jest.fn(async () => ({ ok: false, json: async () => ({}) })) as jest.Mock;
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.restoreAllMocks();
  });

  test.each([false, true])('hides family pricing on the facilitator dashboard when mobile is %s', async (mobile) => {
    mockViewport(mobile);
    signInFacilitator();
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/program-dashboard']}>
          <Routes>
            <Route path="/program-dashboard" element={<ProgramDashboardPage />}>
              <Route index element={<div>Program home</div>} />
            </Route>
            <Route path="/portal" element={<div>Portal login</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
    expect(await screen.findByText(/taking longer than expected/i, {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Membership details' })).not.toBeInTheDocument();
    expect(screen.queryByText('$12.99/month')).not.toBeInTheDocument();
  });

  test('keeps the student shell on the participant name', () => {
    render(
      <MemoryRouter>
        <KidPlayShellNav
          sessionId="session-1"
          activeModule="weekly-adventures"
          participantId="child-1"
          displayName="Alex"
          onExitClick={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Loading B-4 for Alex' })).toBeInTheDocument();
    expect(screen.queryByText('$12.99/month')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Membership details' })).not.toBeInTheDocument();
  });

  test('keeps the admin portal on its own sign-in', async () => {
    render(
      <AdminAuthProvider>
        <MemoryRouter initialEntries={['/admin']}>
          <AdminPortalPage />
        </MemoryRouter>
      </AdminAuthProvider>,
    );
    expect(await screen.findByText('Sign in with your authorized admin account.')).toBeInTheDocument();
    expect(screen.queryByText('$12.99/month')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Testing Family menu' })).not.toBeInTheDocument();
  });
});
