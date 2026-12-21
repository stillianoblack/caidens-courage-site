'use strict';

const EMAIL_FONT = 'Arial, Helvetica, sans-serif';
const SITE_ORIGIN = 'https://caidenscourage.com';

const BRAND = Object.freeze({
  navy: '#243E70',
  gold: '#e5c06a',
  cream: '#faf9f7',
  ink: '#1f2933',
  muted: '#52606d',
  line: '#d9e2ec',
  white: '#ffffff',
  site: SITE_ORIGIN,
  logoUrl: `${SITE_ORIGIN}/images/ui/logoCaiden.png`,
  bookUrl: `${SITE_ORIGIN}/images/Caiden-vale-book/BookPreview_CaidenVale/2_bookslide_opened_2.webp`,
  coverUrl: `${SITE_ORIGIN}/images/Caiden-vale-book/Caiden-vale-book.webp`,
  characterUrl: `${SITE_ORIGIN}/images/characters/Caiden_img_profile.webp`,
});

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function brandedEmailHtml({
  preheader,
  title,
  greeting,
  paragraphs = [],
  imageUrl,
  imageAlt,
  ctaLabel,
  ctaUrl,
  unsubscribeUrl,
  transactional = false,
} = {}) {
  const body = paragraphs
    .map((paragraph) => `<p style="margin:0 0 14px;font-family:${EMAIL_FONT};font-size:16px;line-height:1.55;color:${BRAND.ink};">${paragraph}</p>`)
    .join('');
  const image = imageUrl
    ? `<tr><td style="padding:0 24px 18px;"><img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(imageAlt || '')}" width="552" style="display:block;width:100%;max-width:552px;height:auto;border:0;"></td></tr>`
    : '';
  const cta = ctaLabel && ctaUrl
    ? `<tr><td style="padding:6px 24px 22px;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:12px 18px;background:${BRAND.navy};color:${BRAND.white};font-family:${EMAIL_FONT};font-size:16px;font-weight:700;text-decoration:none;">${escapeHtml(ctaLabel)}</a></td></tr>`
    : '';
  const unsubscribe = transactional
    ? `<p style="margin:0;font-family:${EMAIL_FONT};font-size:12px;line-height:1.5;color:${BRAND.muted};">This is a transactional account message from Caiden’s Courage.</p>`
    : `<p style="margin:0;font-family:${EMAIL_FONT};font-size:12px;line-height:1.5;color:${BRAND.muted};">If you no longer want these adult updates, <a href="${escapeHtml(unsubscribeUrl || `${SITE_ORIGIN}/`)}" style="color:${BRAND.navy};">unsubscribe</a>.</p>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(title || "Caiden's Courage")}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .email-shell { width: 100% !important; }
      .email-pad { padding-left: 16px !important; padding-right: 16px !important; }
      .email-title { font-size: 22px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:${BRAND.cream};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader || '')}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BRAND.cream};">
    <tr>
      <td align="center" style="padding:20px 10px;">
        <table role="presentation" class="email-shell" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:${BRAND.white};border:1px solid ${BRAND.line};">
          <tr>
            <td class="email-pad" style="padding:18px 24px;background:${BRAND.navy};">
              <img src="${BRAND.logoUrl}" alt="Caiden's Courage" width="168" style="display:block;width:168px;height:auto;border:0;">
            </td>
          </tr>
          <tr>
            <td class="email-pad" style="padding:22px 24px 8px;">
              <h1 class="email-title" style="margin:0 0 12px;font-family:${EMAIL_FONT};font-size:24px;line-height:1.3;color:${BRAND.navy};font-weight:700;">${escapeHtml(title || '')}</h1>
              <p style="margin:0 0 14px;font-family:${EMAIL_FONT};font-size:16px;line-height:1.55;color:${BRAND.ink};">${greeting}</p>
              ${body}
            </td>
          </tr>
          ${image}
          ${cta}
          <tr>
            <td class="email-pad" style="padding:16px 24px 22px;border-top:1px solid ${BRAND.line};background:${BRAND.cream};">
              <p style="margin:0 0 8px;font-family:${EMAIL_FONT};font-size:12px;line-height:1.5;color:${BRAND.muted};">Caiden’s Courage · Adult family, educator, and partner updates</p>
              ${unsubscribe}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function localizeEmailHtml(html, origin) {
  if (!origin) return html;
  return String(html || '').split(SITE_ORIGIN).join(origin.replace(/\/$/, ''));
}

module.exports = {
  BRAND,
  EMAIL_FONT,
  SITE_ORIGIN,
  brandedEmailHtml,
  escapeHtml,
  localizeEmailHtml,
};
