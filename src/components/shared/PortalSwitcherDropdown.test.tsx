import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ACTIVE_PORTAL_ROLE_KEY } from '../../config/portalContext';
import PortalSwitcherDropdown from './PortalSwitcherDropdown';

describe('family account dropdown', () => {
  beforeEach(() => {
    localStorage.setItem(ACTIVE_PORTAL_ROLE_KEY, 'family');
    localStorage.setItem(
      'activePilotProgram',
      JSON.stringify({
        programCode: 'CMP-OPAQUE',
        programName: 'CMP-OPAQUE',
        groupName: 'Testing Family',
        familyAccessCode: 'FAMILY-HIDDEN-CODE',
      }),
    );
  });

  afterEach(() => {
    localStorage.clear();
  });

  test('labels the menu with the Family name and keeps sign out', async () => {
    render(
      <MemoryRouter>
        <PortalSwitcherDropdown familyNav />
      </MemoryRouter>,
    );

    const trigger = screen.getByRole('button', { name: 'Testing Family menu' });
    expect(trigger).toHaveTextContent('Testing Family');
    expect(trigger).not.toHaveTextContent('CMP-OPAQUE');
    expect(trigger).not.toHaveTextContent('FAMILY-HIDDEN-CODE');

    await userEvent.click(trigger);
    expect(screen.getByRole('menuitem', { name: 'Family Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign Out' })).toBeInTheDocument();
    expect(screen.getAllByText('Testing Family').length).toBeGreaterThan(0);
  });

  test('uses the Family name in the mobile header', () => {
    render(
      <MemoryRouter>
        <PortalSwitcherDropdown familyNav mobileVariant="family" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: 'Testing Family menu' })).toHaveTextContent('Testing Family');
  });
});
