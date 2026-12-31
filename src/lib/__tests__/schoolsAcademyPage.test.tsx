import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { PilotAccessProvider } from '../../components/courage/PilotAccessProvider';
import SchoolsPage from '../../pages/Schools';
import { SCHOOLS_PAGE } from '../../config/personaPages';
import { ACADEMY_HERO_IMAGE } from '../../config/academyCampaigns';

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function renderSchools() {
  return render(
    <MemoryRouter initialEntries={['/schools']}>
      <PilotAccessProvider>
        <Routes>
          <Route path="/schools" element={<SchoolsPage />} />
          <Route path="/contact" element={<LocationProbe />} />
        </Routes>
      </PilotAccessProvider>
    </MemoryRouter>,
  );
}

describe('schools academy page', () => {
  test('preserves school pilot destinations, pricing, audiences, and enrollment behavior', () => {
    renderSchools();

    expect(screen.getByRole('heading', { level: 1, name: 'Extraordinary minds belong here.' })).toBeInTheDocument();
    expect(screen.getByAltText(ACADEMY_HERO_IMAGE.alt)).toHaveAttribute('src', ACADEMY_HERO_IMAGE.src);
    expect(screen.getByRole('link', { name: 'Request a School Pilot' })).toHaveAttribute('href', '/schools#pilot');
    expect(screen.getByRole('link', { name: 'View Sample Materials' })).toHaveAttribute(
      'href',
      '/brave-mind-club?type=teacher-pack',
    );

    const audience = screen.getByRole('region', { name: 'Built for the people who guide extraordinary minds.' });
    SCHOOLS_PAGE.whoItsFor.forEach((item) => {
      expect(within(audience).getByText(item)).toBeInTheDocument();
    });
    const benefits = screen.getByRole('region', { name: 'Benefits' });
    SCHOOLS_PAGE.benefits.forEach((benefit) => {
      expect(within(benefits).getByText(benefit)).toBeInTheDocument();
    });
    const included = screen.getByRole('region', { name: "What's included" });
    SCHOOLS_PAGE.whatsIncluded.forEach((item) => {
      expect(within(included).getByText(item)).toBeInTheDocument();
    });

    const pricing = screen.getByRole('region', { name: 'Pricing' });
    expect(within(pricing).getByRole('heading', { name: 'School License' })).toBeInTheDocument();
    expect(within(pricing).getByText('$999–$2,500/year')).toBeInTheDocument();
    expect(within(pricing).getByRole('link', { name: 'Request School Pilot' })).toHaveAttribute(
      'href',
      '/contact?subject=School%20Pilot',
    );
    expect(within(pricing).getByRole('heading', { name: 'District / Pilot Partner' })).toBeInTheDocument();
    expect(within(pricing).getByText('$1,999–$5,000+')).toBeInTheDocument();
    expect(within(pricing).getByRole('link', { name: 'Schedule a Pilot Call' })).toHaveAttribute(
      'href',
      '/contact?subject=District%20Pilot%20Call',
    );

    expect(document.getElementById('pilot')).not.toBeNull();
    expect(document.getElementById('teacher-resources')).not.toBeNull();
    expect(document.getElementById('training-guides')).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Browse printable resources' })).toHaveAttribute(
      'href',
      '/brave-mind-club?type=teacher-pack',
    );
    expect(screen.getByRole('link', { name: 'View Teacher Portal offer' })).toHaveAttribute('href', '/teachers');
    expect(screen.getByRole('link', { name: 'B-4 reset tools' })).toHaveAttribute('href', '/brave-mind-club/reset-tools');
    expect(screen.getByRole('link', { name: 'View training & guides' })).toHaveAttribute('href', '/training-guides');

    const form = screen.getByRole('button', { name: 'Request Pilot Information' }).closest('form') as HTMLFormElement;
    expect(within(form).getByLabelText('Name')).toBeInTheDocument();
    expect(within(form).getByLabelText('Email')).toBeInTheDocument();
    expect(within(form).getByLabelText('Organization')).toBeInTheDocument();
    expect(within(form).getByLabelText('Role')).toBeInTheDocument();
    expect(within(form).getByLabelText('Message')).toBeInTheDocument();
    fireEvent.submit(form);
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/contact?subject=Caiden%27s%20Courage%20for%20Schools%20Pilot',
    );
  });
});
