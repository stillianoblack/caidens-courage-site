import React from 'react';
import { useNavigate } from 'react-router-dom';
import { trackContactFormStarted, trackContactFormSubmitted, trackSalesFunnel } from '../../lib/analytics';

export default function SchoolPilotRequestForm({ idPrefix = 'schools-pilot' }: { idPrefix?: string }) {
  const navigate = useNavigate();

  return (
    <form
      className="cc-academy-form"
      onSubmit={(e) => {
        e.preventDefault();
        trackContactFormSubmitted('/schools#pilot');
        trackSalesFunnel('pilot_interest_clicked', { source_page: '/schools#pilot' });
        navigate('/contact?subject=Caiden%27s%20Courage%20for%20Schools%20Pilot');
      }}
    >
      {(['Name', 'Email', 'Organization', 'Role'] as const).map((label) => (
        <div key={label}>
          <label htmlFor={`${idPrefix}-${label.toLowerCase()}`}>{label}</label>
          <input
            id={`${idPrefix}-${label.toLowerCase()}`}
            type={label === 'Email' ? 'email' : 'text'}
            name={label.toLowerCase()}
            placeholder={label === 'Email' ? 'you@school.org' : undefined}
            onFocus={() => trackContactFormStarted('/schools#pilot')}
          />
        </div>
      ))}
      <div>
        <label htmlFor={`${idPrefix}-message`}>Message</label>
        <textarea
          id={`${idPrefix}-message`}
          name="message"
          rows={4}
          placeholder="Tell us about your school, camp, or program…"
        />
      </div>
      <button type="submit" className="cc-brand-btn cc-academy-btn">
        Request Pilot Information
      </button>
      <p className="cc-academy-form__note">
        Or email us at{' '}
        <a href="mailto:stills@caidenscourage.com">stills@caidenscourage.com</a>
      </p>
    </form>
  );
}
