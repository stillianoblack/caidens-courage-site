import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import PublicPageSeo from '../components/courage/PublicPageSeo';
import {
  COURAGE_CERTIFICATE_DELIVERY,
  COURAGE_FUND_DEFAULT_CENTS,
  COURAGE_FUND_DISCLOSURE,
  COURAGE_FUND_HERO_IMAGE,
  COURAGE_FUND_PRESET_CENTS,
  COURAGE_SUPPORTER_CTA,
  COURAGE_SUPPORTER_PRODUCT_NAME,
} from '../config/courageFund';
import { SUPPORT_PATH } from '../config/courageRoutes';
import { formatCourageFundAmount, parseCourageFundAmount } from '../lib/courageFundAmounts';
import { startStandaloneContributionCheckout } from '../lib/courageFundCheckout';
import { useCourageFundCheckoutOpen } from '../hooks/useCourageFundCheckoutOpen';
import '../styles/academy-2027.css';
import '../styles/academy-discovery.css';
import '../styles/courage-fund.css';

export default function SupportPage() {
  const [params] = useSearchParams();
  const cancelled = params.get('contribution') === 'cancelled';
  const [selectedCents, setSelectedCents] = useState<number>(COURAGE_FUND_DEFAULT_CENTS);
  const [customMode, setCustomMode] = useState(false);
  const [customValue, setCustomValue] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const checkoutOpen = useCourageFundCheckoutOpen();

  const customParsed = useMemo(() => parseCourageFundAmount(customValue), [customValue]);
  const amountCents = customMode ? (customParsed.ok ? customParsed.cents : null) : selectedCents;
  const recipientReady = recipientName.trim().length > 1;

  const submit = async () => {
    if (!amountCents || !recipientReady || pending) return;
    setPending(true);
    setMessage(null);
    const result = await startStandaloneContributionCheckout(amountCents, recipientName.trim());
    if (!result.ok) setMessage(result.message);
    setPending(false);
  };

  return (
    <div className="cc-brand-2027 cc-courage-fund min-h-screen">
      <PublicPageSeo
        title="The Courage Fund | Caiden's Courage"
        description="Believe in extraordinary minds. Support the continued development and growth of Caiden's Courage."
        path={SUPPORT_PATH}
      />
      <CourageHeader />
      <main>
        <section className="cc-academy-split cc-courage-fund-split" aria-labelledby="courage-fund-heading">
          <div className="cc-academy-split__copy cc-courage-fund-split__copy">
            <p className="cc-brand-kicker cc-brand-kicker--ink">The Courage Fund</p>
            <h1 id="courage-fund-heading">Believe in extraordinary minds.</h1>
            <p className="cc-courage-fund-split__lead">
              Help us bring more stories, creative experiences and meaningful learning opportunities to extraordinary
              young minds.
            </p>

            <details className="cc-academy-detail cc-courage-fund-story">
              <summary>Every extraordinary mind deserves to be understood.</summary>
              <p>
                Inspired by my nephew&apos;s journey learning to overcome reading and focus challenges, Caiden&apos;s Courage
                was created to help kids build confidence, understand their feelings, and discover the power already inside
                them.
              </p>
              <p>
                “I wanted my nephew to see that the very things that made him different could also become his greatest
                strengths. Caiden&apos;s Courage grew from that belief.”
              </p>
              <p>
                Voluntary contributions support the continued development and growth of Caiden&apos;s Courage. The Focus
                Engine, LLC, a for-profit business, receives these contributions. They are not tax-deductible charitable
                gifts or investments, and they do not provide equity, ownership, or financial returns.
              </p>
            </details>

            {checkoutOpen ? (
            <div id="contribute" className="cc-courage-fund-selector" aria-labelledby="courage-fund-heading">
              <div className="cc-courage-fund-gift">
                <p className="cc-courage-fund-gift__kicker">Your exclusive digital gift</p>
                <p>Receive a personalized Certificate of Appreciation.</p>
                <p>{COURAGE_SUPPORTER_PRODUCT_NAME}</p>
              </div>
              <div className="cc-courage-fund-selector__amounts" role="group" aria-label="Contribution amount">
                {COURAGE_FUND_PRESET_CENTS.map((cents) => (
                  <button
                    key={cents}
                    type="button"
                    className={`cc-courage-fund-amount${!customMode && selectedCents === cents ? ' is-selected' : ''}`}
                    aria-pressed={!customMode && selectedCents === cents}
                    onClick={() => {
                      setCustomMode(false);
                      setSelectedCents(cents);
                      setMessage(null);
                    }}
                  >
                    {formatCourageFundAmount(cents)}
                  </button>
                ))}
              </div>
              <div className="cc-courage-fund-custom">
                <label htmlFor="courage-fund-custom-amount">Enter your own amount</label>
                <input
                  id="courage-fund-custom-amount"
                  inputMode="decimal"
                  value={customValue}
                  onChange={(event) => {
                    setCustomMode(true);
                    setCustomValue(event.target.value);
                    setMessage(null);
                  }}
                />
              </div>
              <div className="cc-courage-fund-custom">
                <label htmlFor="courage-fund-recipient-name">Certificate recipient name</label>
                <input
                  id="courage-fund-recipient-name"
                  value={recipientName}
                  onChange={(event) => {
                    setRecipientName(event.target.value);
                    setMessage(null);
                  }}
                />
              </div>
              <button
                type="button"
                className="cc-courage-fund-btn"
                disabled={!amountCents || !recipientReady || pending}
                onClick={() => void submit()}
              >
                {pending ? 'Starting checkout…' : COURAGE_SUPPORTER_CTA}
              </button>
              <p className="cc-courage-fund-disclosure">{COURAGE_CERTIFICATE_DELIVERY}</p>
              <p className="cc-courage-fund-disclosure">{COURAGE_FUND_DISCLOSURE}</p>
              {cancelled ? <p className="cc-courage-fund-status">Checkout was cancelled. You were not charged.</p> : null}
              {customMode && customValue && !customParsed.ok ? (
                <p className="cc-courage-fund-status">Enter a supported contribution amount.</p>
              ) : null}
              {message ? <p className="cc-courage-fund-status">{message}</p> : null}
            </div>
            ) : (
              <p className="cc-courage-fund-status">Courage Fund contributions are not open right now.</p>
            )}
          </div>
          <div className="cc-academy-split__media cc-courage-fund-split__media">
            <img
              src={COURAGE_FUND_HERO_IMAGE.src}
              srcSet={COURAGE_FUND_HERO_IMAGE.srcSet}
              sizes="(max-width: 767px) 100vw, 46vw"
              width={COURAGE_FUND_HERO_IMAGE.width}
              height={COURAGE_FUND_HERO_IMAGE.height}
              alt={COURAGE_FUND_HERO_IMAGE.alt}
            />
          </div>
        </section>
      </main>
      <CourageFooter navy />
    </div>
  );
}
