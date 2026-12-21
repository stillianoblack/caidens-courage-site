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
    if (url.includes('view=growth')) {
      return {
        ok: true,
        json: async () => ({
          prospects: [{
            id: 'prospect-ga-library-1',
            organizationName: 'Synthetic Georgia library',
            location: 'Georgia, US',
            state: 'GA',
            website: 'https://example.test/ga/library',
            contactEmail: 'partnerships.ga.library@example.test',
            contactRole: 'Public partnerships desk',
            sourceUrl: 'https://www.imls.gov/research-evaluation/data-collection/public-libraries-survey',
            category: 'library',
            partnershipOpportunity: 'Community or educational collaboration',
            relevance: 'Synthetic public-directory listing.',
            recommendedAction: 'Prioritize administrator review because of established state relationships.',
            status: 'Qualified',
            discoveredAt: '2026-12-21T18:00:00.000Z',
            outreachDraft: { body: 'Hello Public partnerships desk,', approved: false, sent: false },
          }],
          stages: ['Discovered', 'Qualified'],
          categories: ['library'],
          analytics: {
            revenueAttribution: { value: null, display: 'Unavailable', source: 'synthetic_preview.bookstore_orders.amount', available: false },
          },
          report: { newOpportunities: 1, recommendedPriorities: [], fabricated: false },
          revenueJourneys: [{ id: 'workbook_recommendation', name: 'Book-to-workbook recommendation', status: 'draft' }],
          starterKit: { name: 'Courage Starter Kit', status: 'proposed', requiresAdultOptIn: true },
        }),
      } as Response;
    }
    if (url.includes('view=automations')) {
      return { ok: true, json: async () => ({ journeys: [{ id: 'beyond_the_pages', name: 'Beyond the Pages — book-to-Academy conversion', classification: 'marketing', trigger: 'verified_book_purchase' }], scheduler: { pending: 0, failed: 0, suppressed: 0 } }) } as Response;
    }
    if (url.includes('view=campaigns')) {
      return {
        ok: true,
        json: async () => ({
          campaigns: [{
            id: 'newsletter-season-of-courage',
            name: 'Season of Courage',
            kind: 'newsletter',
            status: 'Draft',
            segment: 'consented_adults',
            subject: 'This Season, Give the Gift of Courage',
            preheader: 'Celebrate the Season of Courage with 10% off our adventure bundles.',
            headline: 'Season of Courage',
            creationMode: 'manual',
            discountCode: 'seasonofcourage10',
            contentBlocks: [
              { id: 'season-h1', type: 'heading', text: 'Season of Courage' },
              { id: 'season-p1', type: 'paragraph', text: 'Feature the graphic novel and companion workbook.' },
            ],
          }],
          newsletterConfig: { publishingMode: false },
        }),
      } as Response;
    }
    if (url.includes('view=templates')) {
      return { ok: true, json: async () => ({ templates: [{ id: 'beyond_the_pages', subject: 'Beyond the Pages', preview: 'Invite a verified adult book purchaser to activate Academy access.', text: 'Hi Riley', classification: 'marketing' }] }) } as Response;
    }
    if (url.includes('view=activity')) {
      return { ok: true, json: async () => ({ activity: [{ id: 'activity-2', type: 'purchase_verified', at: '2026-12-21T18:00:00Z', detail: 'Verified paperback order.' }] }) } as Response;
    }
    if (url.includes('view=media')) {
      return {
        ok: true,
        json: async () => ({
          assets: [{
            id: 'gallery-hardcover-cover',
            name: 'Hardcover graphic novel cover',
            alt: 'Caiden Vale and the Focus Flame: hardcover graphic novel cover',
            previewUrl: '/.netlify/functions/email-media-asset?assetId=gallery-hardcover-cover&version=1',
            currentVersion: 1,
          }],
        }),
      } as Response;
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
  expect(screen.getByRole('tab', { name: 'Growth Intelligence' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Automations' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Campaigns' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Templates' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Activity' })).toBeInTheDocument();
  expect(screen.getAllByText('Unavailable').length).toBeGreaterThan(0);
  expect(screen.getByText('Click-through rate')).toBeInTheDocument();
  expect(screen.getByText('Revenue')).toBeInTheDocument();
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

test('opens the Email Media Library from Templates without adding a primary tab', async () => {
  mockCrmFetch();
  render(<AdminCustomerEngagementTab />);
  await screen.findByText('Total contacts');
  expect(screen.queryByRole('tab', { name: 'Email Media Library' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('tab', { name: 'Templates' }));
  await userEvent.click(screen.getAllByRole('button', { name: 'Choose from Email Media Library' })[0]);
  expect(screen.getByRole('dialog', { name: 'Email Media Library' })).toBeInTheDocument();
  expect(screen.getByText('Add to Gallery')).toBeInTheDocument();
  expect(screen.getByDisplayValue('Hardcover graphic novel cover')).toBeInTheDocument();
});

test('shows nationwide Growth Intelligence without enabling live outreach', async () => {
  mockCrmFetch();
  render(<AdminCustomerEngagementTab />);
  await screen.findByText('Total contacts');
  await userEvent.click(screen.getByRole('tab', { name: 'Growth Intelligence' }));
  expect(screen.getByText(/all 50 states and Washington, D.C./i)).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Synthetic Georgia library' })).toBeInTheDocument();
  expect(screen.getByText(/Live discovery, live outreach, and international expansion stay off/i)).toBeInTheDocument();
  expect(screen.getByText('Unavailable')).toBeInTheDocument();
});

test('shows newsletter creation modes and the Season of Courage draft', async () => {
  mockCrmFetch();
  render(<AdminCustomerEngagementTab />);
  await screen.findByText('Total contacts');
  await userEvent.click(screen.getByRole('tab', { name: 'Campaigns' }));
  expect(screen.getByRole('button', { name: 'Automatic' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Assisted' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Manual' })).toBeInTheDocument();
  expect(screen.getByLabelText('Edition title')).toHaveValue('Season of Courage');
  expect(screen.getByDisplayValue('This Season, Give the Gift of Courage')).toBeInTheDocument();
  expect(screen.getByDisplayValue('seasonofcourage10')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Duplicate edition' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Automatic publishing off' })).toBeInTheDocument();
  expect(screen.getByText(/community letter for opted-in adults/i)).toBeInTheDocument();
  expect(screen.getByText(/No verified local opportunities are on file/i)).toBeInTheDocument();
});
