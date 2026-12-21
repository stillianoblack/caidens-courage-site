import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminCustomerEngagementTab from './AdminCustomerEngagementTab';

const overview = {
  label: 'DEMO',
  analytics: {
    totalContacts: { value: 6, display: '6', source: 'synthetic_preview.contacts', available: true },
    newContacts: { value: 5, display: '5', source: 'synthetic_preview.contacts.createdAt', available: true },
    potentialCustomers: { value: 3, display: '3', source: 'synthetic_preview.contacts.classification', available: true },
    verifiedBookPurchasers: { value: 3, display: '3', source: 'synthetic_preview.bookstore_orders', available: true },
    academyActivations: { value: 2, display: '2', source: 'synthetic_preview.academy_bundle_claims', available: true },
    activeAdultMembers: { value: 1, display: '1', source: 'synthetic_preview.academy_activity', available: true },
    inactiveAdultMembers: { value: 1, display: '1', source: 'synthetic_preview.academy_activity', available: true },
    schoolProspects: { value: 1, display: '1', source: 'synthetic_preview.organizations', available: true },
    institutionalPartners: { value: 1, display: '1', source: 'synthetic_preview.organizations', available: true },
    emailsDelivered: { value: 1, display: '1', source: 'synthetic_preview.email_delivery_logs', available: true },
    clickThroughRate: { value: null, display: 'Unavailable', source: 'synthetic_preview.provider_delivery_events', available: false },
    unsubscribes: { value: 1, display: '1', source: 'synthetic_preview.adult_email_preferences', available: true },
    customerConversions: { value: 3, display: '3', source: 'synthetic_preview.verified_purchase_or_activation', available: true },
  },
  limitations: ['synthetic_adult_accounts_only'],
  journeys: [],
};

function mockCrmFetch() {
  global.fetch = jest.fn(async (input: RequestInfo) => {
    const url = String(input);
    if (url.includes('view=overview')) return { ok: true, json: async () => overview } as Response;
    if (url.includes('view=contacts')) {
      return {
        ok: true,
        json: async () => ({
          contacts: [{
            id: 'contact-buyer',
            email: 'adult.buyer@example.test',
            firstName: 'Riley',
            classification: 'verified_book_purchaser',
            marketingConsent: true,
            verifiedPurchase: true,
            recommendedJourney: 'beyond_the_pages',
            purchaseHistory: [{ productKey: 'paperback', status: 'paid', verified: true }],
          }],
        }),
      } as Response;
    }
    if (url.includes('view=organizations')) {
      return { ok: true, json: async () => ({ organizations: [{ id: 'org-school', name: 'Synthetic Elementary', kind: 'school_prospect', contactCount: 1 }] }) } as Response;
    }
    if (url.includes('view=automations')) {
      return { ok: true, json: async () => ({ journeys: [{ id: 'beyond_the_pages', name: 'Beyond the Pages — book-to-Academy conversion', classification: 'marketing', trigger: 'verified_book_purchase' }], scheduler: { pending: 0, failed: 0, suppressed: 0 } }) } as Response;
    }
    if (url.includes('view=campaigns')) {
      return { ok: true, json: async () => ({ campaigns: [] }) } as Response;
    }
    if (url.includes('view=templates')) {
      return { ok: true, json: async () => ({ templates: [{ id: 'beyond_the_pages', subject: 'Beyond the Pages', preview: 'Invite a verified adult book purchaser to activate Academy access.', text: 'Hi Riley', classification: 'marketing' }] }) } as Response;
    }
    if (url.includes('view=activity')) {
      return { ok: true, json: async () => ({ activity: [{ id: 'activity-2', type: 'purchase_verified', at: '2026-12-21T18:00:00Z', detail: 'Verified paperback order.' }] }) } as Response;
    }
    return { ok: true, json: async () => ({}) } as Response;
  }) as typeof fetch;
}

test('renders Customer Engagement overview metrics and honest unavailable values', async () => {
  mockCrmFetch();
  render(<AdminCustomerEngagementTab />);
  expect(await screen.findByRole('heading', { name: 'Customer Engagement' })).toBeInTheDocument();
  expect(await screen.findByText('Total contacts')).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Overview' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Contacts' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Organizations' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Automations' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Campaigns' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Templates' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Activity' })).toBeInTheDocument();
  expect(screen.getByText('Unavailable')).toBeInTheDocument();
});

test('shows the add contact workflow and contact history details', async () => {
  mockCrmFetch();
  render(<AdminCustomerEngagementTab />);
  await screen.findByText('Total contacts');
  await userEvent.click(screen.getByRole('tab', { name: 'Contacts' }));
  expect(screen.getByRole('button', { name: 'Add Contact' })).toBeInTheDocument();
  expect(screen.getByLabelText('Email address')).toBeInTheDocument();
  expect(screen.getByText(/verified purchase/i)).toBeInTheDocument();
  expect(screen.getByText(/Academy not activated/i)).toBeInTheDocument();
});
