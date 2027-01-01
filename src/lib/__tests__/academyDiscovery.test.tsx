import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { PilotAccessProvider } from '../../components/courage/PilotAccessProvider';
import AcademyDiscoveryPage from '../../pages/AcademyDiscoveryPage';
import CourageClubPage from '../../pages/CourageClubPage';
import ResourceDetailPage from '../../pages/ResourceDetailPage';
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
        <Routes>
          <Route path="/academy" element={<AcademyDiscoveryPage />} />
          <Route path="/academy/:audience" element={<AcademyDiscoveryPage />} />
        </Routes>
      </PilotAccessProvider>
    </MemoryRouter>,
  );
}

describe('academy discovery and courage club', () => {
  test('keeps overview editorial and routes audience destinations independently', () => {
    renderAcademy('/academy');

    expect(screen.getByRole('heading', { level: 1, name: 'Extraordinary minds belong here.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Explore Memberships/ })).toHaveAttribute('href', '/academy/families');
    expect(screen.getByRole('link', { name: /For Educators/ })).toHaveAttribute('href', '/academy/educators');
    expect(screen.getByRole('link', { name: /For Programs/ })).toHaveAttribute('href', '/academy/programs');
    expect(screen.getByText('For Families')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Courage begins at home.' })).toBeInTheDocument();
    expect(screen.getByText('For Educators')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Inspire extraordinary minds.' })).toBeInTheDocument();
    expect(screen.getByText('For Programs')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Grow stronger together.' })).toBeInTheDocument();
    expect(document.querySelector('img[src*="caiden-forfamilies-heritage"]')).toBeTruthy();
    expect(document.querySelector('img[src*="UncleT-foreducator-heritage"]')).toBeTruthy();
    expect(document.querySelector('img[src*="holding_b_4_2"]')).toBeTruthy();
    expect(document.querySelector('.cc-academy-philosophy-split img[src*="inside-ffa-caiden-miranda-half"]')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /Explore Programs/ }).map((link) => link.getAttribute('href'))).toEqual([
      '/academy/educators',
      '/academy/programs',
    ]);
    expect(document.querySelector('.cc-academy-editorial-hero--caption-overlay')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Academy sections' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Discover' })).toHaveAttribute('href', '/academy');
    expect(screen.queryByRole('link', { name: 'Overview' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: "Explore Caiden's Courage" })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Educators' })[0]).toHaveAttribute('href', '/academy/educators');
    expect(screen.queryByText(TEACHERS_PAGE.pricing[0].price)).not.toBeInTheDocument();
    expect(screen.queryByText(PARENTS_PAGE.pricing[0].price)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Request Pilot Information' })).not.toBeInTheDocument();
  });

  test('maps legacy academy hashes onto audience destinations', () => {
    renderAcademy('/academy#teachers');
    expect(screen.getByRole('heading', { level: 1, name: 'Teacher memberships and classroom resources.' })).toBeInTheDocument();
    expect(document.querySelector('.cc-academy-split img[src*="UncleT-foreducator-heritage"]')).toBeTruthy();
    expect(screen.getByText(TEACHERS_PAGE.pricing[0].price)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request Teacher Access' })).toHaveAttribute(
      'href',
      TEACHERS_PAGE.pricing[0].cta!.href,
    );
    expect(screen.queryByText(PARENTS_PAGE.pricing[0].price)).not.toBeInTheDocument();
  });

  test('shows family memberships on the families destination', () => {
    renderAcademy('/academy/families');
    expect(screen.getByRole('heading', { level: 1, name: 'Find your Academy experience.' })).toBeInTheDocument();
    expect(document.querySelector('.cc-academy-split img[src*="caiden-forfamilies-heritage"]')).toBeTruthy();
    expect(screen.getByText(PARENTS_PAGE.pricing[0].price)).toBeInTheDocument();
    expect(screen.getAllByText(PARENTS_PAGE.pricing[1].price).length).toBeGreaterThan(0);
    expect(screen.queryByText(TEACHERS_PAGE.pricing[0].price)).not.toBeInTheDocument();
  });

  test('preserves program pricing, inquiry form, and enrollment destinations', () => {
    renderAcademy('/academy/programs');
    expect(screen.getByText(CAMPS_PAGE.pricing[0].price)).toBeInTheDocument();
    expect(document.querySelector('.cc-academy-split img[src*="holding_b_4_2"]')).toBeTruthy();
    expect(screen.getByText(CAMPS_PAGE.pricing[1].price)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Start Camp Pilot' })).not.toBeInTheDocument();
    expect(screen.getByText(SCHOOLS_PAGE.pricing[0].price)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request School Pilot' })).toHaveAttribute(
      'href',
      SCHOOLS_PAGE.pricing[0].cta!.href,
    );
    const form = screen.getByRole('button', { name: 'Request Pilot Information' }).closest('form') as HTMLFormElement;
    expect(within(form).getByLabelText('Name')).toBeInTheDocument();
    fireEvent.submit(form);
  });

  test('introduces Courage Club collections on the resources destination', () => {
    renderAcademy('/academy/resources');
    expect(screen.getByRole('heading', { level: 1, name: 'Academy Resources' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Create/ })).toHaveAttribute('href', '/courage-club#create');
    expect(screen.getByRole('link', { name: /Practice/ })).toHaveAttribute('href', '/courage-club#practice');
    expect(screen.getByRole('link', { name: /Play/ })).toHaveAttribute('href', '/courage-club#play');
    expect(screen.queryByRole('link', { name: 'Focus Flame Adventures' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Games' })).not.toBeInTheDocument();
    expect(screen.queryByText(PARENTS_PAGE.pricing[0].price)).not.toBeInTheDocument();
  });

  test('keeps courage club resources free and preserves collection destinations', () => {
    render(
      <MemoryRouter initialEntries={['/courage-club?type=wallpaper']}>
        <PilotAccessProvider>
          <CourageClubPage />
        </PilotAccessProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Imagination Begins Here.' })).toBeInTheDocument();
    expect(screen.getByText('A world of creativity and discovery.')).toBeInTheDocument();
    const clubNav = screen.getByRole('navigation', { name: 'Courage Club collections' });
    expect(within(clubNav).getByRole('link', { name: 'Wallpapers' })).toHaveAttribute('href', '/courage-club?type=wallpaper');
    expect(within(clubNav).getByRole('link', { name: 'Create' })).toHaveAttribute('href', '/courage-club#create');
    expect(screen.getByRole('heading', { name: 'Wallpapers' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Coloring Pages' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Wallpapers' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download All Wallpapers' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Download' })[0]).toHaveAttribute(
      'href',
      "/downloads/wallpapers/Caiden'sCourage_Wallpaper_Tablet_Happy.jpg",
    );
    expect(screen.getByRole('link', { name: 'Happy Focus Wallpaper' })).toHaveAttribute(
      'href',
      '/courage-club/resources/wallpaper-1',
    );
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    expect(screen.getByRole('button', { name: '4' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('link', { name: 'Practice' }));
    expect(screen.getByRole('heading', { name: 'SEL Worksheets' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Focus Tools' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download Worksheet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Focus Tools' })).toHaveAttribute('href', '/brave-mind-club/reset-tools');
    expect(screen.queryByRole('button', { name: 'Worksheets' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Focus Tools' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Play' }));
    expect(screen.getByRole('heading', { name: 'B-4 Flight' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Focus Flame Adventures' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Discover the Academy' })).toHaveAttribute('href', '/academy');
    expect(screen.queryByRole('link', { name: 'Open B-4 Guide' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open Focus Flame Adventures' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open games' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Games' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Adventures' })).not.toBeInTheDocument();
    expect(screen.getByText('Are these resources free?')).toBeInTheDocument();
    expect(screen.getByLabelText('Adult email address')).toBeInTheDocument();
    expect(screen.getByLabelText('I am an adult family member, educator, or organization contact.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Subscribe' })).toBeDisabled();
  });

  test('keeps Create on coloring pages and removes the in-page collection tabs', () => {
    render(
      <MemoryRouter initialEntries={['/courage-club']}>
        <PilotAccessProvider>
          <CourageClubPage />
        </PilotAccessProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Coloring Pages' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download All Coloring Pages' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Coloring Pages' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Wallpapers' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'B-4 Focus Coloring Page' })).toHaveAttribute(
      'href',
      '/courage-club/resources/coloring-1',
    );
    fireEvent.click(screen.getByRole('link', { name: 'Wallpapers' }));
    expect(screen.getByRole('heading', { name: 'Wallpapers' })).toBeInTheDocument();
    expect(document.querySelector('.cc-club-editorial img[src*="inside-ffa-caiden-miranda-half"]')).toBeTruthy();
  });

  test('keeps worksheet downloads available from the approved store destination', () => {
    render(
      <MemoryRouter initialEntries={['/courage-club?type=worksheet']}>
        <PilotAccessProvider>
          <CourageClubPage />
        </PilotAccessProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'SEL Worksheets' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download Worksheet' })).toBeInTheDocument();
  });

  test('presents a free resource detail page without checkout', () => {
    render(
      <MemoryRouter initialEntries={['/courage-club/resources/coloring-2']}>
        <PilotAccessProvider>
          <Routes>
            <Route path="/courage-club/resources/:resourceId" element={<ResourceDetailPage />} />
          </Routes>
        </PilotAccessProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Caiden Coloring Page' })).toBeInTheDocument();
    expect(screen.getAllByText('Complimentary').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Download Free' })).toHaveAttribute(
      'href',
      '/downloads/coloring-pages/Caiden_CaidensCourage_ColoringBook.jpg',
    );
    expect(screen.queryByRole('button', { name: /Purchase|Order Now|Pre-order/ })).not.toBeInTheDocument();
  });

  test('maps legacy preview routes onto the consolidated destinations', () => {
    render(
      <MemoryRouter initialEntries={['/schools?ref=nav#pilot']}>
        <Routes>
          <Route
            path="/schools"
            element={(
              <PreviewArchitectureRedirect
                to="/academy/programs"
                preserveSearch
                hashMap={{ pilot: 'pilot' }}
              >
                <div>Legacy schools</div>
              </PreviewArchitectureRedirect>
            )}
          />
          <Route path="/academy/programs" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId('location')).toHaveTextContent('/academy/programs?ref=nav#pilot');
  });

  test('redirects the legacy public games destination to Courage Club Play', () => {
    render(
      <MemoryRouter initialEntries={['/games']}>
        <Routes>
          <Route
            path="/games"
            element={(
              <PreviewArchitectureRedirect to="/courage-club#play">
                <div>Legacy games</div>
              </PreviewArchitectureRedirect>
            )}
          />
          <Route path="/courage-club" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId('location')).toHaveTextContent('/courage-club#play');
  });
});
