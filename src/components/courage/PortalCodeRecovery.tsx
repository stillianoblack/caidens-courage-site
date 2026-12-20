import React, { useState } from 'react';
import { applyProgramPortalUnlock } from '../../config/portalContext';
import { resolveFamilyKidDefaultLandingPath } from '../../lib/familyKidLanding';
import { facilitatorReturnSessionPath } from '../../lib/kidPlayReturnSessionRoute';
import { activateIndependentFamilyPortalSession } from '../../lib/independentFamilyPortalSignup';
import { activateSecureFacilitatorSession } from '../../lib/facilitatorSessionClient';
import { fetchPortalProgramAccess } from '../../lib/portalProgramAccessApi';
import { writeLastPilotProgram } from '../../config/lastPilotProgram';
import type { ActivePilotProgram } from '../../types/pilotProgram';
import { isIndependentFamilyProgram } from '../../lib/independentFamilyProgram';
import {
  confirmPilotProgramRecovery,
  PORTAL_RECOVERY_CODE_FAILURE,
  PORTAL_RECOVERY_REQUEST_MESSAGE,
  requestPilotProgramRecovery,
} from '../../lib/pilotProgramService';
import { replaceWithPortalRoute } from '../../lib/portalHardNavigation';
import { useCopyToast } from '../shared/useCopyToast';

type PortalCodeRecoveryProps = {
  onClose: () => void;
};

type RecoveryPhase = 'request' | 'confirm' | 'verified';

export default function PortalCodeRecovery({ onClose }: PortalCodeRecoveryProps) {
  const { copyWithToast, toast } = useCopyToast();
  const [programName, setProgramName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [phase, setPhase] = useState<RecoveryPhase>('request');
  const [message, setMessage] = useState('');
  const [program, setProgram] = useState<ActivePilotProgram | null>(null);
  const [matchedName, setMatchedName] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setMessage('');

    if (phase === 'confirm') {
      const match = await confirmPilotProgramRecovery(programName, adminEmail, code);
      setLoading(false);
      if (!match) {
        setMessage(PORTAL_RECOVERY_CODE_FAILURE);
        return;
      }
      setMatchedName(match.program_name);
      setProgram(match.program);
      setPhase('verified');
      return;
    }

    const requested = await requestPilotProgramRecovery(programName, adminEmail);
    setLoading(false);
    setMessage(requested.message || PORTAL_RECOVERY_REQUEST_MESSAGE);
    if (requested.accepted) setPhase('confirm');
  };

  const isIndependentFamily = isIndependentFamilyProgram(program);

  const continueAsFamily = () => {
    if (!program) return;
    if (isIndependentFamily) {
      activateIndependentFamilyPortalSession({
        program,
        parentEmail: adminEmail.trim(),
        accessCode: program.familyAccessCode,
      });
    } else {
      applyProgramPortalUnlock(program, 'family', program.familyAccessCode);
      writeLastPilotProgram(program, 'family', adminEmail.trim(), program.familyAccessCode);
    }
    replaceWithPortalRoute(resolveFamilyKidDefaultLandingPath());
  };

  return (
    <div className="portal-recovery">
      {toast}
      <div className="portal-recoveryHead">
        <h3 className="portal-recoveryTitle">Find your access codes</h3>
        <button type="button" className="portal-recoveryClose" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      {phase !== 'verified' ? (
        <form className="portal-recoveryForm" onSubmit={(event) => void handleSubmit(event)}>
          <label className="portal-recoveryField">
            <span>Organization / Program Name</span>
            <input
              type="text"
              value={programName}
              onChange={(event) => setProgramName(event.target.value)}
              required
              disabled={phase === 'confirm'}
            />
          </label>
          <label className="portal-recoveryField">
            <span>{isIndependentFamily ? 'Parent / Guardian Email' : 'Admin Email'}</span>
            <input
              type="email"
              value={adminEmail}
              onChange={(event) => setAdminEmail(event.target.value)}
              required
              disabled={phase === 'confirm'}
            />
          </label>
          {phase === 'confirm' ? (
            <label className="portal-recoveryField">
              <span>Verification Code</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                required
              />
            </label>
          ) : null}
          <button type="submit" className="portal-recoverySubmit" disabled={loading}>
            {loading ? 'Sending…' : phase === 'confirm' ? 'Verify Code' : 'Send Verification Code'}
          </button>
        </form>
      ) : null}

      {message ? (
        <p className="portal-recoveryNote" role="status">
          {message}
        </p>
      ) : null}

      {program && matchedName ? (
        <div className="portal-recoveryResult">
          <p className="portal-recoveryProgram">{matchedName}</p>

          <div className="portal-recoveryCodeRow">
            <span className="portal-recoveryLabel">Program Code</span>
            <span className="portal-recoveryCodeValue">{program.programCode}</span>
            <button
              type="button"
              className="portal-recoveryCopyBtn"
              onClick={() => void copyWithToast(program.programCode)}
            >
              Copy
            </button>
          </div>
          {isIndependentFamily ? null : (
            <div className="portal-recoveryCodeRow">
              <span className="portal-recoveryLabel">Facilitator Code</span>
              <span className="portal-recoveryCodeValue">{program.facilitatorAccessCode}</span>
              <button
                type="button"
                className="portal-recoveryCopyBtn"
                onClick={() => void copyWithToast(program.facilitatorAccessCode!)}
              >
                Copy
              </button>
            </div>
          )}
          <div className="portal-recoveryCodeRow">
            <span className="portal-recoveryLabel">Family Code</span>
            <span className="portal-recoveryCodeValue">{program.familyAccessCode}</span>
            <button
              type="button"
              className="portal-recoveryCopyBtn"
              onClick={() => void copyWithToast(program.familyAccessCode)}
            >
              Copy
            </button>
          </div>

          <p className="portal-recoveryNote">
            Copy your codes or continue into your portal.
          </p>

          <div className="portal-recoveryActions">
            {isIndependentFamily ? (
              <button type="button" className="portal-recoveryContinueBtn" onClick={continueAsFamily}>
                Continue as Family
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="portal-recoveryContinueBtn"
                  onClick={() => {
                    void (async () => {
                      if (!program?.facilitatorAccessCode) return;
                      const access = await fetchPortalProgramAccess({
                        accessCode: program.facilitatorAccessCode,
                        intent: 'facilitator',
                        credential: adminEmail.trim(),
                      });
                      if (access.status !== 'found' || access.role !== 'facilitator') {
                        setMessage('We could not open the facilitator portal. Try again.');
                        return;
                      }
                      activateSecureFacilitatorSession(access.program);
                      writeLastPilotProgram(
                        access.program,
                        'facilitator',
                        adminEmail.trim(),
                        program.facilitatorAccessCode,
                      );
                      replaceWithPortalRoute(facilitatorReturnSessionPath());
                    })();
                  }}
                >
                  Continue as Facilitator
                </button>
                <button type="button" className="portal-recoveryContinueBtn" onClick={continueAsFamily}>
                  Continue as Family
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
