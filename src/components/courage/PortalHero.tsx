import React from 'react';
import PortalAccessForm from './PortalAccessForm';
import { getPortalAudienceIdentity, type PortalAudienceTab } from '../../config/portalAudience';
import type { PortalLoginIntent } from '../../config/portalLoginIntent';

const LIBRARY_SRC = '/images/caidenscourage/Heros/caiden_hertiage_livingroom.webp?v=20270101';
const LIBRARY_SRCSET = [
  '/images/caidenscourage/Heros/caiden_hertiage_livingroom_960.webp?v=20270101 960w',
  '/images/caidenscourage/Heros/caiden_hertiage_livingroom_1440.webp?v=20270101 1440w',
  '/images/caidenscourage/Heros/caiden_hertiage_livingroom_1920.webp?v=20270101 1920w',
  `${LIBRARY_SRC} 2800w`,
].join(', ');

type PortalHeroProps = {
  audience: PortalAudienceTab | null;
  accessCode: string;
  parentEmail?: string;
  claimVerificationCode?: string;
  claimVerificationRequired?: boolean;
  parentLastName?: string;
  needsLastNameConfirm?: boolean;
  portalIntent?: PortalLoginIntent;
  rememberDevice?: boolean;
  hasRememberedProgram?: boolean;
  rememberedSession?: import('../../lib/rememberedDeviceSession').RememberedDeviceSession | null;
  error: string | null;
  submitting?: boolean;
  onAccessCodeChange: (value: string) => void;
  onPortalIntentChange?: (intent: PortalLoginIntent) => void;
  onParentEmailChange?: (value: string) => void;
  onClaimVerificationCodeChange?: (value: string) => void;
  onParentLastNameChange?: (value: string) => void;
  onRememberDeviceChange?: (value: boolean) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onUseDifferentCode?: () => void;
};

export default function PortalHero({
  audience,
  accessCode,
  parentEmail,
  claimVerificationCode,
  claimVerificationRequired,
  parentLastName,
  needsLastNameConfirm,
  portalIntent,
  rememberDevice,
  hasRememberedProgram,
  rememberedSession,
  error,
  submitting = false,
  onAccessCodeChange,
  onPortalIntentChange,
  onParentEmailChange,
  onClaimVerificationCodeChange,
  onParentLastNameChange,
  onRememberDeviceChange,
  onSubmit,
  onUseDifferentCode,
}: PortalHeroProps) {
  const identity = getPortalAudienceIdentity(audience);

  return (
    <section
      id="portal-hero"
      data-section="header"
      className="cc-section-hero cc-section-hero--courage cc-portal-hero cc-portal-hero--gateway cc-portal-hero--fullscreen relative flex flex-1 flex-col overflow-hidden text-left"
    >
      <div className="cc-portal-b4Pass pointer-events-none absolute" aria-hidden="true">
        <img src="/images/B-4FlightGame/Idle/Idle@2x-transparent.png" alt="" width="108" height="61" />
      </div>

      <div className="cc-portal-hero-inner relative z-10 flex w-full flex-1 flex-col">
        <div className="cc-portal-guide-stage w-full">
          <div className="cc-portal-hero-copy min-w-0">
            <p className="cc-brand-kicker cc-brand-kicker--ink">Focus Flame Academy</p>
            <h1 className="cc-section-hero-title">
              Choose your guide.
            </h1>
            <p className="cc-portal-hero-atmosphere">Your adventure begins here.</p>
          </div>

          <div className="cc-portal-hero-access w-full min-w-0">
            <PortalAccessForm
              id="portal-access-code"
              variant="hero"
              cardAudienceLabel={identity.cardAudienceLabel}
              accessCode={accessCode}
              parentEmail={parentEmail}
              claimVerificationCode={claimVerificationCode}
              claimVerificationRequired={claimVerificationRequired}
              parentLastName={parentLastName}
              needsLastNameConfirm={needsLastNameConfirm}
              portalIntent={portalIntent}
              rememberDevice={rememberDevice}
              hasRememberedProgram={hasRememberedProgram}
              rememberedSession={rememberedSession}
              error={error}
              submitting={submitting}
              onAccessCodeChange={onAccessCodeChange}
              onPortalIntentChange={onPortalIntentChange}
              onParentEmailChange={onParentEmailChange}
              onClaimVerificationCodeChange={onClaimVerificationCodeChange}
              onParentLastNameChange={onParentLastNameChange}
              onRememberDeviceChange={onRememberDeviceChange}
              onSubmit={onSubmit}
              onUseDifferentCode={onUseDifferentCode}
            />
          </div>
        </div>
      </div>

      <figure className="cc-portal-library">
        <img
          src={LIBRARY_SRC}
          srcSet={LIBRARY_SRCSET}
          sizes="(min-width: 768px) 180vh, 125vw"
          alt="Illustrated Caiden reading in a leather armchair in a heritage library"
          width={2800}
          height={1600}
          decoding="async"
        />
      </figure>
    </section>
  );
}
