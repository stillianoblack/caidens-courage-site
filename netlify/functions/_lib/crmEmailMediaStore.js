'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  EMAIL_MAX_WIDTH,
  SEED_GALLERY,
  detectImageType,
  publicEmailMediaUrl,
  safeText,
  validateUpload,
} = require('../../../src/lib/crmEmailMedia');

function mediaRoot(env = process.env) {
  return env.CRM_EMAIL_MEDIA_DIR || path.join(os.tmpdir(), 'caidens-courage-email-media', String(process.pid));
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function originalsDir(root, assetId) {
  return path.join(root, 'originals', assetId);
}

function emailDir(root, assetId) {
  return path.join(root, 'email', assetId);
}

function originalPath(root, assetId, version, extension) {
  return path.join(originalsDir(root, assetId), `v${version}${extension}`);
}

function emailPath(root, assetId, version, extension) {
  return path.join(emailDir(root, assetId), `v${version}${extension}`);
}

function loadSharp() {
  try {
    return require('sharp');
  } catch {
    return null;
  }
}

async function optimizeForEmail(buffer) {
  const sharp = loadSharp();
  const detected = detectImageType(buffer);
  if (!sharp) {
    if (detected === 'image/jpeg' || detected === 'image/png') {
      return {
        buffer,
        mime: detected,
        extension: detected === 'image/png' ? '.png' : '.jpg',
        width: null,
        height: null,
      };
    }
    throw new Error('email_optimization_unavailable');
  }
  const image = sharp(buffer, { failOn: 'none' }).rotate();
  const metadata = await image.metadata();
  const resized = image.resize({
    width: EMAIL_MAX_WIDTH,
    withoutEnlargement: true,
  });
  const hasAlpha = metadata.hasAlpha === true && detected === 'image/png';
  const output = hasAlpha
    ? await resized.png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true })
    : await resized.jpeg({ quality: 82, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  return {
    buffer: output.data,
    mime: hasAlpha ? 'image/png' : 'image/jpeg',
    extension: hasAlpha ? '.png' : '.jpg',
    width: output.info.width,
    height: output.info.height,
  };
}

function emptyLibrary() {
  return { assets: [], seededAt: null };
}

function writeImmutable(filePath, buffer) {
  ensureDir(path.dirname(filePath));
  if (fs.existsSync(filePath)) {
    throw new Error('immutable_asset_exists');
  }
  fs.writeFileSync(filePath, buffer);
}

async function writeVersionFiles(root, assetId, version, originalBuffer, originalExtension, presetEmail) {
  const optimized = presetEmail || await optimizeForEmail(originalBuffer);
  const originalFile = originalPath(root, assetId, version, originalExtension);
  const emailFile = emailPath(root, assetId, version, optimized.extension);
  writeImmutable(originalFile, originalBuffer);
  writeImmutable(emailFile, optimized.buffer);
  return {
    version,
    originalExtension,
    emailExtension: optimized.extension,
    emailMime: optimized.mime,
    originalBytes: originalBuffer.length,
    emailBytes: optimized.buffer.length,
    width: optimized.width,
    height: optimized.height,
    createdAt: new Date().toISOString(),
  };
}

function seedEmailJpeg(sourceFile) {
  const jpegName = sourceFile.replace(/\.webp$/i, '.jpg');
  const candidates = [
    path.join(__dirname, 'email-media-seed', jpegName),
    path.join(process.cwd(), 'netlify/functions/_lib/email-media-seed', jpegName),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

function gallerySourcePath(sourceFile) {
  return path.join(process.cwd(), 'public/images/Caiden-vale-book/BookPreview_CaidenVale', sourceFile);
}

async function seedEmailMediaLibrary(library = emptyLibrary(), { env = process.env, now = new Date() } = {}) {
  const root = mediaRoot(env);
  ensureDir(root);
  const next = {
    assets: Array.isArray(library.assets) ? [...library.assets] : [],
    seededAt: library.seededAt || now.toISOString(),
  };
  for (const seed of SEED_GALLERY) {
    if (next.assets.some((asset) => asset.id === seed.id)) continue;
    const sourcePath = gallerySourcePath(seed.sourceFile);
    if (!fs.existsSync(sourcePath)) {
      throw new Error(`missing_seed_asset:${seed.sourceFile}`);
    }
    const originalBuffer = fs.readFileSync(sourcePath);
    const presetPath = seedEmailJpeg(seed.sourceFile);
    const presetEmail = presetPath
      ? {
        buffer: fs.readFileSync(presetPath),
        mime: 'image/jpeg',
        extension: '.jpg',
        width: 1167,
        height: 1366,
      }
      : null;
    const version = await writeVersionFiles(root, seed.id, 1, originalBuffer, '.webp', presetEmail);
    next.assets.push({
      id: seed.id,
      name: seed.name,
      alt: seed.alt,
      source: 'bookstore_gallery',
      sourcePath: seed.sourcePath,
      archived: false,
      currentVersion: 1,
      versions: [version],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
  }
  next.seededAt = next.seededAt || now.toISOString();
  return next;
}

function resetEmailMediaStore(env = process.env) {
  const root = mediaRoot(env);
  fs.rmSync(root, { recursive: true, force: true });
  return emptyLibrary();
}

async function ensureEmailMediaLibrary(store, options = {}) {
  store.emailMedia = store.emailMedia || emptyLibrary();
  const missingSeed = SEED_GALLERY.some((seed) => !(store.emailMedia.assets || []).some((asset) => asset.id === seed.id));
  if (missingSeed) {
    store.emailMedia = await seedEmailMediaLibrary(store.emailMedia, options);
  }
  return store.emailMedia;
}

function nextAssetId() {
  return `upload-${crypto.randomBytes(6).toString('hex')}`;
}

async function uploadEmailMedia(library, input, { env = process.env, now = new Date() } = {}) {
  const buffer = Buffer.isBuffer(input.buffer)
    ? input.buffer
    : Buffer.from(String(input.dataBase64 || ''), 'base64');
  const validated = validateUpload({
    filename: input.filename,
    contentType: input.contentType,
    buffer,
  });
  if (!validated.ok) return validated;
  const root = mediaRoot(env);
  const assetId = nextAssetId();
  const version = await writeVersionFiles(root, assetId, 1, buffer, validated.extension);
  const asset = {
    id: assetId,
    name: safeText(input.name, 120) || safeText(input.filename, 120) || 'Uploaded image',
    alt: safeText(input.alt, 180) || safeText(input.name, 180) || 'Caiden’s Courage email image',
    source: 'admin_upload',
    sourcePath: null,
    archived: false,
    currentVersion: 1,
    versions: [version],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  library.assets = library.assets || [];
  library.assets.push(asset);
  return { ok: true, asset };
}

async function replaceEmailMedia(library, assetId, input, { env = process.env, now = new Date() } = {}) {
  const asset = (library.assets || []).find((row) => row.id === assetId);
  if (!asset) return { ok: false, error: 'asset_not_found' };
  const buffer = Buffer.isBuffer(input.buffer)
    ? input.buffer
    : Buffer.from(String(input.dataBase64 || ''), 'base64');
  const validated = validateUpload({
    filename: input.filename,
    contentType: input.contentType,
    buffer,
  });
  if (!validated.ok) return validated;
  const nextVersion = Number(asset.currentVersion || 1) + 1;
  const version = await writeVersionFiles(mediaRoot(env), asset.id, nextVersion, buffer, validated.extension);
  asset.versions = [...(asset.versions || []), version];
  asset.currentVersion = nextVersion;
  asset.updatedAt = now.toISOString();
  if (input.name) asset.name = safeText(input.name, 120);
  if (input.alt) asset.alt = safeText(input.alt, 180);
  return { ok: true, asset, previousVersion: nextVersion - 1 };
}

function updateEmailMedia(library, assetId, input, now = new Date()) {
  const asset = (library.assets || []).find((row) => row.id === assetId);
  if (!asset) return { ok: false, error: 'asset_not_found' };
  if (input.name != null) asset.name = safeText(input.name, 120) || asset.name;
  if (input.alt != null) asset.alt = safeText(input.alt, 180) || asset.alt;
  asset.updatedAt = now.toISOString();
  return { ok: true, asset };
}

function archiveEmailMedia(library, assetId, archived = true, now = new Date()) {
  const asset = (library.assets || []).find((row) => row.id === assetId);
  if (!asset) return { ok: false, error: 'asset_not_found' };
  asset.archived = archived === true;
  asset.updatedAt = now.toISOString();
  return { ok: true, asset };
}

function readEmailAsset(library, assetId, version, env = process.env) {
  const asset = (library?.assets || []).find((row) => row.id === assetId);
  if (!asset) return null;
  const record = (asset.versions || []).find((row) => row.version === Number(version));
  if (!record) return null;
  const filePath = emailPath(mediaRoot(env), asset.id, record.version, record.emailExtension);
  if (!fs.existsSync(filePath)) return null;
  return {
    buffer: fs.readFileSync(filePath),
    mime: record.emailMime,
    asset,
    version: record,
  };
}

function originalExists(assetId, version, extension, env = process.env) {
  return fs.existsSync(originalPath(mediaRoot(env), assetId, version, extension));
}

function emailFileExists(assetId, version, extension, env = process.env) {
  return fs.existsSync(emailPath(mediaRoot(env), assetId, version, extension));
}

module.exports = {
  archiveEmailMedia,
  emailFileExists,
  emptyLibrary,
  ensureEmailMediaLibrary,
  mediaRoot,
  originalExists,
  publicEmailMediaUrl,
  readEmailAsset,
  replaceEmailMedia,
  resetEmailMediaStore,
  seedEmailMediaLibrary,
  updateEmailMedia,
  uploadEmailMedia,
};
