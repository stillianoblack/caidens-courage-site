import React, { useEffect } from 'react';
import './family-pricing-modal.css';

type FamilyUpgradePricingModalProps = {
  open: boolean;
  onClose: () => void;
  membershipActive?: boolean;
};

const MONTHLY_CENTS = 1299;
const ANNUAL_CENTS = 12900;

function dollars(cents: number): string {
  return (cents / 100).toLocaleString(undefined, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function proposedAnnualSavingsCents(): number {
  return MONTHLY_CENTS * 12 - ANNUAL_CENTS;
}

export default function FamilyUpgradePricingModal({
  open,
  onClose,
  membershipActive = false,
}: FamilyUpgradePricingModalProps) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const savings = dollars(proposedAnnualSavingsCents());

  return (
    <div className="family-pricingModalBackdrop" role="presentation" onClick={onClose}>
      <div
        className="family-pricingModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="family-pricing-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="family-pricingModalClose" onClick={onClose} aria-label="Close">
          ×
        </button>
        <div className="family-pricingModalBody">
          <h2 id="family-pricing-modal-title" className="family-pricingModalTitle">
            {membershipActive ? 'Your Academy access' : 'Focus Flame Academy'}
          </h2>
          <p className="family-pricingModalCopy">
            {membershipActive
              ? 'Included bundle access is already active for this Family. A paid membership is not required to use it.'
              : 'Membership plans are a preview. They are not available for purchase yet.'}
          </p>
        <div className="family-pricingGrid">
          <article className="family-pricingCard">
            <p className="family-pricingCardPrice">{dollars(MONTHLY_CENTS)}/month</p>
            <p className="family-pricingBadge">Coming soon</p>
          </article>
          <article className="family-pricingCard family-pricingCard--featured">
            <p className="family-pricingCardPrice">{dollars(ANNUAL_CENTS)}/year</p>
            <p className="family-pricingMissingNote">Save {savings} compared with paying monthly</p>
            <p className="family-pricingBadge">Coming soon</p>
          </article>
        </div>
        </div>

        <p className="family-membershipPreviewNote">
          These prices are not available for purchase. Included Academy days are not billed automatically
          when they end. Membership does not add the digital graphic novel.
        </p>

        <div className="family-pricingModalFooter">
          <button type="button" className="family-pricingModalSecondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
