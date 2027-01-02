import React, { useEffect, useState } from 'react';
import { COURAGE_FUND_DISCLOSURE, COURAGE_SUPPORTER_PRODUCT_NAME } from '../../config/courageFund';
import { formatCourageFundAmount } from '../../lib/courageFundAmounts';
import { fetchCourageCertificateBlob } from '../../lib/courageFundCheckout';

type CourageConfirmationExperienceProps = {
  heading: string;
  thankYou: string;
  productTitle?: string | null;
  productAmountCents?: number;
  contributionCents?: number;
  shippingCents?: number;
  taxCents?: number;
  amountTotalCents: number;
  recipientName?: string | null;
  certificateAvailable?: boolean;
  deliveryStatus?: string | null;
  sessionId: string;
  onDownload: () => void;
  downloadMessage?: string | null;
  showMerchandise: boolean;
};

export default function CourageConfirmationExperience({
  heading,
  thankYou,
  productTitle,
  productAmountCents = 0,
  contributionCents = 0,
  shippingCents = 0,
  taxCents = 0,
  amountTotalCents,
  recipientName,
  certificateAvailable = false,
  deliveryStatus,
  sessionId,
  onDownload,
  downloadMessage,
  showMerchandise,
}: CourageConfirmationExperienceProps) {
  const showCertificate = contributionCents > 0;
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!showCertificate || !certificateAvailable || !sessionId) return undefined;
    let active = true;
    let objectUrl: string | null = null;
    void fetchCourageCertificateBlob(sessionId).then((blob) => {
      if (!active || !blob) return;
      objectUrl = URL.createObjectURL(blob);
      setPreviewUrl(objectUrl);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [showCertificate, certificateAvailable, sessionId]);

  return (
    <div className={`cc-confirm-layout${showCertificate ? '' : ' cc-confirm-layout--summary-only'}`}>
      <section className="cc-confirm-summary" aria-labelledby="order-summary-heading">
        <p className="cc-brand-kicker cc-brand-kicker--ink">Order confirmation</p>
        <h1 id="order-summary-heading">{heading}</h1>
        <p>{thankYou}</p>
        <dl className="cc-confirm-lines">
          {showMerchandise && productTitle ? (
            <div>
              <dt>{productTitle}</dt>
              <dd>{formatCourageFundAmount(productAmountCents)}</dd>
            </div>
          ) : null}
          {showCertificate ? (
            <div>
              <dt>{COURAGE_SUPPORTER_PRODUCT_NAME}</dt>
              <dd>{formatCourageFundAmount(contributionCents)}</dd>
            </div>
          ) : null}
          {showMerchandise && shippingCents > 0 ? (
            <div>
              <dt>Shipping</dt>
              <dd>{formatCourageFundAmount(shippingCents)}</dd>
            </div>
          ) : null}
          <div>
            <dt>Tax</dt>
            <dd>{formatCourageFundAmount(taxCents)}</dd>
          </div>
          <div className="cc-confirm-lines__total">
            <dt>Total paid</dt>
            <dd>{formatCourageFundAmount(amountTotalCents)}</dd>
          </div>
        </dl>
        {showMerchandise ? (
          <p>Shipping and fulfillment details will follow through the existing bookstore process.</p>
        ) : null}
        <p>The Focus Engine, LLC</p>
        <p>{COURAGE_FUND_DISCLOSURE}</p>
      </section>

      {showCertificate ? (
        <section className="cc-confirm-certificate" aria-labelledby="certificate-heading">
          <h2 id="certificate-heading">Your Certificate of Appreciation</h2>
          {previewUrl ? (
            <iframe
              className="cc-confirm-certificate__preview"
              title="Certificate of Appreciation preview"
              src={`${previewUrl}#view=Fit`}
            />
          ) : null}
          {recipientName ? <p className="cc-confirm-certificate__name">{recipientName}</p> : null}
          <p>Thank you for believing in extraordinary minds.</p>
          {certificateAvailable ? (
            <button type="button" className="cc-courage-fund-btn" onClick={onDownload}>
              Download Your Certificate
            </button>
          ) : (
            <p>Your Certificate of Appreciation is not available for this payment.</p>
          )}
          {downloadMessage ? <p>{downloadMessage}</p> : null}
          {deliveryStatus === 'sent' ? (
            <p>Your Certificate of Appreciation was sent to your email.</p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
