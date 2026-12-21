import React from 'react';
import { render, screen } from '@testing-library/react';
import AdminCustomerEngagementTab from './AdminCustomerEngagementTab';

test('replaces the legacy engagement preview with Customer Engagement', async () => {
  global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as typeof fetch;
  render(<AdminCustomerEngagementTab />);
  expect(await screen.findByRole('alert')).toHaveTextContent(/Demo figures are not shown/i);
  expect(screen.queryByText('DEMO')).not.toBeInTheDocument();
});
