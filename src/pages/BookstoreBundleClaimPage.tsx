import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FAMILY_PORTAL_PATH } from '../config/courageRoutes';
import { academyClaimSignInPath, academyClaimSignupPath } from '../lib/academySignupReturn';
import { readSignedInFamilyForActivation } from '../lib/academyBundleActivationSession';

type Phase = 'checking' | 'identify' | 'code' | 'ready' | 'claimed' | 'activated' | 'mismatch';

type ReadyInvitation = {
  days: number;
  productKey: string;
};

type RecoveryNotice = 'acknowledged' | 'error' | null;
type RecoveryBundle = 'paperback' | 'hardcover' | '';
type VerificationStep = 'needed' | 'code' | 'verified';

const focusClass = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16284a]';
const buttonClass = `inline-flex min-h-[48px] w-full items-center justify-center rounded-md bg-[#e5c06a] px-5 py-3 text-base font-semibold text-[#16284a] disabled:opacity-60 ${focusClass}`;
const secondaryButtonClass = `inline-flex min-h-[48px] w-full items-center justify-center rounded-md border border-[#16284a] bg-white px-5 py-3 text-base font-semibold text-[#16284a] disabled:opacity-60 ${focusClass}`;
const inputClass = `mt-2 w-full rounded-md border border-[#203864] bg-white px-3 py-3 text-base text-[#16284a] ${focusClass}`;

const IDENTIFY_MESSAGE = 'Choose the bundle you purchased and enter the purchase email. A verification code is sent to that address.';
const PURCHASE_ACK = 'If an eligible purchase matches this request, a verification code is emailed to that purchase email.';
const PURCHASE_ERROR = "We couldn't send a purchase code just now. Try again in a moment.";
const PURCHASE_CODE_FAILURE = 'That code is not valid.';
const FAMILY_SESSION_EXPIRED = 'That family verification expired. Verify the family email again, then activate access.';

function bundleName(productKey: string): string {
  if (productKey === 'courage_adventure_bundle') return "Founder's Reserve";
  if (productKey === 'courage_adventure_paperback_bundle') return 'Paperback Adventure Bundle';
  return 'This bundle';
}

const BookstoreBundleClaimPage: React.FC = () => {
  const [phase, setPhase] = useState<Phase>('checking');
  const [purchaseCode, setPurchaseCode] = useState('');
  const [invitation, setInvitation] = useState<ReadyInvitation | null>(null);
  const [family, setFamily] = useState(readSignedInFamilyForActivation);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryBundle, setRecoveryBundle] = useState<RecoveryBundle>('');
  const [recoveryDate, setRecoveryDate] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState<RecoveryNotice>(null);
  const [recoveryMessage, setRecoveryMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [endsAt, setEndsAt] = useState('');
  const [verificationStep, setVerificationStep] = useState<VerificationStep>('needed');
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationMessage, setVerificationMessage] = useState('');
  const [recoveryVerified, setRecoveryVerified] = useState(false);

  useEffect(() => {
    const refreshFamily = () => setFamily(readSignedInFamilyForActivation());
    window.addEventListener('focus', refreshFamily);
    window.addEventListener('storage', refreshFamily);
    return () => {
      window.removeEventListener('focus', refreshFamily);
      window.removeEventListener('storage', refreshFamily);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/.netlify/functions/academy-bundle-exchange', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (cancelled) return;
        setRecoveryVerified(payload.familyVerified === true);
        if (payload.granted && payload.duplicate) {
          setPhase('claimed');
          return;
        }
        if (!response.ok) {
          setPhase(payload.error === 'already_claimed' ? 'claimed' : 'identify');
          return;
        }
        const days = Number(payload.days);
        if (!Number.isFinite(days) || days <= 0) {
          setPhase('identify');
          return;
        }
        setInvitation({ days, productKey: String(payload.productKey || '') });
        setPhase('ready');
      })
      .catch(() => {
        if (!cancelled) setPhase('identify');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const sendVerification = async () => {
    const signedIn = readSignedInFamilyForActivation();
    if (!signedIn) {
      setFamily(null);
      return;
    }
    setPending(true);
    setVerificationMessage('');
    try {
      const response = await fetch('/.netlify/functions/academy-bundle-verification', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          familyAccessCode: signedIn.familyAccessCode,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (payload.error === 'email_mismatch') {
        setPhase('mismatch');
        return;
      }
      if (payload.error === 'resend_limited') {
        setVerificationMessage('Please wait before requesting another verification code.');
        return;
      }
      if (!response.ok || !payload.sent) {
        setVerificationMessage("We couldn't send a verification code just now. Try again in a moment.");
        return;
      }
      setVerificationCode('');
      setVerificationStep('code');
      setVerificationMessage('Enter the verification code sent to your Family account email.');
    } catch {
      setVerificationMessage("We couldn't send a verification code just now. Try again in a moment.");
    } finally {
      setPending(false);
    }
  };

  const confirmVerification = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    setVerificationMessage('');
    try {
      const response = await fetch('/.netlify/functions/academy-bundle-verification', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm', code: verificationCode }),
      });
      const payload = await response.json().catch(() => ({}));
      if (payload.error === 'expired') {
        setVerificationStep('needed');
        setVerificationCode('');
        setVerificationMessage('That verification code has expired. Request a new code.');
        return;
      }
      if (payload.error === 'attempts_exhausted' || payload.error === 'reused') {
        setVerificationStep('needed');
        setVerificationCode('');
        setVerificationMessage('That verification code is no longer valid. Request a new code.');
        return;
      }
      if (payload.error === 'incorrect') {
        setVerificationMessage('That verification code is incorrect.');
        return;
      }
      if (!response.ok || !payload.verified) {
        setVerificationMessage('That verification code is not valid.');
        return;
      }
      setVerificationCode('');
      setVerificationStep('verified');
      setVerificationMessage('Your Family email is verified. The included days start when you activate access.');
    } catch {
      setVerificationMessage('That verification code is not valid.');
    } finally {
      setPending(false);
    }
  };

  const activate = async () => {
    setPending(true);
    try {
      const response = await fetch('/.netlify/functions/academy-bundle-claim', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const payload = await response.json().catch(() => ({}));
      if (payload.error === 'email_mismatch' || payload.error === 'recovery_session_mismatch') {
        setPhase('mismatch');
        return;
      }
      if (payload.error === 'recovery_session_expired' || (payload.error === 'verification_required' && recoveryVerified)) {
        setRecoveryVerified(false);
        setVerificationStep('needed');
        setVerificationMessage(FAMILY_SESSION_EXPIRED);
        return;
      }
      if (payload.error === 'verification_required') {
        setVerificationStep('needed');
        setVerificationMessage('Verify your Family email before activating access.');
        return;
      }
      if (!response.ok || !payload.granted) {
        setPhase('identify');
        setRecoveryNotice('error');
        setRecoveryMessage("We couldn't activate this access. Confirm the purchase to continue.");
        return;
      }
      setEndsAt(payload.endsAt || '');
      setPhase(payload.duplicate ? 'claimed' : 'activated');
      setInvitation(null);
    } finally {
      setPending(false);
    }
  };

  const recover = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setPending(true);
    try {
      const response = await fetch('/.netlify/functions/academy-bundle-recovery', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          email: recoveryEmail,
          bundle: recoveryBundle,
          ...(recoveryDate ? { purchaseDate: recoveryDate } : {}),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setRecoveryNotice('error');
        setRecoveryMessage(PURCHASE_ERROR);
        return;
      }
      setPurchaseCode('');
      setPhase('code');
      setRecoveryNotice('acknowledged');
      setRecoveryMessage(payload.message || PURCHASE_ACK);
    } catch {
      setRecoveryNotice('error');
      setRecoveryMessage(PURCHASE_ERROR);
    } finally {
      setPending(false);
    }
  };

  const days = invitation?.days;
  const duration = days
    ? `${bundleName(invitation?.productKey || '')} includes ${days} days of Focus Flame Academy. These days start when you activate access.`
    : '';
  const refreshFamilyVerification = async () => {
    try {
      const response = await fetch('/.netlify/functions/academy-bundle-exchange', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const payload = await response.json().catch(() => ({}));
      if (typeof payload.familyVerified !== 'boolean') return recoveryVerified;
      setRecoveryVerified(payload.familyVerified);
      return payload.familyVerified;
    } catch {
      return recoveryVerified;
    }
  };

  const confirmPurchase = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    setRecoveryNotice(null);
    try {
      const response = await fetch('/.netlify/functions/academy-bundle-recovery', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'confirm',
          email: recoveryEmail,
          bundle: recoveryBundle,
          code: purchaseCode,
          ...(recoveryDate ? { purchaseDate: recoveryDate } : {}),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      const days = Number(payload.days);
      if (!response.ok || !payload.ready || !Number.isFinite(days) || days <= 0) {
        setRecoveryNotice('error');
        setRecoveryMessage(PURCHASE_CODE_FAILURE);
        return;
      }
      setPurchaseCode('');
      setInvitation({ days, productKey: String(payload.productKey || '') });
      setPhase('ready');
      setRecoveryNotice(null);
      setRecoveryMessage('');
      const hadFamilySession = recoveryVerified;
      const stillVerified = await refreshFamilyVerification();
      if (hadFamilySession && !stillVerified) {
        setVerificationStep('needed');
        setVerificationMessage(FAMILY_SESSION_EXPIRED);
      }
    } catch {
      setRecoveryNotice('error');
      setRecoveryMessage(PURCHASE_CODE_FAILURE);
    } finally {
      setPending(false);
    }
  };

  let headline = 'Focus Flame Academy';
  let message = 'Checking your invitation.';
  if (phase === 'identify') {
    headline = 'Your Adventure Starts Here';
    message = IDENTIFY_MESSAGE;
  } else if (phase === 'code') {
    headline = 'Enter your purchase code';
    message = PURCHASE_ACK;
  } else if (phase === 'ready') {
    headline = 'Your Adventure Starts Here';
    message = recoveryVerified
      ? 'Your family email is verified. Activate the included access. These days start when you activate.'
      : family
        ? 'Your Family account is signed in. Verify that email, then activate the included access.'
        : 'Create a Family account or sign in with the purchase email. Then return to this page to verify that email and activate access.';
  } else if (phase === 'mismatch') {
    headline = 'Use the purchase email';
    message = 'This invitation can only be added to the family account for the purchase email. Sign in with that email, then return to this page.';
  } else if (phase === 'activated') {
    headline = 'Welcome to Focus Flame Academy';
    message = endsAt
      ? `Your included Academy access is now active. It runs through ${new Date(endsAt).toLocaleDateString()}.`
      : 'Your included Academy access is now active.';
  } else if (phase === 'claimed') {
    headline = 'This access is already active';
    message = 'This Academy access is already on the family account.';
  }

  return (
    <main
      className="min-h-screen bg-white px-4 py-10 text-[#16284a] sm:px-6 sm:py-16"
      style={{ fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif' }}
    >
      <div className="mx-auto max-w-lg">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#16284a]">Caiden's Courage</p>
        <h1 className="mt-3 text-2xl font-semibold leading-snug text-[#16284a] sm:text-3xl">{headline}</h1>
        <p className="mt-4 text-base leading-relaxed text-[#16284a]" role="status">{message}</p>
        {phase === 'ready' && duration ? (
          <p className="mt-3 text-base font-bold leading-relaxed text-[#16284a]">{duration}</p>
        ) : null}
        {phase === 'identify' && recoveryVerified ? (
          <p className="mt-3 text-base font-semibold leading-relaxed text-[#16284a]" role="status">
            Your family email is verified. Choose the bundle and enter the purchase email. The next email is the purchase code.
          </p>
        ) : null}
        {phase === 'ready' && recoveryVerified ? (
          <div className="mt-8 space-y-4">
            {verificationMessage ? (
              <p className="text-base leading-relaxed text-[#16284a]" role="status">{verificationMessage}</p>
            ) : null}
            <button className={buttonClass} type="button" onClick={activate} disabled={pending}>
              {pending ? 'Activating…' : 'Activate My Academy Access'}
            </button>
          </div>
        ) : null}
        {phase === 'ready' && !recoveryVerified && family && verificationStep === 'needed' ? (
          <div className="mt-8 space-y-4">
            {verificationMessage ? (
              <p className="text-base leading-relaxed text-[#16284a]" role="status">{verificationMessage}</p>
            ) : null}
            <button className={buttonClass} type="button" onClick={sendVerification} disabled={pending}>
              Email verification code
            </button>
          </div>
        ) : null}
        {phase === 'ready' && !recoveryVerified && family && verificationStep === 'code' ? (
          <form className="mt-8 space-y-4" onSubmit={confirmVerification}>
            {verificationMessage ? (
              <p className="text-base leading-relaxed text-[#16284a]" role="status">{verificationMessage}</p>
            ) : null}
            <label className="block text-sm font-semibold" htmlFor="academy-verification-code">
              Verification code
              <input
                id="academy-verification-code"
                className={inputClass}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                value={verificationCode}
                onChange={(event) => setVerificationCode(event.target.value)}
                required
              />
            </label>
            <button className={buttonClass} type="submit" disabled={pending}>
              Verify email
            </button>
          </form>
        ) : null}
        {phase === 'ready' && !recoveryVerified && family && verificationStep === 'verified' ? (
          <div className="mt-8 space-y-4">
            {verificationMessage ? (
              <p className="text-base leading-relaxed text-[#16284a]" role="status">{verificationMessage}</p>
            ) : null}
            <button className={buttonClass} type="button" onClick={activate} disabled={pending}>
              Activate My Academy Access
            </button>
          </div>
        ) : null}
        {phase === 'ready' && !recoveryVerified && !family ? (
          <div className="mt-8 flex flex-col gap-3">
            <Link className={buttonClass} to={academyClaimSignupPath()}>Create a Family Account</Link>
            <Link className={secondaryButtonClass} to={academyClaimSignInPath()}>Already Have an Account? Sign In</Link>
          </div>
        ) : null}
        {phase === 'mismatch' ? (
          <p className="mt-8">
            <Link className={secondaryButtonClass} to={academyClaimSignInPath()}>Already Have an Account? Sign In</Link>
          </p>
        ) : null}
        {phase === 'identify' ? (
          <form className="mt-8 space-y-4" onSubmit={recover}>
            {recoveryNotice ? (
              <p className="text-base leading-relaxed text-[#16284a]" role="status">{recoveryMessage}</p>
            ) : null}
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Bundle</legend>
              <label className="flex items-center gap-2 text-base" htmlFor="bundle-recovery-paperback">
                <input
                  id="bundle-recovery-paperback"
                  name="recovery-bundle"
                  className={focusClass}
                  type="radio"
                  value="paperback"
                  checked={recoveryBundle === 'paperback'}
                  onChange={() => setRecoveryBundle('paperback')}
                  required
                />
                Paperback Adventure Bundle
              </label>
              <label className="flex items-center gap-2 text-base" htmlFor="bundle-recovery-hardcover">
                <input
                  id="bundle-recovery-hardcover"
                  name="recovery-bundle"
                  className={focusClass}
                  type="radio"
                  value="hardcover"
                  checked={recoveryBundle === 'hardcover'}
                  onChange={() => setRecoveryBundle('hardcover')}
                  required
                />
                Founder's Reserve
              </label>
            </fieldset>
            <label className="block text-sm font-semibold" htmlFor="bundle-recovery-email">
              Purchase email
              <input
                id="bundle-recovery-email"
                className={inputClass}
                type="email"
                autoComplete="email"
                value={recoveryEmail}
                onChange={(event) => setRecoveryEmail(event.target.value)}
                required
              />
            </label>
            <label className="block text-sm font-semibold" htmlFor="bundle-recovery-date">
              Purchase date
              <input
                id="bundle-recovery-date"
                className={inputClass}
                type="date"
                value={recoveryDate}
                onChange={(event) => setRecoveryDate(event.target.value)}
              />
            </label>
            <p className="text-sm leading-relaxed text-[#16284a]">Add the purchase date if you bought the same bundle more than once.</p>
            <button className={buttonClass} type="submit" disabled={pending || !recoveryBundle}>
              Email purchase code
            </button>
          </form>
        ) : null}
        {phase === 'code' ? (
          <form className="mt-8 space-y-4" onSubmit={confirmPurchase}>
            {recoveryNotice === 'error' ? (
              <p className="text-base leading-relaxed text-[#16284a]" role="status">{recoveryMessage}</p>
            ) : null}
            <label className="block text-sm font-semibold" htmlFor="academy-purchase-code">
              Purchase code
              <input
                id="academy-purchase-code"
                className={inputClass}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                value={purchaseCode}
                onChange={(event) => setPurchaseCode(event.target.value)}
                required
              />
            </label>
            <button className={buttonClass} type="submit" disabled={pending}>
              Continue
            </button>
            <button className={secondaryButtonClass} type="button" onClick={() => { void recover(); }} disabled={pending}>
              Email purchase code
            </button>
          </form>
        ) : null}
        {phase === 'activated' || phase === 'claimed' ? (
          <p className="mt-8">
            <Link className={buttonClass} to={FAMILY_PORTAL_PATH}>Enter Family Portal</Link>
          </p>
        ) : null}
      </div>
    </main>
  );
};

export default BookstoreBundleClaimPage;
