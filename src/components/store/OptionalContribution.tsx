import React from 'react';
import {
  COURAGE_CERTIFICATE_DELIVERY,
  COURAGE_SUPPORTER_PRODUCT_NAME,
  PRODUCT_CONTRIBUTION_DISCLOSURE,
  PRODUCT_CONTRIBUTION_PRESET_CENTS,
} from '../../config/courageFund';
import { formatCourageFundAmount, parseCourageFundAmount } from '../../lib/courageFundAmounts';

type OptionalContributionProps = {
  productTitle: string;
  productPriceCents: number | null;
  productPriceLabel: string | null;
  contributionCents: number;
  customValue: string;
  customMode: boolean;
  onSelect: (cents: number) => void;
  onCustomMode: () => void;
  onCustomValue: (value: string) => void;
  recipientName: string;
  onRecipientName: (value: string) => void;
};

export default function OptionalContribution({
  productTitle,
  productPriceCents,
  productPriceLabel,
  contributionCents,
  customValue,
  customMode,
  onSelect,
  onCustomMode,
  onCustomValue,
  recipientName,
  onRecipientName,
}: OptionalContributionProps) {
  const customParsed = parseCourageFundAmount(customValue);
  const showSummary = contributionCents > 0 && productPriceCents != null;
  const subtotal = (productPriceCents || 0) + contributionCents;

  return (
    <section className="cc-store-contribution" aria-labelledby="store-contribution-heading">
      <h2 id="store-contribution-heading">Help us inspire more extraordinary minds.</h2>
      <p>Add an optional {COURAGE_SUPPORTER_PRODUCT_NAME} to support the growth of Caiden&apos;s Courage.</p>
      <p>{COURAGE_CERTIFICATE_DELIVERY}</p>
      <div className="cc-store-contribution__amounts" role="group" aria-label="Optional contribution">
        <button
          type="button"
          className={`cc-courage-fund-product-amount${contributionCents === 0 && !customMode ? ' is-selected' : ''}`}
          aria-pressed={contributionCents === 0 && !customMode}
          onClick={() => onSelect(0)}
        >
          None
        </button>
        {PRODUCT_CONTRIBUTION_PRESET_CENTS.map((cents) => (
          <button
            key={cents}
            type="button"
            className={`cc-courage-fund-product-amount${!customMode && contributionCents === cents ? ' is-selected' : ''}`}
            aria-pressed={!customMode && contributionCents === cents}
            onClick={() => onSelect(cents)}
          >
            {formatCourageFundAmount(cents)}
          </button>
        ))}
        <button
          type="button"
          className={`cc-courage-fund-product-amount${customMode ? ' is-selected' : ''}`}
          aria-pressed={customMode}
          onClick={onCustomMode}
        >
          Other
        </button>
      </div>
      {customMode ? (
        <div className="cc-store-contribution__custom">
          <label htmlFor="store-contribution-custom">Enter your own amount</label>
          <input
            id="store-contribution-custom"
            inputMode="decimal"
            value={customValue}
            onChange={(event) => onCustomValue(event.target.value)}
          />
          {customValue && !customParsed.ok ? <p className="cc-store-contribution__note">Enter a supported contribution amount.</p> : null}
        </div>
      ) : null}
      {showSummary ? (
        <div className="cc-store-contribution__summary" aria-live="polite">
          <div>
            <span>{productTitle}</span>
            <span>{productPriceLabel}</span>
          </div>
          <div>
            <span>{COURAGE_SUPPORTER_PRODUCT_NAME}</span>
            <span>{formatCourageFundAmount(contributionCents)}</span>
          </div>
          <div>
            <span>Subtotal</span>
            <span>{formatCourageFundAmount(subtotal)}</span>
          </div>
          <p className="cc-store-contribution__note">Shipping and applicable tax are calculated at checkout.</p>
          <div className="cc-store-contribution__custom">
            <label htmlFor="store-certificate-recipient">Certificate recipient name</label>
            <input
              id="store-certificate-recipient"
              value={recipientName}
              onChange={(event) => onRecipientName(event.target.value)}
            />
          </div>
        </div>
      ) : null}
      <p className="cc-store-contribution__note">{PRODUCT_CONTRIBUTION_DISCLOSURE}</p>
    </section>
  );
}
