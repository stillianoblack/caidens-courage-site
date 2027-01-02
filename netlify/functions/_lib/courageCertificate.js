const crypto = require('crypto');

const CERTIFICATE_PRODUCT_NAME = 'Courage Supporter — Certificate of Appreciation';
const CERTIFICATE_DELIVERABLE_NAME = 'Certificate of Appreciation';
const { populateHeritageCertificate, TEMPLATE_PATH } = require('./heritageCertificatePdf');
const CERTIFICATE_BUCKET = 'courage-supporter-certificates';
const PAGE_WIDTH = 792;
const PAGE_HEIGHT = 612;

function sanitizeRecipientName(value) {
  const cleaned = String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.slice(0, 80);
}

function createCertificateReference(sessionId, issuedAt = new Date()) {
  const stamp = issuedAt.toISOString().slice(0, 10).replace(/-/g, '');
  const digest = crypto.createHash('sha256').update(String(sessionId || '')).digest('hex').slice(0, 8).toUpperCase();
  return `CC-${stamp}-${digest}`;
}

async function buildCertificatePdf({ recipientName, issuedAt }) {
  const name = sanitizeRecipientName(recipientName) || 'Courage Supporter';
  try {
    return populateHeritageCertificate({ recipientName: name, issuedAt }).pdf;
  } catch (error) {
    const wrapped = new Error('certificate_template_unavailable');
    wrapped.cause = error;
    throw wrapped;
  }
}

function buildCertificateEmail({
  recipientName,
  customerEmail,
  amountCents,
  merchandiseCents = 0,
  merchandiseTitle = null,
  shippingCents = 0,
  taxCents = 0,
  paymentReference,
  certificateReference,
  downloadUrl = null,
}) {
  const name = sanitizeRecipientName(recipientName) || 'Courage Supporter';
  const amount = `$${((Number(amountCents) || 0) / 100).toFixed((Number(amountCents) || 0) % 100 === 0 ? 0 : 2)}`;
  const lines = [
    'Thank you for becoming a Courage Supporter.',
    '',
    'The Focus Engine, LLC',
    `Product: ${CERTIFICATE_PRODUCT_NAME}`,
    `Certificate recipient: ${name}`,
    `Amount: ${amount}`,
  ];
  if (merchandiseCents > 0) {
    lines.push(`Merchandise: ${merchandiseTitle || 'Caiden Vale and the Focus Flame'} $${(merchandiseCents / 100).toFixed(2)}`);
  }
  if (shippingCents > 0) lines.push(`Shipping: $${(shippingCents / 100).toFixed(2)}`);
  if (taxCents > 0) lines.push(`Tax: $${(taxCents / 100).toFixed(2)}`);
  if (paymentReference) lines.push(`Verified payment reference: ${paymentReference}`);
  lines.push(`Certificate reference: ${certificateReference}`);
  lines.push('Your Certificate of Appreciation is a digital download. No physical certificate will be shipped.');
  if (downloadUrl) lines.push(`Download: ${downloadUrl}`);
  lines.push(
    '',
    'This payment is not a tax-deductible charitable contribution and does not provide equity, ownership or financial returns.',
    'The Focus Engine, LLC is a for-profit business.',
    '',
    'Caiden\'s Courage',
  );
  return {
    to: customerEmail,
    subject: 'Your Certificate of Appreciation',
    text: lines.join('\n'),
    html: `<p>${lines.join('<br>')}</p>`,
  };
}

module.exports = {
  CERTIFICATE_PRODUCT_NAME,
  CERTIFICATE_DELIVERABLE_NAME,
  CERTIFICATE_BUCKET,
  PAGE_WIDTH,
  PAGE_HEIGHT,
  TEMPLATE_PATH,
  sanitizeRecipientName,
  createCertificateReference,
  buildCertificatePdf,
  buildCertificateEmail,
};
