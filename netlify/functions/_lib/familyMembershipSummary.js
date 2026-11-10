const { bundleDurationDays } = require('./academyMembership');
const { recoveredClaimLocked } = require('./activationPreviewGuard');

const PROPOSED_MONTHLY_CENTS = 1299;
const PROPOSED_ANNUAL_CENTS = 12900;

function proposedAnnualSavingsCents(
  monthlyCents = PROPOSED_MONTHLY_CENTS,
  annualCents = PROPOSED_ANNUAL_CENTS,
) {
  return monthlyCents * 12 - annualCents;
}

function bundleBenefitLabel(productKey) {
  if (productKey === 'courage_adventure_paperback_bundle') return 'Paperback Adventure Bundle';
  if (productKey === 'courage_adventure_bundle') return "Founder's Reserve";
  return 'Academy access';
}

function endTime(value) {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

function isOpenBundle(entitlement, now) {
  if (entitlement.status !== 'active') return false;
  if (entitlement.kind !== 'bundle_included' && entitlement.kind !== 'subscription') return false;
  const ends = endTime(entitlement.endsAt);
  return ends !== null && ends > now.getTime();
}

function latestEntitlement(entitlements) {
  return entitlements.reduce((latest, entitlement) => {
    if (!latest) return entitlement;
    return endTime(entitlement.endsAt) > endTime(latest.endsAt) ? entitlement : latest;
  }, null);
}

function claimIsEligible(claim, order, env, now) {
  if (!claim || claim.activatedAt) return false;
  if (!claim.purchaseVerifiedAt) return false;
  if (recoveredClaimLocked(claim, env)) return false;
  const deadline = endTime(claim.claimDeadlineAt);
  if (deadline === null || deadline <= now.getTime()) return false;
  const days = bundleDurationDays(claim.productKey);
  if (!days || Number(claim.durationDays) !== days) return false;
  return Boolean(order && order.status === 'paid' && order.productKey === claim.productKey);
}

function summarizeFamilyMembership({
  programType = null,
  entitlements = [],
  claims = [],
  orders = [],
  env = {},
  now = new Date(),
} = {}) {
  const normalized = String(programType || '').trim().toLowerCase().replace(/\s+/g, '_');
  const independent = normalized === 'independent_family' || normalized === 'independent family';
  if (!independent) {
    return {
      state: 'program',
      bundleLabel: null,
      accessThrough: null,
      claimAvailable: false,
    };
  }

  const ordersBySession = new Map(orders.map((order) => [order.checkoutSessionId, order]));
  const claimAvailable = claims.some((claim) =>
    claimIsEligible(claim, ordersBySession.get(claim.checkoutSessionId), env, now),
  );
  const active = entitlements.filter((entitlement) => isOpenBundle(entitlement, now));
  if (active.length) {
    const current = latestEntitlement(active);
    return {
      state: 'active',
      bundleLabel: bundleBenefitLabel(current.productKey),
      accessThrough: new Date(current.endsAt).toISOString(),
      claimAvailable,
    };
  }

  if (claimAvailable) {
    return {
      state: 'claim',
      bundleLabel: null,
      accessThrough: null,
      claimAvailable: true,
    };
  }

  const ended = entitlements.filter((entitlement) => endTime(entitlement.endsAt) !== null);
  if (ended.length) {
    const current = latestEntitlement(ended);
    return {
      state: 'expired',
      bundleLabel: bundleBenefitLabel(current.productKey),
      accessThrough: new Date(current.endsAt).toISOString(),
      claimAvailable: false,
    };
  }

  return {
    state: 'explore',
    bundleLabel: null,
    accessThrough: null,
    claimAvailable: false,
  };
}

module.exports = {
  PROPOSED_MONTHLY_CENTS,
  PROPOSED_ANNUAL_CENTS,
  proposedAnnualSavingsCents,
  bundleBenefitLabel,
  summarizeFamilyMembership,
};
