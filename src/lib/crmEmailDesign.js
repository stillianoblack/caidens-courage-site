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

function imageAlignMargin(align) {
  if (align === 'left') return '0 auto 0 0';
  if (align === 'right') return '0 0 0 auto';
  return '0 auto';
}

function renderEmailImageBlock(block = {}) {
  const width = Number(block.width) > 0 ? Math.min(552, Math.round(Number(block.width))) : 552;
  const align = ['left', 'center', 'right'].includes(block.align) ? block.align : 'center';
  const image = `<img class="email-image" src="${escapeHtml(block.url)}" alt="${escapeHtml(block.alt || '')}" width="${width}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;margin:${imageAlignMargin(align)};">`;
  const inner = block.href
    ? `<a href="${escapeHtml(block.href)}" style="text-decoration:none;">${image}</a>`
    : image;
  return `<tr><td class="email-pad" align="${align}" style="padding:0 24px 18px;">${inner}</td></tr>`;
}

function renderCtaRow(label, url) {
  if (!label || !url) return '';
  return `<tr><td style="padding:6px 24px 22px;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 18px;background:${BRAND.navy};color:${BRAND.white};font-family:${EMAIL_FONT};font-size:16px;font-weight:700;text-decoration:none;">${escapeHtml(label)}</a></td></tr>`;
}

function renderContentBlocks(contentBlocks = []) {
  return contentBlocks.map((block) => {
    if (block?.type === 'heading') {
      return `<tr><td class="email-pad" style="padding:8px 24px 6px;"><h2 style="margin:0;font-family:${EMAIL_FONT};font-size:20px;line-height:1.35;color:${BRAND.navy};font-weight:700;">${escapeHtml(block.text || '')}</h2></td></tr>`;
    }
    if (block?.type === 'paragraph') {
      return `<tr><td class="email-pad" style="padding:0 24px 12px;"><p style="margin:0;font-family:${EMAIL_FONT};font-size:16px;line-height:1.55;color:${BRAND.ink};">${escapeHtml(block.text || '')}</p></td></tr>`;
    }
    if (block?.type === 'image') return renderEmailImageBlock(block);
    if (block?.type === 'cta') return renderCtaRow(block.label, block.url);
    return '';
  }).join('');
}

function brandedEmailHtml({
  preheader,
  title,
  greeting,
  paragraphs = [],
  imageUrl,
  imageAlt,
  imageBlocks,
  contentBlocks,
  ctaLabel,
  ctaUrl,
  ctas,
  unsubscribeUrl,
  transactional = false,
} = {}) {
  const body = paragraphs
    .map((paragraph) => `<p style="margin:0 0 14px;font-family:${EMAIL_FONT};font-size:16px;line-height:1.55;color:${BRAND.ink};">${paragraph}</p>`)
    .join('');
  const blocks = Array.isArray(imageBlocks) && imageBlocks.length
    ? imageBlocks
    : (imageUrl ? [{ url: imageUrl, alt: imageAlt, align: 'center', width: 552 }] : []);
  const image = blocks.map((block) => renderEmailImageBlock(block)).join('');
  const extraCtas = Array.isArray(ctas) ? ctas.map((cta) => renderCtaRow(cta.label, cta.url)).join('') : '';
  const cta = `${ctaLabel && ctaUrl ? renderCtaRow(ctaLabel, ctaUrl) : ''}${extraCtas}`;
  const structured = Array.isArray(contentBlocks) && contentBlocks.length
    ? renderContentBlocks(contentBlocks)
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
      .email-image { width: 100% !important; max-width: 100% !important; height: auto !important; }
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
              ${structured ? '' : body}
            </td>
          </tr>
          ${structured || image}
          ${structured ? '' : cta}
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
  renderContentBlocks,
  renderCtaRow,
  renderEmailImageBlock,
};
