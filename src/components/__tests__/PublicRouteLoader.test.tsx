import { render, screen } from '@testing-library/react';
import PublicRouteLoader from '../PublicRouteLoader';
import NavigationLoader from '../NavigationLoader';

describe('PublicRouteLoader', () => {
  test('shows Caiden\'s Courage branding on public routes', () => {
    render(<PublicRouteLoader />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-label', "Loading Caiden's Courage");
    expect(screen.getByRole('img', { name: "Caiden's Courage" })).toBeInTheDocument();
    expect(screen.queryByText('Loading Focus Flame Academy...')).not.toBeInTheDocument();
    expect(screen.queryByText(/trouble loading this portal/i)).not.toBeInTheDocument();
  });

  test('keeps the shared public navigation fallback free of Academy copy', () => {
    render(<NavigationLoader />);
    expect(screen.queryByText('Loading Focus Flame Academy...')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: "Caiden's Courage" })).toBeInTheDocument();
  });
});
