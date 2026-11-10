import { ACTIVE_PORTAL_ROLE_KEY } from '../../config/portalContext';
import { getMobilePortalBranding } from '../getMobilePortalBranding';
import { resolvePortalSwitcherLabels } from '../portalGamePaths';

function storeProgram(program: Record<string, string>, role: 'family' | 'facilitator') {
  localStorage.setItem('activePilotProgram', JSON.stringify(program));
  localStorage.setItem(ACTIVE_PORTAL_ROLE_KEY, role);
}

describe('family account label', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('shows the Family display name instead of the program identifier', () => {
    storeProgram(
      {
        programCode: 'CMP-OPAQUE',
        programName: 'CMP-OPAQUE',
        groupName: 'Testing Family',
        familyAccessCode: 'FAMILY-HIDDEN-CODE',
      },
      'family',
    );

    expect(resolvePortalSwitcherLabels().full).toBe('Testing Family');
    expect(resolvePortalSwitcherLabels().display).toBe('Testing Family');
    expect(getMobilePortalBranding({ role: 'family' })?.dropdownLabel).toBe('Testing Family');
  });

  test('falls back to My Account when only an identifier is stored', () => {
    storeProgram(
      {
        programCode: 'CMP-OPAQUE',
        programName: 'CMP-OPAQUE',
        groupName: '',
        familyAccessCode: 'FAMILY-HIDDEN-CODE',
      },
      'family',
    );

    expect(resolvePortalSwitcherLabels().full).toBe('My Account');
  });

  test('leaves facilitator and school labels on the program name', () => {
    storeProgram(
      {
        programCode: 'CMP-SCHOOL',
        programName: 'North School',
        groupName: 'Room 4',
        familyAccessCode: '',
      },
      'facilitator',
    );

    expect(resolvePortalSwitcherLabels().full).toBe('North School');
    expect(getMobilePortalBranding({ role: 'facilitator' })?.dropdownLabel).toBe('North School');
  });
});
