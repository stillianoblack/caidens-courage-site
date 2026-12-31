import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { PilotAccessProvider } from '../../components/courage/PilotAccessProvider';
import AcademyDiscoveryPage from '../../pages/AcademyDiscoveryPage';
import CourageClubPage from '../../pages/CourageClubPage';
import PreviewArchitectureRedirect from '../../components/courage/PreviewArchitectureRedirect';
import { CAMPS_PAGE, PARENTS_PAGE, SCHOOLS_PAGE, TEACHERS_PAGE } from '../../config/personaPages';

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}${location.hash}`}</div>;
}

function renderAcademy(route = '/academy') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <PilotAccessProvider>
        <AcademyDiscoveryPage />
      </PilotAccessProvider>
    </MemoryRouter>,
  );
}

describe('academy discovery and courage club', () => {
  test('consolidates audience pricing and preserves enrollment destinations', () => {
    renderAcademy('/academy#teachers');

    expect(screen.getByRole('heading', { level: 1, name: 'Extraordinary minds belong here.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore Memberships' })).toHaveAttribute('href', '#families');
    expect(screen.getByRole('link', { name: 'Explore Programs' })).toHaveAttribute('href', '#teachers');
    expect(screen.getByRole('tab', { name: 'Teachers' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(TEACHERS_PAGE.pricing[0].price)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request Teacher Access' })).toHaveAttribute(
      'href',
      TEACHERS_PAGE.pricing[0].cta!.href,
    );
    expect(screen.queryByText(PARENTS_PAGE.pricing[0].price)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Families' }));
    expect(screen.getByText(PARENTS_PAGE.pricing[0].price)).toBeInTheDocument();
    expect(screen.getByText(PARENTS_PAGE.pricing[1].price)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Camps & Community Programs' }));
    expect(screen.getByText(CAMPS_PAGE.pricing[0].price)).toBeInTheDocument();
    expect(screen.getByText(CAMPS_PAGE.pricing[1].price)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Start Camp Pilot' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Schools & Districts' }));
    expect(screen.getByText(SCHOOLS_PAGE.pricing[0].price)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request School Pilot' })).toHaveAttribute(
      'href',
      SCHOOLS_PAGE.pricing[0].cta!.href,
    );

    const form = screen.getByRole('button', { name: 'Request Pilot Information' }).closest('form') as HTMLFormElement;
    expect(within(form).getByLabelText('Name')).toBeInTheDocument();
    fireEvent.submit(form);
  });

  test('keeps courage club resources free and preserves collection destinations', () => {
    render(
      <MemoryRouter initialEntries={['/courage-club?type=wallpaper']}>
        <PilotAccessProvider>
          <CourageClubPage />
        </PilotAccessProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Made for minds that wander.' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Wallpapers' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download All Wallpapers' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Download' })[0]).toHaveAttribute(
      'href',
      "/downloads/wallpapers/Caiden'sCourage_Wallpaper_Tablet_Happy.jpg",
    );
    fireEvent.click(screen.getByRole('link', { name: 'Play' }));
    expect(screen.getByRole('link', { name: 'Open B-4 Guide' })).toHaveAttribute('href', '/b4-guide');
    expect(screen.getByRole('link', { name: 'Open Focus Flame Adventures' })).toHaveAttribute('href', '/focus-flame-lab');
    expect(screen.getByRole('link', { name: 'Open games' })).toHaveAttribute('href', '/games');
    expect(screen.getByText('Are these resources free?')).toBeInTheDocument();
    expect(screen.getByLabelText('Adult email address')).toBeInTheDocument();
  });

  test('maps legacy preview routes onto the consolidated destinations', () => {
    render(
      <MemoryRouter initialEntries={['/schools?ref=nav#pilot']}>
        <Routes>
          <Route
            path="/schools"
            element={(
              <PreviewArchitectureRedirect to="/academy#schools" hashMap={{ pilot: 'pilot' }}>
                <div>Legacy schools</div>
              </PreviewArchitectureRedirect>
            )}
          />
          <Route path="/academy" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId('location')).toHaveTextContent('/academy#pilot');
  });
});
