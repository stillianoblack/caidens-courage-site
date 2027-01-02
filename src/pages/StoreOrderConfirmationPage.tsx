import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import PublicPageSeo from '../components/courage/PublicPageSeo';
import CourageConfirmationExperience from '../components/store/CourageConfirmationExperience';
import CourageFundInvite from '../components/store/CourageFundInvite';
import { STORE_ORDER_CONFIRMATION_PATH, STORE_PATH } from '../config/courageRoutes';
import {
  downloadCourageCertificate,
  previewCourageCertificate,
  verifyCourageFundSession,
} from '../lib/courageFundCheckout';
import '../styles/store-2027.css';
import '../styles/courage-fund.css';

export default function StoreOrderConfirmationPage() {
  const [params] = useSearchParams();
  const sessionId = params.get('session_id') || '';
  const [status, setStatus] = useState<'loading' | 'verified' | 'unverified'>('loading');
  const [details, setDetails] = useState({
    productTitle: '',
    productAmountCents: 0,
    contributionCents: 0,
    shippingCents: 0,
    taxCents: 0,
    amountTotalCents: 0,
  });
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
      if (result.ok && result.purpose === 'courage_fund_combined') {
        setDetails({
          productTitle: result.productTitle || 'Caiden Vale and the Focus Flame',
          productAmountCents: result.productAmountCents,
          contributionCents: result.contributionCents,
          shippingCents: result.shippingCents,
          taxCents: result.taxCents,
          amountTotalCents: result.amountTotalCents,
        });
        if (result.contributionCents > 0) {
          const certificate = await previewCourageCertificate(sessionId);
          if (!cancelled && certificate.available) {
            setCertificateAvailable(true);
            setRecipientName(certificate.recipientName);
            setDeliveryStatus(certificate.deliveryStatus);
          }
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
        path={STORE_ORDER_CONFIRMATION_PATH}
        noIndex
      />
      <CourageHeader />
      <main className="cc-store__inner cc-confirm-page">
        {status === 'loading' ? <p>Confirming your order…</p> : null}
        {status === 'verified' ? (
          <>
            <CourageConfirmationExperience
              heading="Thank you for your order."
              thankYou="Your order is confirmed."
              productTitle={details.productTitle}
              productAmountCents={details.productAmountCents}
              contributionCents={details.contributionCents}
              shippingCents={details.shippingCents}
              taxCents={details.taxCents}
              amountTotalCents={details.amountTotalCents}
              recipientName={recipientName}
              certificateAvailable={certificateAvailable}
              deliveryStatus={deliveryStatus}
              sessionId={sessionId}
              showMerchandise
              downloadMessage={downloadMessage}
              onDownload={() => {
                void downloadCourageCertificate(sessionId).then((ok) => {
                  setDownloadMessage(ok ? null : 'The certificate could not be downloaded yet.');
                });
              }}
            />
            {details.contributionCents === 0 ? <CourageFundInvite /> : null}
          </>
        ) : null}
        {status === 'unverified' ? (
          <>
            <h1>This order cannot be confirmed yet.</h1>
            <p>Order confirmation appears only after a successful payment.</p>
          </>
        ) : null}
        <p>
          <Link to={STORE_PATH} className="cc-brand-link">
            Back to the store
          </Link>
        </p>
      </main>
      <CourageFooter navy />
    </div>
  );
}
