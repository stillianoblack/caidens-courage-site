import React, { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Header from '../components/Header';
import Footer from '../components/Footer';

const JOURNEYS = [
  { id: 'starter_kit', label: 'Free Courage Starter Kit', detail: 'Approved family reading prompt, story overview, and Focus Flame Academy introduction.' },
  { id: 'classroom_preview', label: 'Classroom Curriculum Preview', detail: 'Educator preview of classroom resources already published on the Teachers page.' },
  { id: 'partnership_kit', label: 'School Partnership Information Kit', detail: 'Request educational pricing, a sample, or an introductory conversation.' },
  { id: 'chapter_preview', label: 'Graphic Novel Chapter Preview', detail: 'Read the existing sample pages from Caiden Vale and the Focus Flame.' },
  { id: 'newsletter_signup', label: 'Courage Chronicle signup', detail: 'Optional adult newsletter. Discovered contacts are never subscribed automatically.' },
  { id: 'educator_inquiry', label: 'Educator inquiry', detail: 'Ask about classroom use, samples, or Academy options.' },
  { id: 'meeting_request', label: 'Meeting scheduling', detail: 'Request an introductory meeting. No calendar subscription is created automatically.' },
  { id: 'referral', label: 'Referral opportunity', detail: 'Share Caiden’s Courage with another adult. No one is enrolled without consent.' },
] as const;

export default function CourageResourcesPage() {
  const location = useLocation();
  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const [journey, setJourney] = useState(params.get('journey') || 'starter_kit');
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    try {
      const response = await fetch('/.netlify/functions/crm-lead-capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          firstName,
          organizationName,
          journey,
          adultConfirmed,
          marketingConsent,
          campaign: params.get('utm_campaign') || params.get('campaign') || '',
          source: params.get('utm_source') || 'courage_resources',
          classification: ['classroom_preview', 'educator_inquiry', 'partnership_kit'].includes(journey) ? 'educator' : 'potential_customer',
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(body.error === 'adult_confirmation_required'
          ? 'Please confirm you are an adult before submitting.'
          : 'This request could not be saved.');
        return;
      }
      setMessage(body.subscribed
        ? 'Thank you. Your adult newsletter signup was recorded. No email was sent from this preview.'
        : 'Thank you. Your request was recorded. Newsletter enrollment requires a separate adult opt-in.');
    } catch {
      setMessage('This request could not be saved.');
    }
  }

  return (
    <div className="min-h-screen bg-cream font-body">
      <Header />
      <div className="cv-cinematic-section cv-under-marvel-header text-white py-16 pt-32 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold mb-4" style={{ color: '#FFFFFF' }}>
            Courage resources for adults
          </h1>
          <p className="text-lg max-w-2xl mx-auto" style={{ color: 'rgba(255, 255, 255, 0.75)' }}>
            Families, educators, and school partners can request approved resources. Student email addresses are not accepted.
          </p>
        </div>
      </div>
      <div className="bg-cream py-16 px-4">
        <div className="max-w-3xl mx-auto space-y-8">
          <p className="text-navy-600">
            Chapter preview: <Link to="/preview" className="underline">read sample pages</Link>.
            Classroom resources: <Link to="/teachers" className="underline">Teachers</Link>.
            School partnerships: <Link to="/schools" className="underline">Schools</Link>.
          </p>
          <form className="bg-white rounded-2xl shadow-lg p-8 border border-navy-100 space-y-4" onSubmit={(event) => void handleSubmit(event)}>
            <label className="block text-sm font-semibold text-navy-600" htmlFor="courage-journey">Request</label>
            <select id="courage-journey" className="h-12 w-full rounded-xl border border-navy-200 px-4" value={journey} onChange={(event) => setJourney(event.target.value)}>
              {JOURNEYS.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
            <p className="text-navy-600">{JOURNEYS.find((item) => item.id === journey)?.detail}</p>
            <label className="block text-sm font-semibold text-navy-600" htmlFor="courage-first-name">First name</label>
            <input id="courage-first-name" className="h-12 w-full rounded-xl border border-navy-200 px-4" value={firstName} onChange={(event) => setFirstName(event.target.value)} />
            <label className="block text-sm font-semibold text-navy-600" htmlFor="courage-email">Adult email address</label>
            <input id="courage-email" type="email" required className="h-12 w-full rounded-xl border border-navy-200 px-4" value={email} onChange={(event) => setEmail(event.target.value)} />
            <label className="block text-sm font-semibold text-navy-600" htmlFor="courage-org">Organization, if applicable</label>
            <input id="courage-org" className="h-12 w-full rounded-xl border border-navy-200 px-4" value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} />
            <label className="flex items-start gap-2 text-navy-600">
              <input type="checkbox" checked={adultConfirmed} onChange={(event) => setAdultConfirmed(event.target.checked)} />
              I am an adult family member, educator, or organization contact.
            </label>
            <label className="flex items-start gap-2 text-navy-600">
              <input type="checkbox" checked={marketingConsent} onChange={(event) => setMarketingConsent(event.target.checked)} />
              I opt in to The Courage Chronicle. This is optional and is not required to request resources.
            </label>
            <button type="submit" className="h-12 rounded-xl bg-navy-500 px-6 font-semibold text-white">Submit request</button>
            {message ? <p role="status" className="text-navy-600">{message}</p> : null}
          </form>
        </div>
      </div>
      <Footer />
    </div>
  );
}
