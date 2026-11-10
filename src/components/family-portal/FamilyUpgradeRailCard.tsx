import React, { useEffect, useState } from 'react';
import { STORY_BOOKS_CLAIM_PATH } from '../../config/courageRoutes';
import {
  EXPLORE_MEMBERSHIP,
  formatAccessThrough,
  readFamilyMembership,
  type FamilyMembershipSummary,
} from '../../lib/familyMembershipClient';
import FamilyUpgradePricingModal from './FamilyUpgradePricingModal';

export default function FamilyUpgradeRailCard() {
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState<FamilyMembershipSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    readFamilyMembership()
      .then((next) => {
        if (!cancelled) setSummary(next);
      })
      .catch(() => {
        if (!cancelled) setSummary(EXPLORE_MEMBERSHIP);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!summary) return null;

  const through = formatAccessThrough(summary.accessThrough);

  if (summary.state === 'program') {
    return (
      <div className="family-railSupport">
        <h2 className="family-railSupportTitle">Program access</h2>
        <p className="family-railSupportCopy">
          This Family follows a school or pilot program. Academy bundle membership is separate.
        </p>
      </div>
    );
  }

  if (summary.state === 'active') {
    return (
      <div className="family-railSupport">
        <h2 className="family-railSupportTitle">Focus Flame Academy</h2>
        <p className="family-railSupportCopy">
          Active Membership
          {summary.bundleLabel ? ` · ${summary.bundleLabel}` : ''}
          {through ? `. Access through ${through}.` : '.'}
        </p>
        <button type="button" className="family-railSupportBtn" onClick={() => setOpen(true)}>
          Membership details
        </button>
        {summary.claimAvailable ? (
          <a className="family-railSupportLink" href={STORY_BOOKS_CLAIM_PATH}>
            Claim included access
          </a>
        ) : null}
        <FamilyUpgradePricingModal open={open} onClose={() => setOpen(false)} membershipActive />
      </div>
    );
  }

  if (summary.state === 'claim') {
    return (
      <div className="family-railSupport">
        <h2 className="family-railSupportTitle">Claim Your Academy Access</h2>
        <p className="family-railSupportCopy">
          A verified purchase can be added to this Family through the existing activation page.
        </p>
        <a className="family-railSupportBtn" href={STORY_BOOKS_CLAIM_PATH}>
          Claim Your Academy Access
        </a>
      </div>
    );
  }

  if (summary.state === 'expired') {
    return (
      <div className="family-railSupport">
        <h2 className="family-railSupportTitle">Focus Flame Academy</h2>
        <p className="family-railSupportCopy">
          Included access ended{through ? ` on ${through}` : ''}. Renewal is coming soon.
        </p>
        <button type="button" className="family-railSupportBtn" onClick={() => setOpen(true)}>
          See upcoming plans
        </button>
        <FamilyUpgradePricingModal open={open} onClose={() => setOpen(false)} />
      </div>
    );
  }

  return (
    <div className="family-railSupport">
      <h2 className="family-railSupportTitle">Explore Academy Membership</h2>
      <p className="family-railSupportCopy">
        Preview the membership that is coming soon. Nothing is charged from this page.
      </p>
      <button type="button" className="family-railSupportBtn" onClick={() => setOpen(true)}>
        Explore Academy Membership
      </button>
      <FamilyUpgradePricingModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
