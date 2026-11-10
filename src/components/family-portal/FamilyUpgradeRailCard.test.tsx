import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FamilyUpgradeRailCard from './FamilyUpgradeRailCard';

function mockMembership(body: Record<string, unknown>) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => body,
  }) as jest.Mock;
}

describe('Family membership sidebar', () => {
  beforeEach(() => {
    localStorage.setItem('activePortalRole', 'family');
    localStorage.setItem('activeAccessCode', 'CODE-A');
    localStorage.setItem(
      'activePilotProgram',
      JSON.stringify({
        programCode: 'FAM-A',
        programName: 'Testing Family',
        groupName: 'Testing Family',
        programType: 'Independent Family',
        familyAccessCode: 'CODE-A',
      }),
    );
    sessionStorage.setItem('cc-family-portal-unlock', '1');
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.restoreAllMocks();
  });

  test('shows active bundle access and a non-purchasable membership preview', async () => {
    mockMembership({
      state: 'active',
      bundleLabel: "Founder's Reserve",
      accessThrough: '2027-02-07T20:00:00.000Z',
      claimAvailable: false,
    });

    render(<FamilyUpgradeRailCard />);

    expect(await screen.findByText('Focus Flame Academy')).toBeInTheDocument();
    const [, request] = (global.fetch as jest.Mock).mock.calls[0];
    expect(request.headers['X-Family-Program-Code']).toBe('FAM-A');
    expect(request.headers['X-Family-Access-Code']).toBe('CODE-A');
    expect(request.body).toBe('{}');
    expect(String(request.body)).not.toContain('CODE-A');
    expect(screen.getByText(/Active Membership/)).toBeInTheDocument();
    expect(screen.getByText(/Founder's Reserve/)).toBeInTheDocument();
    expect(screen.getByText(/Access through/)).toBeInTheDocument();
    expect(screen.queryByText(/Upgrade Your Family Plan/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Membership details' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('not required');
    expect(screen.getByText('$12.99/month')).toBeInTheDocument();
    expect(screen.getByText('$129/year')).toBeInTheDocument();
    expect(screen.getByText(/Save \$26.88/)).toBeInTheDocument();
    expect(screen.getAllByText('Coming soon')).toHaveLength(2);
    expect(screen.queryByRole('link', { name: /pay|checkout|stripe/i })).not.toBeInTheDocument();
  });

  test('sends an eligible family to the existing claim page', async () => {
    mockMembership({
      state: 'claim',
      bundleLabel: null,
      accessThrough: null,
      claimAvailable: true,
    });

    render(<FamilyUpgradeRailCard />);
    const link = await screen.findByRole('link', { name: 'Claim Your Academy Access' });
    expect(link).toHaveAttribute('href', '/story/books/claim');
  });

  test('invites a free family to preview membership', async () => {
    mockMembership({
      state: 'explore',
      bundleLabel: null,
      accessThrough: null,
      claimAvailable: false,
    });

    render(<FamilyUpgradeRailCard />);
    expect(await screen.findByRole('button', { name: 'Explore Academy Membership' })).toBeInTheDocument();
  });

  test('keeps school access separate from bundle membership', async () => {
    mockMembership({
      state: 'program',
      bundleLabel: null,
      accessThrough: null,
      claimAvailable: false,
    });

    render(<FamilyUpgradeRailCard />);
    expect(await screen.findByText('Program access')).toBeInTheDocument();
    expect(screen.queryByText(/Upgrade Your Family Plan/)).not.toBeInTheDocument();
  });
});
