import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CourageImaginationModal from '../../components/courage/CourageImaginationModal';

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <MemoryRouter>
      <button type="button" onClick={() => setOpen(true)}>
        Behind the Imagination
      </button>
      <CourageImaginationModal
        open={open}
        onClose={() => setOpen(false)}
        imageSrc="/images/caidenscourage/Heros/caiden-basketball-heritage.webp"
        imageAlt="Illustrated Caiden dribbling a basketball in a heritage gymnasium"
        imageWidth={2800}
        imageHeight={1600}
      />
    </MemoryRouter>
  );
}

describe('Courage imagination modal', () => {
  test('opens only from the campaign action and restores focus after Escape', () => {
    render(<Harness />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const trigger = screen.getByRole('button', { name: 'Behind the Imagination' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'A World Beyond the Pages.' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('link', { name: 'Explore the Store' })).toHaveAttribute('href', '/store');
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
