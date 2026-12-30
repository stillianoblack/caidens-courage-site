import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CourageHeader from './CourageHeader';
import { PilotAccessProvider } from './PilotAccessProvider';

function renderHeader() {
  return render(<MemoryRouter><PilotAccessProvider><CourageHeader /></PilotAccessProvider></MemoryRouter>);
}

describe('shared Courage navigation refinement', () => {
  it('uses the four primary destinations and preserves account access', () => {
    renderHeader();

    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Store' })).toHaveAttribute('href', '/story/books');
    expect(screen.getByRole('link', { name: 'Academy' })).toHaveAttribute('href', '/schools');
    expect(screen.getByRole('link', { name: 'Story' })).toHaveAttribute('href', '/story');
    expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/portal');
    expect(screen.getByRole('link', { name: "Caiden's Courage home" })).toHaveAttribute('href', '/');
    expect(screen.getByAltText("Caiden's Courage")).toHaveAttribute(
      'src',
      '/images/caidenscourage/Heros/couragelogo_singleline_white.svg',
    );
  });

  it('opens and closes the minimal mobile navigation', () => {
    renderHeader();
    const menu = screen.getByRole('button', { name: 'Open menu' });
    fireEvent.click(menu);
    expect(screen.getByRole('navigation', { name: "Caiden's Courage mobile navigation" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(screen.queryByRole('navigation', { name: "Caiden's Courage mobile navigation" })).not.toBeInTheDocument();
  });
});
