'use strict';

const SITE_ORIGIN = 'https://caidenscourage.com';
const GALLERY_DIR = '/images/Caiden-vale-book/BookPreview_CaidenVale';
const ALLOWED_MIME_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = Object.freeze(['.jpg', '.jpeg', '.png', '.webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const EMAIL_MAX_WIDTH = 1200;
const EMAIL_DISPLAY_WIDTH = 552;
const MAX_IMAGE_BLOCKS = 4;

const SEED_GALLERY = Object.freeze([
  Object.freeze({
    id: 'gallery-hardcover-cover',
    name: 'Hardcover graphic novel cover',
    alt: 'Caiden Vale and the Focus Flame: hardcover graphic novel cover',
    sourceFile: '1_bookslide_video_1.webp',
    sourcePath: `${GALLERY_DIR}/1_bookslide_video_1.webp`,
  }),
  Object.freeze({
    id: 'gallery-interior-spread',
    name: 'Interior spread',
    alt: 'Caiden Vale and the Focus Flame: interior spread',
    sourceFile: '2_bookslide_opened_2.webp',
    sourcePath: `${GALLERY_DIR}/2_bookslide_opened_2.webp`,
  }),
  Object.freeze({
    id: 'gallery-workbook-cover',
    name: 'Courage Companion workbook cover',
    alt: 'Courage Companion Activity Workbook cover',
    sourceFile: '3_workbook_video.webp',
    sourcePath: `${GALLERY_DIR}/3_workbook_video.webp`,
  }),
  Object.freeze({
    id: 'gallery-coloring-pages',
    name: 'Coloring pages and maze',
    alt: 'Caiden Vale coloring pages and maze activity',
    sourceFile: '4_coloring_pages_mobile.webp',
    sourcePath: `${GALLERY_DIR}/4_coloring_pages_mobile.webp`,
  }),
  Object.freeze({
    id: 'gallery-workbook-opened',
    name: 'Workbook opened pages',
    alt: 'Courage Companion Activity Workbook opened pages',
    sourceFile: '5_workbook_opened.webp',
    sourcePath: `${GALLERY_DIR}/5_workbook_opened.webp`,
  }),
  Object.freeze({
    id: 'gallery-simulator-phone',
    name: 'Focus Flight Simulator on a phone',
    alt: 'Focus Flight Simulator Online on a phone',
    sourceFile: '6_slide_mobile.webp',
    sourcePath: `${GALLERY_DIR}/6_slide_mobile.webp`,
  }),
]);

const DEFAULT_TEMPLATE_ASSET_IDS = Object.freeze({
  welcome_caidens_courage: 'gallery-hardcover-cover',
  beyond_the_pages: 'gallery-interior-spread',
  welcome_focus_flame_academy: 'gallery-hardcover-cover',
  reignite_your_flame: 'gallery-simulator-phone',
  classroom_courage: 'gallery-workbook-opened',
  referral_invitation: 'gallery-hardcover-cover',
  school_partnership_follow_up: 'gallery-workbook-opened',
  courage_chronicle: 'gallery-hardcover-cover',
  academy_inactive_3d: 'gallery-interior-spread',
  academy_inactive_7d: 'gallery-interior-spread',
  academy_incomplete_adventure: 'gallery-workbook-opened',
  academy_reading_practice: 'gallery-coloring-pages',
  academy_weekly_parent_report: 'gallery-interior-spread',
  academy_adventure_completed: 'gallery-hardcover-cover',
  academy_courage_milestone: 'gallery-hardcover-cover',
  academy_facilitator_weekly: 'gallery-workbook-cover',
  academy_access_expiring: 'gallery-hardcover-cover',
  academy_parent_digest: 'gallery-interior-spread',
});

const BLOCKED_SOURCE_PATTERNS = Object.freeze([
  /student/i,
  /curriculum/i,
  /protected/i,
  /adventure-assets/i,
  /gallery\/private/i,
]);

function safeText(value, max = 160) {
  const text = String(value || '').trim();
  return text ? text.slice(0, max) : '';
}

function seedAssetById(assetId) {
  return SEED_GALLERY.find((item) => item.id === assetId) || null;
}

function defaultAssetIdForTemplate(templateId) {
  return DEFAULT_TEMPLATE_ASSET_IDS[templateId] || SEED_GALLERY[0].id;
}

function publicEmailMediaUrl(assetId, version, origin = SITE_ORIGIN) {
  const base = String(origin || SITE_ORIGIN).replace(/\/$/, '');
  return `${base}/.netlify/functions/email-media-asset?assetId=${encodeURIComponent(assetId)}&version=${encodeURIComponent(String(version || 1))}`;
}

function fallbackGalleryUrl(assetId, origin = SITE_ORIGIN) {
  const seed = seedAssetById(assetId) || SEED_GALLERY[0];
  return `${String(origin || SITE_ORIGIN).replace(/\/$/, '')}${seed.sourcePath}`;
}

function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function extensionForMime(mime) {
  if (mime === 'image/png') return '.png';
  if (mime === 'image/webp') return '.webp';
  return '.jpg';
}

function validateUpload({ filename, contentType, buffer } = {}) {
  const name = String(filename || '').trim();
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return { ok: false, error: 'unsupported_file_type' };
  }
  if (BLOCKED_SOURCE_PATTERNS.some((pattern) => pattern.test(name))) {
    return { ok: false, error: 'protected_asset_rejected' };
  }
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { ok: false, error: 'empty_file' };
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'file_too_large' };
  }
  const detected = detectImageType(buffer);
  if (!detected || !ALLOWED_MIME_TYPES.includes(detected)) {
    return { ok: false, error: 'unsupported_file_type' };
  }
  if (contentType && ALLOWED_MIME_TYPES.includes(String(contentType).toLowerCase()) === false) {
    return { ok: false, error: 'unsupported_file_type' };
  }
  return { ok: true, mime: detected, extension: extensionForMime(detected), bytes: buffer.length };
}

function isSafeDestination(href) {
  const value = String(href || '').trim();
  if (!value) return true;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeAlign(value) {
  return ['left', 'center', 'right'].includes(value) ? value : 'center';
}

function sanitizeWidth(value) {
  const width = Number(value);
  if (!Number.isFinite(width)) return EMAIL_DISPLAY_WIDTH;
  return Math.min(EMAIL_DISPLAY_WIDTH, Math.max(120, Math.round(width)));
}

function findAsset(library, assetId) {
  return (library?.assets || []).find((asset) => asset.id === assetId) || null;
}

function currentVersion(asset) {
  return (asset?.versions || []).find((row) => row.version === asset.currentVersion) || asset?.versions?.[asset.versions.length - 1] || null;
}

function versionRecord(asset, version) {
  return (asset?.versions || []).find((row) => row.version === Number(version)) || currentVersion(asset);
}

function defaultImageBlock(templateId, library, origin) {
  const assetId = defaultAssetIdForTemplate(templateId);
  const asset = findAsset(library, assetId);
  const version = asset?.currentVersion || 1;
  const seed = seedAssetById(assetId);
  return {
    id: `${templateId}-image-1`,
    assetId,
    assetVersion: version,
    url: asset ? publicEmailMediaUrl(assetId, version, origin) : fallbackGalleryUrl(assetId, origin),
    alt: asset?.alt || seed?.alt || '',
    align: 'center',
    href: '',
    width: EMAIL_DISPLAY_WIDTH,
  };
}

function resolveImageBlock(block, library, origin) {
  const asset = findAsset(library, block?.assetId);
  const version = Number(block?.assetVersion || asset?.currentVersion || 1);
  const stored = versionRecord(asset, version);
  const url = block?.url && /email-media-asset/.test(block.url)
    ? block.url
    : (stored ? publicEmailMediaUrl(asset.id, stored.version, origin) : (block?.url || fallbackGalleryUrl(block?.assetId, origin)));
  return {
    id: safeText(block?.id, 80) || `image-${asset?.id || 'block'}`,
    assetId: asset?.id || block?.assetId || null,
    assetVersion: stored?.version || version,
    url,
    alt: safeText(block?.alt, 180) || asset?.alt || '',
    align: sanitizeAlign(block?.align),
    href: isSafeDestination(block?.href) ? String(block?.href || '').trim() : '',
    width: sanitizeWidth(block?.width),
  };
}

function sanitizeImageBlocks(blocks, library, origin, templateId) {
  if (Array.isArray(blocks) && blocks.length === 0) return [];
  const source = Array.isArray(blocks) && blocks.length ? blocks : [defaultImageBlock(templateId, library, origin)];
  return source.slice(0, MAX_IMAGE_BLOCKS).map((block, index) => ({
    ...resolveImageBlock({
      ...block,
      assetId: block?.assetId || defaultAssetIdForTemplate(templateId),
    }, library, origin),
    id: safeText(block?.id, 80) || `${templateId || 'email'}-image-${index + 1}`,
  }));
}

function publicAsset(asset, origin) {
  const version = currentVersion(asset);
  return {
    id: asset.id,
    name: asset.name,
    alt: asset.alt,
    archived: asset.archived === true,
    currentVersion: asset.currentVersion,
    source: asset.source,
    previewUrl: publicEmailMediaUrl(asset.id, asset.currentVersion, origin),
    emailBytes: version?.emailBytes || null,
    originalBytes: version?.originalBytes || null,
    width: version?.width || null,
    height: version?.height || null,
    createdAt: asset.createdAt,
    updatedAt: asset.updatedAt,
  };
}

function listPublicAssets(library, origin, { includeArchived = false } = {}) {
  return (library?.assets || [])
    .filter((asset) => includeArchived || asset.archived !== true)
    .map((asset) => publicAsset(asset, origin));
}

function approvedCampaignImages(library, origin) {
  const assets = listPublicAssets(library, origin);
  if (assets.length) {
    return assets.map((asset) => ({ id: asset.id, label: asset.name, url: asset.previewUrl, alt: asset.alt }));
  }
  return SEED_GALLERY.map((asset) => ({
    id: asset.id,
    label: asset.name,
    url: fallbackGalleryUrl(asset.id, origin),
    alt: asset.alt,
  }));
}

module.exports = {
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  BLOCKED_SOURCE_PATTERNS,
  DEFAULT_TEMPLATE_ASSET_IDS,
  EMAIL_DISPLAY_WIDTH,
  EMAIL_MAX_WIDTH,
  GALLERY_DIR,
  MAX_IMAGE_BLOCKS,
  MAX_UPLOAD_BYTES,
  SEED_GALLERY,
  SITE_ORIGIN,
  approvedCampaignImages,
  currentVersion,
  defaultAssetIdForTemplate,
  defaultImageBlock,
  detectImageType,
  fallbackGalleryUrl,
  findAsset,
  isSafeDestination,
  listPublicAssets,
  publicAsset,
  publicEmailMediaUrl,
  resolveImageBlock,
  safeText,
  sanitizeAlign,
  sanitizeImageBlocks,
  sanitizeWidth,
  seedAssetById,
  validateUpload,
  versionRecord,
};
