const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const { buildWelcomeEmail } = require('./welcomeEmailBuilder');

async function sendResendEmail(payload) {
  const apiKey = process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim();
  if (!apiKey) {
    return { success: false, error: 'RESEND_API_KEY is not configured.' };
  }

  const from =
    (payload.from && payload.from.trim()) ||
    (process.env.RESEND_FROM_EMAIL && process.env.RESEND_FROM_EMAIL.trim()) ||
    "Caiden's Courage <hello@caidenscourage.com>";

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(payload.idempotencyKey ? { 'Idempotency-Key': payload.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        ...(Array.isArray(payload.attachments) && payload.attachments.length
          ? { attachments: payload.attachments }
          : {}),
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { success: false, error: data.message || `Resend failed with ${response.status}.` };
    }
    return { success: true, providerMessageId: data.id || null };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Resend delivery failed.' };
  }
}

function sendWelcomeEmail(payload) {
  const built =
    payload.html && (payload.body || payload.text)
      ? {
          success: true,
          subject: payload.subject,
          html: payload.html,
          text: payload.body || payload.text,
        }
      : buildWelcomeEmail(payload);
  if (!built.success) {
    return Promise.resolve({ success: false, error: built.error });
  }
  return sendResendEmail({
    to: payload.recipientEmail || payload.to,
    subject: payload.subject || built.subject,
    html: payload.html || built.html,
    text: payload.body || payload.text || built.text,
  });
}

function sendAccessCodeEmail(payload) {
  return sendResendEmail(payload);
}

function sendPinResetEmail(payload) {
  return sendResendEmail(payload);
}

function sendCertificateEmail(payload) {
  return sendResendEmail(payload);
}

function sendMissionCompletedEmail(payload) {
  return sendResendEmail(payload);
}

function sendInactiveReminderEmail(payload) {
  return sendResendEmail(payload);
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function brandedShell(title, body) {
  return `
    <div style="margin:0;padding:28px;background:#07101f;font-family:Inter,Arial,sans-serif;color:#f8fafc;">
      <div style="max-width:620px;margin:0 auto;border:1px solid rgba(229,192,106,.28);border-radius:18px;background:#0f1b2d;overflow:hidden;">
        <div style="padding:24px 28px;border-bottom:1px solid rgba(229,192,106,.22);">
          <div style="font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#e5c06a;">Caiden's Courage</div>
          <h1 style="margin:8px 0 0;font-size:28px;line-height:1.15;color:#ffffff;">${escapeHtml(title)}</h1>
        </div>
        <div style="padding:26px 28px;font-size:16px;line-height:1.65;color:#dbeafe;">${body}</div>
      </div>
    </div>
  `;
}

function resendConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim());
}

function bookstoreRecoveryEmailHtml(downloadPageUrl) {
  const href = escapeHtml(downloadPageUrl);
  return brandedShell(
    'Your download link',
    `
      <p style="margin:0 0 18px;">Use this one-time link to open your digital edition download page. It expires in 30 minutes and works once.</p>
      <p style="margin:0 0 20px;"><a href="${href}" style="display:inline-block;padding:12px 18px;border-radius:999px;background:#e5c06a;color:#10213d;text-decoration:none;font-weight:700;">Open download page</a></p>
      <p style="margin:0;color:#a7b4cc;">This email does not include the book file. When you need the book again, request a new link from My Books.</p>
    `,
  );
}

function invitationBundleName(productTitle) {
  const value = String(productTitle || '');
  if (value === 'courage_adventure_paperback_bundle' || /paperback/i.test(value)) return 'Paperback Adventure Bundle';
  if (
    value === 'courage_adventure_bundle'
    || /founder|hardcover|signature reserve/i.test(value)
  ) return "Founder's Reserve";
  return value || 'your bundle';
}

function academyClaimEmailHtml({ claimUrl, days, productTitle }) {
  const href = escapeHtml(claimUrl);
  const bundle = escapeHtml(invitationBundleName(productTitle));
  const accessDays = escapeHtml(String(days));
  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background:#ffffff;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
            <tr>
              <td style="padding:0 0 8px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#16284a;">Caiden's Courage</td>
            </tr>
            <tr>
              <td style="padding:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:28px;line-height:1.3;font-weight:600;color:#16284a;">Your adventure starts here.</td>
            </tr>
            <tr>
              <td style="padding:0 0 16px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#16284a;">Your purchase includes the ${bundle} with ${accessDays} days of Focus Flame Academy.</td>
            </tr>
            <tr>
              <td style="padding:0 0 28px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#16284a;">Included access begins when you activate it. No paid subscription is created.</td>
            </tr>
            <tr>
              <td style="padding:0 0 28px;">
                <a href="${href}" style="display:inline-block;padding:14px 22px;border-radius:6px;background:#e5c06a;color:#16284a;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;line-height:1.2;text-decoration:none;">Activate Academy access</a>
              </td>
            </tr>
            <tr>
              <td style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#16284a;">On that page, choose this bundle and enter the purchase email. We'll send a code that expires in 10 minutes and works once.</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function academyClaimEmailText({ claimUrl, days, productTitle }) {
  const bundle = invitationBundleName(productTitle);
  return [
    'Your adventure starts here.',
    '',
    `Your purchase includes the ${bundle} with ${days} days of Focus Flame Academy.`,
    '',
    'Included access begins when you activate it. No paid subscription is created.',
    '',
    `Activate Academy access: ${claimUrl}`,
    '',
    'On that page, choose this bundle and enter the purchase email. We will send a code that expires in 10 minutes and works once.',
  ].join('\n');
}

function academyPurchaseCodeEmailHtml({ code, days, productTitle }) {
  const bundle = escapeHtml(invitationBundleName(productTitle));
  const accessDays = escapeHtml(String(days));
  const verificationCode = escapeHtml(String(code || ''));
  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background:#ffffff;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
            <tr>
              <td style="padding:0 0 8px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#16284a;">Caiden's Courage</td>
            </tr>
            <tr>
              <td style="padding:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:28px;line-height:1.3;font-weight:600;color:#16284a;">Your purchase code</td>
            </tr>
            <tr>
              <td style="padding:0 0 16px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#16284a;">Enter this code for the ${bundle} with ${accessDays} days of Focus Flame Academy.</td>
            </tr>
            <tr>
              <td style="padding:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:32px;line-height:1.2;font-weight:700;letter-spacing:0.18em;color:#16284a;">${verificationCode}</td>
            </tr>
            <tr>
              <td style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#16284a;">This code expires in 10 minutes and works once. Included access begins when you activate it. No paid subscription is created.</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function academyPurchaseCodeEmailText({ code, days, productTitle }) {
  const bundle = invitationBundleName(productTitle);
  return [
    'Your purchase code',
    '',
    `Enter this code for the ${bundle} with ${days} days of Focus Flame Academy.`,
    '',
    String(code || ''),
    '',
    'This code expires in 10 minutes and works once. Included access begins when you activate it. No paid subscription is created.',
  ].join('\n');
}

function sendAcademyClaimEmail(payload) {
  return sendResendEmail({
    to: payload.to,
    subject: 'Your adventure starts here',
    html: academyClaimEmailHtml(payload),
    text: academyClaimEmailText(payload),
    idempotencyKey: payload.idempotencyKey,
  });
}

function sendAcademyPurchaseCodeEmail(payload) {
  return sendResendEmail({
    to: payload.to,
    subject: 'Your Academy purchase code',
    html: academyPurchaseCodeEmailHtml(payload),
    text: academyPurchaseCodeEmailText(payload),
    idempotencyKey: payload.idempotencyKey,
  });
}

function sendAcademyVerificationEmail(payload) {
  const code = escapeHtml(payload.code);
  return sendResendEmail({
    to: payload.to,
    subject: 'Your Focus Flame Academy verification code',
    html: `<p>Your verification code is <strong>${code}</strong>.</p><p>It expires in 10 minutes and can be used once.</p>`,
    text: `Your Focus Flame Academy verification code is ${payload.code}. It expires in 10 minutes and can be used once.`,
  });
}

function familyAccessVerificationEmailHtml(code) {
  const verificationCode = escapeHtml(String(code || ''));
  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background:#ffffff;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
            <tr>
              <td style="padding:0 0 8px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#16284a;">Caiden's Courage</td>
            </tr>
            <tr>
              <td style="padding:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:28px;line-height:1.3;font-weight:600;color:#16284a;">Your family verification code</td>
            </tr>
            <tr>
              <td style="padding:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:32px;line-height:1.2;font-weight:700;letter-spacing:0.18em;color:#16284a;">${verificationCode}</td>
            </tr>
            <tr>
              <td style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#16284a;">Enter this code on the family recovery form. It expires in 10 minutes and works once. This email does not include a family access code. After it is verified, continue on the page. The next email is the purchase code.</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function familyAccessVerificationEmailText(code) {
  return [
    'Your family verification code',
    '',
    String(code || ''),
    '',
    'Enter this code on the family recovery form. It expires in 10 minutes and works once. This email does not include a family access code. After it is verified, continue on the page. The next email is the purchase code.',
  ].join('\n');
}

function familyAccessInstructionsEmailHtml({ familyAccessCode, signInUrl }) {
  const code = escapeHtml(familyAccessCode);
  const href = escapeHtml(signInUrl);
  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background:#ffffff;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
            <tr>
              <td style="padding:0 0 8px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#16284a;">Caiden's Courage</td>
            </tr>
            <tr>
              <td style="padding:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:28px;line-height:1.3;font-weight:600;color:#16284a;">Your family access code</td>
            </tr>
            <tr>
              <td style="padding:0 0 16px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#16284a;">Use this existing Family code on the parent sign-in form. It was not changed.</td>
            </tr>
            <tr>
              <td style="padding:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:24px;line-height:1.3;font-weight:700;color:#16284a;">${code}</td>
            </tr>
            <tr>
              <td style="padding:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#16284a;">Choose the parent guide, enter this Family code and the parent email, and stay on that page so the Academy return remains in the address bar.</td>
            </tr>
            <tr>
              <td style="padding:0 0 20px;"><a href="${href}" style="display:inline-block;padding:14px 22px;border-radius:6px;background:#e5c06a;color:#16284a;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;line-height:1.2;text-decoration:none;">Return to parent sign-in</a></td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function familyAccessInstructionsEmailText({ familyAccessCode, signInUrl }) {
  return [
    'Your family access code',
    '',
    'Use this existing Family code on the parent sign-in form. It was not changed.',
    '',
    String(familyAccessCode || ''),
    '',
    'Choose the parent guide, enter this Family code and the parent email, and stay on that page so the Academy return remains in the address bar.',
    '',
    `Return to parent sign-in: ${signInUrl}`,
  ].join('\n');
}

function sendFamilyAccessVerificationEmail(payload) {
  return sendResendEmail({
    to: payload.to,
    subject: 'Your family verification code',
    html: familyAccessVerificationEmailHtml(payload.code),
    text: familyAccessVerificationEmailText(payload.code),
    idempotencyKey: payload.idempotencyKey,
  });
}

function sendFamilyAccessInstructionsEmail(payload) {
  return sendResendEmail({
    to: payload.to,
    subject: 'Your family access code',
    html: familyAccessInstructionsEmailHtml(payload),
    text: familyAccessInstructionsEmailText(payload),
    idempotencyKey: payload.idempotencyKey,
  });
}

function sendBookstoreRecoveryEmail(payload) {
  const downloadPageUrl = payload.downloadPageUrl;
  return sendResendEmail({
    to: payload.to,
    subject: 'Your Caiden Vale download link',
    html: bookstoreRecoveryEmailHtml(downloadPageUrl),
    text: `Open this one-time download page: ${downloadPageUrl}\nThe link expires in 30 minutes and works once. This email does not include the book file.`,
    idempotencyKey: payload.idempotencyKey,
  });
}

module.exports = {
  sendWelcomeEmail,
  sendAccessCodeEmail,
  sendPinResetEmail,
  sendCertificateEmail,
  sendMissionCompletedEmail,
  sendInactiveReminderEmail,
  sendBookstoreRecoveryEmail,
  academyClaimEmailHtml,
  academyPurchaseCodeEmailHtml,
  sendAcademyClaimEmail,
  sendAcademyPurchaseCodeEmail,
  sendAcademyVerificationEmail,
  sendFamilyAccessVerificationEmail,
  sendFamilyAccessInstructionsEmail,
  familyAccessVerificationEmailText,
  familyAccessInstructionsEmailText,
  sendResendEmail,
  resendConfigured,
};
