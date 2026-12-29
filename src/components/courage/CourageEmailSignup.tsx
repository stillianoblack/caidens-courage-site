import React, { useState } from 'react';
import { submitNetlifyForm } from '../../utils/netlifyForms';

export default function CourageEmailSignup() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await submitNetlifyForm('resource_notify', {
        email: trimmed,
        source: 'courage-club',
      });
      if (res.ok) {
        setSuccess(true);
        setEmail('');
      } else {
        setError('Something went wrong. Please try again.');
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      name="resource_notify"
      method="POST"
      data-netlify="true"
      data-netlify-honeypot="bot-field"
      className="cc-brand-club__form"
    >
      <input type="hidden" name="form-name" value="resource_notify" />
      <input type="hidden" name="source" value="courage-club" />
      <p className="hidden">
        <label>
          Don&apos;t fill this out: <input name="bot-field" />
        </label>
      </p>
      <label htmlFor="courage-club-email" className="sr-only">
        Email address
      </label>
      <input
        id="courage-club-email"
        type="email"
        name="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@example.com"
        className="cc-brand-club__input"
      />
      <button type="submit" className="cc-brand-club__submit" disabled={submitting}>
        <img src="/images/icons/button_icon.svg" alt="" aria-hidden="true" decoding="async" />
        <span>{success ? 'Subscribed!' : submitting ? 'Joining…' : 'Join the Courage Club'}</span>
      </button>
      {error ? <p className="cc-brand-club__status cc-brand-club__status--error">{error}</p> : null}
      {success ? (
        <p className="cc-brand-club__status">Thanks for joining the Courage Club!</p>
      ) : null}
    </form>
  );
}
