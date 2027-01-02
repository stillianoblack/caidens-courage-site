import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import PublicPageSeo from '../components/courage/PublicPageSeo';
import CourageConfirmationExperience from '../components/store/CourageConfirmationExperience';
import { SUPPORT_THANK_YOU_PATH } from '../config/courageRoutes';
import {
  downloadCourageCertificate,
  previewCourageCertificate,
  verifyCourageFundSession,
} from '../lib/courageFundCheckout';
import '../styles/store-2027.css';
import '../styles/courage-fund.css';

export default function SupportThankYouPage() {
  const [params] = useSearchParams();
  const sessionId = params.get('session_id') || '';
  const [status, setStatus] = useState<'loading' | 'verified' | 'unverified'>('loading');
  const [amountCents, setAmountCents] = useState(0);
  const [taxCents, setTaxCents] = useState(0);
  const [amountTotalCents, setAmountTotalCents] = useState(0);
  const [recipientName, setRecipientName] = useState<string | null>(null);
  const [deliveryStatus, setDeliveryStatus] = useState<string | null>(null);
  const [downloadMessage, setDownloadMessage] = useState<string | null>(null);
  const [certificateAvailable, setCertificateAvailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!sessionId) {
        setStatus('unverified');
        return;
      }
      const result = await verifyCourageFundSession(sessionId);
      if (cancelled) return;
      if (result.ok && result.purpose === 'courage_fund_standalone') {
        setAmountCents(result.contributionCents);
        setTaxCents(result.taxCents);
        setAmountTotalCents(result.amountTotalCents);
        const certificate = await previewCourageCertificate(sessionId);
        if (!cancelled && certificate.available) {
          setCertificateAvailable(true);
          setRecipientName(certificate.recipientName);
          setDeliveryStatus(certificate.deliveryStatus);
        }
        setStatus('verified');
        return;
      }
      setStatus('unverified');
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  return (
    <div className="cc-brand-2027 cc-store cc-courage-fund min-h-screen">
      <PublicPageSeo
        title="Caiden's Courage — Courage Begins Within"
        description="Stories, learning experiences and a world of imagination for extraordinary minds and fearless hearts."
        path={SUPPORT_THANK_YOU_PATH}
        noIndex
      />
      <CourageHeader />
      <main className="cc-store__inner cc-confirm-page">
        {status === 'loading' ? <p>Confirming your contribution…</p> : null}
        {status === 'verified' ? (
          <CourageConfirmationExperience
            heading="Thank you for believing in courage."
            thankYou="Thank you for supporting the next chapter of Caiden's Courage."
            contributionCents={amountCents}
            taxCents={taxCents}
            amountTotalCents={amountTotalCents}
            recipientName={recipientName}
            certificateAvailable={certificateAvailable}
            deliveryStatus={deliveryStatus}
            sessionId={sessionId}
            showMerchandise={false}
            downloadMessage={downloadMessage}
            onDownload={() => {
              void downloadCourageCertificate(sessionId).then((ok) => {
                setDownloadMessage(ok ? null : 'The certificate could not be downloaded yet.');
              });
            }}
          />
        ) : null}
        {status === 'unverified' ? (
          <>
            <h1>This contribution cannot be confirmed yet.</h1>
            <p>A contribution is confirmed only after a successful payment.</p>
          </>
        ) : null}
        <p>
          <Link to="/" className="cc-courage-fund-btn">
            Return home
          </Link>
        </p>
      </main>
      <CourageFooter navy />
    </div>
  );
}
