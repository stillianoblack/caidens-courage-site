import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PilotAccessProvider } from '../components/courage/PilotAccessProvider';
import HolidayPage from './HolidayPage';

const PAPERBACK_BUNDLE_PAYMENT_LINK = 'https://buy.stripe.com/bJeaEWfmDg8wgMT1p63Ru0b';

function renderPage() {
  return render(
    <MemoryRouter>
      <PilotAccessProvider>
        <HolidayPage />
      </PilotAccessProvider>
    </MemoryRouter>,
  );
}

describe('Season of Courage landing page', () => {

  it('shows the holiday collection and keeps standalone book orders on their existing links', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Give the Gift of Courage This Holiday Season' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Hardcover' })).toBeInTheDocument();
    expect(screen.getByText('$49.99')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Paperback' })).toBeInTheDocument();
    expect(screen.getByText('$30')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Holiday Adventure Bundle' })).toBeInTheDocument();
    expect(screen.getByText('$59.99')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Holiday Signature Bundle' })).toBeInTheDocument();
    expect(screen.getByText('$75.99')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: "Founder's Edition" })).toBeInTheDocument();
    expect(screen.getByText(/Sold out\. This edition cannot be purchased/)).toBeInTheDocument();
    expect(screen.queryByText('Checkout is not open')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Before you give' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Where do paperback and hardcover orders go/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Why is bundle checkout closed/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Does this page start Academy access/)).not.toBeInTheDocument();
    expect(screen.queryByText(/verified checkout|\$59\.00/)).not.toBeInTheDocument();
    expect(screen.queryByText('Bundle checkout is not open.')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Order the Holiday Adventure Bundle' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Order the Holiday Adventure Bundle' })).toBeDisabled();
    expect(screen.queryByText(PAPERBACK_BUNDLE_PAYMENT_LINK)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Order the Holiday Signature Bundle' })).toBeDisabled();
    expect(screen.getByText('This bundle is not open yet.')).toBeInTheDocument();
    expect(screen.getByText(/Academy activation instructions come separately/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Order the hardcover' })).toHaveAttribute('href', 'https://caidenvale.com/story/books');
    expect(screen.getByRole('link', { name: 'Order the paperback' })).toHaveAttribute('href', 'https://caidenvale.com/story/books');
    expect(screen.queryByText(/4gMaEW3DVcWkdAHebS3Ru07/)).not.toBeInTheDocument();
    expect(screen.queryByText(/fZufZggqHbSg7cjd7O3Ru04/)).not.toBeInTheDocument();
    expect(screen.queryByText(/holiday workbook/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Courage Companion Activity Workbook/)).toHaveLength(2);
    expect(screen.getByText('30 days of Focus Flame Academy access')).toBeInTheDocument();
    expect(screen.getByText(/90 days of Focus Flame Academy access, after a parent activates it/)).toBeInTheDocument();
    expect(screen.queryByText('$12.99/month')).not.toBeInTheDocument();
    expect(screen.queryByText('$129/year')).not.toBeInTheDocument();
  });

  it('does not send the paperback bundle through academy checkout', () => {
    const originalFetch = global.fetch;
    const fetchMock = jest.fn();
    global.fetch = fetchMock as typeof fetch;
    renderPage();

    expect(screen.queryByRole('link', { name: 'Order the Holiday Adventure Bundle' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Order the Holiday Adventure Bundle' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Order the Holiday Signature Bundle' })).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
    global.fetch = originalFetch;
  });
});
