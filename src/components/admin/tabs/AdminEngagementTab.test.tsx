import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminEngagementTab from './AdminEngagementTab';

const liveReport = {
  mode: 'live',
  label: 'LIVE DATA',
  refreshedAt: '2026-11-17T18:00:00.000Z',
  completeness: 'partial',
  limitations: ['activity_unknown', 'historical_cutoff_unset', 'consent_unknown'],
  historicalCutoff: null,
  sendsEnabled: false,
  counts: {
    purchasers: 4,
    bookUnregistered: 2,
    bundleUnredeemed: 1,
    notStarted: null,
    inactiveSevenDays: null,
    firstAdventure: null,
    explorerCandidates: 2,
    suppressed: 1,
    historicalPurchasers: 4,
    newPurchasers: null,
  },
};

test('shows the synthetic engagement preview with sends closed', () => {
  render(<AdminEngagementTab now={new Date('2026-11-17T18:00:00Z')} />);
  expect(screen.getByRole('heading', { name: 'Engagement' })).toBeInTheDocument();
  expect(screen.getByText('DEMO')).toBeInTheDocument();
  expect(screen.getByText(/Engagement emails and historical campaigns are off/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Approve sends' })).toBeDisabled();
  expect(screen.getByText(/does not include premium/i)).toBeInTheDocument();
  expect(screen.queryByText('LIVE DATA')).not.toBeInTheDocument();
});

test('keeps live counts separate from demo figures', async () => {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => liveReport,
  });
  global.fetch = fetchMock as typeof fetch;
  render(<AdminEngagementTab source="live" />);
  expect(screen.getByText(/Loading live customer snapshot/i)).toBeInTheDocument();
  expect(await screen.findByText('Known adult purchasers')).toBeInTheDocument();
  expect(screen.getByText('LIVE DATA')).toBeInTheDocument();
  expect(screen.getAllByText('4').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Unknown').length).toBeGreaterThan(0);
  expect(screen.getByText(/Historical sales coverage is incomplete/i)).toBeInTheDocument();
  expect(screen.getByText(/Stripe Payment Links: unavailable/i)).toBeInTheDocument();
  expect(screen.queryByText('DEMO')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Approve sends' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: 'Demo' }));
  expect(screen.getByText('DEMO')).toBeInTheDocument();
  expect(screen.queryByText('LIVE DATA')).not.toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledWith(
    '/.netlify/functions/admin-engagement?source=live',
    expect.objectContaining({ credentials: 'include', cache: 'no-store' }),
  );
});

test('does not replace a failed live snapshot with demo figures', async () => {
  global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as typeof fetch;
  render(<AdminEngagementTab source="live" />);
  expect(await screen.findByRole('alert')).toHaveTextContent(/Demo figures are not shown/i);
  expect(screen.queryByText('DEMO')).not.toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText('Known purchasers')).not.toBeInTheDocument());
});
