import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PilotAccessProvider } from '../components/courage/PilotAccessProvider';
import { BOOKSTORE_KEYS } from '../config/bookstoreCatalog';
import HolidayPage from './HolidayPage';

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
  const originalFetch = global.fetch;
  const location = window.location;

  beforeEach(() => {
    process.env.REACT_APP_SUPABASE_URL = 'https://gpcsombdaxlvlizoupqw.supabase.co';
    process.env.REACT_APP_APP_ENVIRONMENT = 'staging';
    process.env.REACT_APP_SUPABASE_EXPECTED_PROJECT_REF = 'gpcsombdaxlvlizoupqw';
    delete (window as { location?: Location }).location;
    window.location = { ...location, assign: jest.fn(), hostname: 'localhost' } as Location;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    window.location = location;
    delete process.env.REACT_APP_SUPABASE_URL;
    delete process.env.REACT_APP_APP_ENVIRONMENT;
    delete process.env.REACT_APP_SUPABASE_EXPECTED_PROJECT_REF;
  });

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
    expect(screen.queryByText(/verified checkout|does not start Academy access|\$59\.00/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Order the Holiday Adventure Bundle' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Order the Holiday Signature Bundle' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Order the hardcover' })).toHaveAttribute('href', 'https://caidenvale.com/story/books');
    expect(screen.getByRole('link', { name: 'Order the paperback' })).toHaveAttribute('href', 'https://caidenvale.com/story/books');
    expect(screen.queryByRole('link', { name: /bundle/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/4gMaEW3DVcWkdAHebS3Ru07/)).not.toBeInTheDocument();
    expect(screen.queryByText(/fZufZggqHbSg7cjd7O3Ru04/)).not.toBeInTheDocument();
    expect(screen.queryByText(/holiday workbook/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Courage Companion Activity Workbook/)).toHaveLength(2);
    expect(screen.getByText(/30 days of Focus Flame Academy access, after a parent activates it/)).toBeInTheDocument();
    expect(screen.getByText(/90 days of Focus Flame Academy access, after a parent activates it/)).toBeInTheDocument();
    expect(screen.queryByText('$12.99/month')).not.toBeInTheDocument();
    expect(screen.queryByText('$129/year')).not.toBeInTheDocument();
  });

  it('sends each holiday bundle to its existing test checkout and ignores a second click', async () => {
    let release = () => {};
    const fetchMock = jest.fn(() => new Promise((resolve) => {
      release = () => resolve({
        ok: true,
        json: async () => ({ url: 'https://checkout.stripe.com/c/pay/cs_test_holidaybundle' }),
      });
    }));
    global.fetch = fetchMock as typeof fetch;
    renderPage();

    const adventure = screen.getByRole('button', { name: 'Order the Holiday Adventure Bundle' });
    const signature = screen.getByRole('button', { name: 'Order the Holiday Signature Bundle' });
    fireEvent.click(adventure);
    fireEvent.click(adventure);
    fireEvent.click(signature);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith('/.netlify/functions/academy-bundle-checkout', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ productKey: BOOKSTORE_KEYS.paperbackBundle }),
    }));
    release();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Order the Holiday Adventure Bundle' })).toBeEnabled());

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ url: 'https://checkout.stripe.com/c/pay/cs_live_holidaybundle' }),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Order the Holiday Signature Bundle' }));
    expect(await screen.findByText('Bundle checkout is not open.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith('/.netlify/functions/academy-bundle-checkout', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ productKey: BOOKSTORE_KEYS.adventureBundle }),
    }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(window.location.assign).toHaveBeenCalledTimes(1);
    expect(window.location.assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_holidaybundle');
    expect(screen.queryByText('cs_live_holidaybundle')).not.toBeInTheDocument();
  });
});
