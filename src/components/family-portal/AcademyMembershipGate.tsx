import React, { useEffect, useState } from 'react';
import { readActivePortalRole } from '../../config/portalContext';
import { readFamilyPortalSession } from '../../config/familyPortalAccess';
import { campCompatibilityHeaders } from '../../lib/campChildSessionApi';
import { familyCompatibilityHeaders } from '../../lib/familyPortalChildrenApi';
import { readStudentPinSession } from '../../lib/studentPinSession';

type MembershipDecision = {
  enforced?: boolean;
  allowed?: boolean;
  reason?: string;
  progressRetained?: boolean;
  audience?: 'family' | 'student' | 'program';
};

type AcademyMembershipGateProps = {
  programCode?: string;
  children: React.ReactNode;
};

function membershipRequest(): RequestInit {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    if (readFamilyPortalSession() && readActivePortalRole() === 'family') {
      Object.assign(headers, familyCompatibilityHeaders());
    } else if (readActivePortalRole() === 'facilitator') {
      Object.assign(headers, campCompatibilityHeaders());
    }
  } catch {
    /* A student play cookie is sent with the request when no portal credential is stored. */
  }
  return {
    method: 'POST',
    credentials: 'include',
    headers,
    body: '{}',
  };
}

function FamilyMembershipClosed({ expired }: { expired: boolean }) {
  return (
    <section className="mx-auto max-w-xl rounded-2xl border-2 border-[#E5C06A] bg-white p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold text-navy-500">
        {expired ? 'Academy access has ended' : 'Academy membership is coming soon'}
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-navy-600">
        {expired
          ? 'Your included Academy days have ended. Your family profile and learning progress stay saved.'
          : 'Premium Academy activities are not included with this family account yet. Your family profile and learning progress stay saved.'}
        {' '}
        Membership is coming soon, and nothing is charged from this page.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <p className="rounded-xl border border-[#E5C06A] px-4 py-3 text-sm font-semibold text-navy-600">
          $12.99/month
          <span className="mt-1 block font-normal">Coming soon</span>
        </p>
        <p className="rounded-xl border border-[#E5C06A] px-4 py-3 text-sm font-semibold text-navy-600">
          $129/year
          <span className="mt-1 block font-normal">Coming soon</span>
        </p>
      </div>
    </section>
  );
}

function ActivityClosed() {
  return (
    <section className="mx-auto max-w-xl rounded-2xl border-2 border-[#E5C06A] bg-white p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold text-navy-500">This activity is not available</h2>
      <p className="mt-3 text-sm leading-relaxed text-navy-600">
        Your progress stays saved. Ask a parent or program leader if you need Academy access.
      </p>
    </section>
  );
}

function AccessUnconfirmed({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="mx-auto max-w-xl rounded-2xl border-2 border-[#E5C06A] bg-white p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold text-navy-500">Academy access could not be confirmed</h2>
      <p className="mt-3 text-sm leading-relaxed text-navy-600">
        Your progress stays saved. Try again in a moment.
      </p>
      <button
        type="button"
        className="mt-4 rounded-xl bg-navy-500 px-4 py-2 text-sm font-semibold text-white"
        onClick={onRetry}
      >
        Retry
      </button>
    </section>
  );
}

function decidedMembership(payload: MembershipDecision | null, status: number): MembershipDecision | null {
  if (status === 401 || status === 403) {
    return {
      allowed: false,
      enforced: true,
      reason: payload?.reason || 'membership_unavailable',
      progressRetained: true,
      audience: payload?.audience,
    };
  }
  if (!payload || status !== 200) return null;
  if (payload.enforced === true && payload.allowed === false) return payload;
  if (payload.allowed === true || payload.enforced === false) return payload;
  return null;
}

export default function AcademyMembershipGate({ children }: AcademyMembershipGateProps) {
  const [decision, setDecision] = useState<MembershipDecision | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    fetch('/.netlify/functions/academy-membership-status', membershipRequest())
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (cancelled) return;
        const next = decidedMembership(payload, response.status);
        if (!next) {
          setPhase('unavailable');
          return;
        }
        setDecision(next);
        setPhase('ready');
      })
      .catch(() => {
        if (!cancelled) setPhase('unavailable');
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (phase === 'loading') {
    return (
      <p className="mx-auto max-w-xl p-5 text-sm text-navy-600" role="status">
        Checking Academy access
      </p>
    );
  }
  if (phase === 'unavailable' || !decision) {
    return <AccessUnconfirmed onRetry={() => setAttempt((value) => value + 1)} />;
  }
  if (decision.enforced === true && decision.allowed === false) {
    const studentSession = readStudentPinSession();
    const familyAccount = decision.audience === 'family'
      || (decision.audience == null && readActivePortalRole() === 'family' && !studentSession);
    if (!familyAccount) return <ActivityClosed />;
    return (
      <FamilyMembershipClosed
        expired={decision.reason === 'membership_expired' || decision.reason === 'complimentary_transition_ended'}
      />
    );
  }
  return <>{children}</>;
}
