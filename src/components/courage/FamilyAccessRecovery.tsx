import React, { useEffect, useRef, useState } from 'react';
import type { ActivePilotProgram } from '../../types/pilotProgram';
import { continueVerifiedFamily } from '../../lib/familyRecoveryContinuation';

type FamilyAccessRecoveryProps = {
  onClose: () => void;
};

type RecoveryPhase = 'request' | 'confirm' | 'verified';

const REQUEST_MESSAGE = 'If a family account matches, a verification code is on its way to that email. It expires in 10 minutes and works once.';
const VERIFIED_MESSAGE = 'Your family email is verified. Continue to activate the Academy access included with your purchase. The next email is the purchase code.';
const NETWORK_MESSAGE = 'We could not finish that request. Try again in a moment.';

export default function FamilyAccessRecovery({ onClose }: FamilyAccessRecoveryProps) {
  const [familyName, setFamilyName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [phase, setPhase] = useState<RecoveryPhase>('request');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [deliveryFailed, setDeliveryFailed] = useState(false);
  const [continueError, setContinueError] = useState('');
  const statusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/.netlify/functions/family-access-recovery', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'session' }),
    })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!cancelled && response.ok && body?.status === 'verified') {
          setPhase('verified');
          setMessage(typeof body.message === 'string' ? body.message : VERIFIED_MESSAGE);
          setDeliveryFailed(false);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (phase === 'verified') statusRef.current?.focus();
  }, [phase]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setDeliveryFailed(false);
    setMessage(phase === 'confirm' ? 'Checking that code.' : 'Sending the verification code.');
    try {
      const response = await fetch('/.netlify/functions/family-access-recovery', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: phase === 'confirm' ? 'confirm' : 'request',
          familyName,
          email,
          ...(phase === 'confirm' ? { code } : {}),
        }),
      });
      const body = await response.json().catch(() => null);
      const text = body && typeof body.message === 'string' ? body.message : '';
      const status = body && typeof body.status === 'string' ? body.status : '';
      if (!response.ok || !text || !status) {
        setDeliveryFailed(true);
        setMessage(NETWORK_MESSAGE);
        return;
      }
      setMessage(text);
      if (status === 'delivery_failed') {
        setDeliveryFailed(true);
        return;
      }
      setDeliveryFailed(false);
      if (status === 'accepted' && phase === 'request') setPhase('confirm');
      if (status === 'verified') setPhase('verified');
    } catch {
      setDeliveryFailed(true);
      setMessage(NETWORK_MESSAGE);
    } finally {
      setLoading(false);
    }
  };

  const continueToActivation = async () => {
    setLoading(true);
    setContinueError('');
    try {
      const response = await fetch('/.netlify/functions/family-access-recovery', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'continue' }),
      });
      const body = await response.json().catch(() => null);
      const program = body?.program as ActivePilotProgram | undefined;
      if (!response.ok || body?.status !== 'verified' || body?.role !== 'family' || !program?.familyAccessCode) {
        setContinueError('That family verification expired. Request a new code.');
        if (body?.status === 'absent') setPhase('request');
        return;
      }
      const destination = continueVerifiedFamily(program);
      if (destination.includes('?') || destination.includes('code=')) {
        setContinueError('We could not open the Family Portal. Try again.');
        return;
      }
      window.location.assign(destination);
    } catch {
      setContinueError('We could not open the Family Portal. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const loadingLabel = phase === 'confirm' ? 'Verifying your code…' : 'Sending the verification code…';

  return (
    <div className="portal-recovery">
      <div className="portal-recoveryHead">
        <h3 className="portal-recoveryTitle">Find your family access</h3>
        <button type="button" className="portal-recoveryClose" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      {phase === 'verified' ? (
        <div
          className="portal-recoveryStatus"
          role="status"
          aria-live="polite"
          tabIndex={-1}
          ref={statusRef}
        >
          <h4 className="portal-recoveryStatusTitle">Family email verified</h4>
          <p>{message || VERIFIED_MESSAGE}</p>
          <button
            type="button"
            className="portal-recoveryContinueBtn"
            onClick={() => void continueToActivation()}
            disabled={loading}
          >
            {loading ? 'Opening your Family Portal…' : 'Continue to activation'}
          </button>
          {continueError ? <p role="alert">{continueError}</p> : null}
          <p className="portal-recoveryNote">
            This opens your Family Portal on this browser, then the purchase step. The purchase code is the next email.
            The Family access code is not sent again.
          </p>
        </div>
      ) : (
        <form className="portal-recoveryForm" onSubmit={(event) => void submit(event)} aria-busy={loading}>
          <label className="portal-recoveryField">
            <span>Family name</span>
            <input
              type="text"
              value={familyName}
              onChange={(event) => setFamilyName(event.target.value)}
              autoComplete="organization"
              required
              disabled={loading}
            />
          </label>
          <label className="portal-recoveryField">
            <span>Parent email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
              disabled={loading}
            />
          </label>
          {phase === 'confirm' ? (
            <label className="portal-recoveryField">
              <span>Verification code</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                required
                disabled={loading}
              />
            </label>
          ) : null}
          <button type="submit" className="portal-recoverySubmit" disabled={loading}>
            {loading ? loadingLabel : phase === 'confirm' ? 'Verify code' : 'Email a verification code'}
          </button>
          <div className="portal-recoveryStatus" role={deliveryFailed && !loading ? 'alert' : 'status'} aria-live="polite">
            {loading ? <p>{loadingLabel}</p> : null}
            {!loading && message ? <p>{message}</p> : null}
          </div>
        </form>
      )}

      {phase !== 'verified' ? (
        <p className="portal-recoveryNote">
          Use the family name from signup. Access codes are not accepted in the family name field.
          The verification code arrives by email and is entered here. After it is verified, continue on this page.
          {phase === 'request' ? ` ${REQUEST_MESSAGE}` : ''}
        </p>
      ) : null}
    </div>
  );
}
