const fs = require('fs');
const os = require('os');
const path = require('path');
const { handleAdminCrm } = require('../../../netlify/functions/admin-crm');
const { handleEmailMediaAsset } = require('../../../netlify/functions/email-media-asset');
const { resetIsolatedStore, getIsolatedStore } = require('../../../netlify/functions/_lib/crmPhase2Store');
const {
  emailFileExists,
  originalExists,
  readEmailAsset,
} = require('../../../netlify/functions/_lib/crmEmailMediaStore');
const {
  SEED_GALLERY,
  validateUpload,
} = require('../crmEmailMedia');
const { renderTemplate } = require('../crmPhase2Engine');
const { renderCampaign, createCampaign } = require('../crmPhase4Engine');

const NOW = new Date('2026-12-21T18:00:00Z');
const MEDIA_DIR = path.join(os.tmpdir(), `crm-email-media-test-${process.pid}`);

function adminEvent(overrides = {}) {
  return {
    httpMethod: 'GET',
    headers: { host: '127.0.0.1:8890', 'x-forwarded-proto': 'http' },
    queryStringParameters: {},
    ...overrides,
  };
}

function tinyPng() {
  return Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
}

describe('Email Media Library', () => {
  beforeEach(() => {
    process.env.CRM_ISOLATED_PREVIEW = 'true';
    process.env.CRM_EMAIL_MEDIA_DIR = MEDIA_DIR;
    process.env.ENGAGEMENT_EMAILS_ENABLED = 'false';
    process.env.CRM_MARKETING_SENDS_ACTIVATED = 'false';
    resetIsolatedStore(NOW);
  });

  afterAll(() => {
    fs.rmSync(MEDIA_DIR, { recursive: true, force: true });
    delete process.env.CRM_EMAIL_MEDIA_DIR;
  });

  test('seeds only the six production bookstore gallery images', async () => {
    const response = await handleAdminCrm(adminEvent({
      queryStringParameters: { view: 'media' },
    }), { forceIsolated: true, requireAdmin: async () => ({ context: { ok: true } }) });
    const body = JSON.parse(response.body);
    expect(response.statusCode).toBe(200);
    expect(body.assets).toHaveLength(6);
    expect(body.assets.map((asset) => asset.id)).toEqual(SEED_GALLERY.map((asset) => asset.id));
    expect(body.assets.every((asset) => asset.previewUrl.includes('email-media-asset'))).toBe(true);
    expect(JSON.stringify(body)).not.toMatch(/student|curriculum|Caiden_img_profile|logoCaiden/i);
    expect(originalExists('gallery-hardcover-cover', 1, '.webp')).toBe(true);
    expect(emailFileExists('gallery-hardcover-cover', 1, '.jpg')).toBe(true);
  });

  test('rejects unsupported uploads and oversized files', () => {
    expect(validateUpload({ filename: 'notes.pdf', contentType: 'application/pdf', buffer: Buffer.from('%PDF') }).error)
      .toBe('unsupported_file_type');
    expect(validateUpload({ filename: 'student-photo.jpg', contentType: 'image/jpeg', buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(16)]) }).error)
      .toBe('protected_asset_rejected');
    expect(validateUpload({
      filename: 'cover.jpg',
      contentType: 'image/jpeg',
      buffer: Buffer.alloc(5 * 1024 * 1024 + 1, 0xff),
    }).error).toBe('file_too_large');
  });

  test('uploads, archives, and replaces without overwriting earlier email files', async () => {
    const png = tinyPng();
    const uploaded = await handleAdminCrm(adminEvent({
      httpMethod: 'POST',
      body: JSON.stringify({
        action: 'upload_media',
        filename: 'campaign-banner.png',
        contentType: 'image/png',
        dataBase64: png.toString('base64'),
        name: 'Campaign banner',
        alt: 'Bookstore campaign banner',
      }),
    }), { forceIsolated: true, requireAdmin: async () => ({ context: { ok: true } }) });
    const created = JSON.parse(uploaded.body).asset;
    expect(uploaded.statusCode).toBe(200);

    const firstEmail = readEmailAsset(getIsolatedStore().emailMedia, created.id, 1);
    expect(firstEmail.mime).toMatch(/image\/(jpeg|png)/);
    const firstBytes = Buffer.from(firstEmail.buffer);

    const replaced = await handleAdminCrm(adminEvent({
      httpMethod: 'POST',
      body: JSON.stringify({
        action: 'replace_media',
        assetId: created.id,
        filename: 'campaign-banner.png',
        contentType: 'image/png',
        dataBase64: png.toString('base64'),
      }),
    }), { forceIsolated: true, requireAdmin: async () => ({ context: { ok: true } }) });
    expect(JSON.parse(replaced.body).asset.currentVersion).toBe(2);
    const preserved = readEmailAsset(getIsolatedStore().emailMedia, created.id, 1);
    expect(Buffer.compare(preserved.buffer, firstBytes)).toBe(0);

    const archived = await handleAdminCrm(adminEvent({
      httpMethod: 'POST',
      body: JSON.stringify({ action: 'archive_media', assetId: created.id }),
    }), { forceIsolated: true, requireAdmin: async () => ({ context: { ok: true } }) });
    expect(JSON.parse(archived.body).asset.archived).toBe(true);

    const publicFile = await handleEmailMediaAsset({
      httpMethod: 'GET',
      queryStringParameters: { assetId: created.id, version: '1' },
    }, { forceIsolated: true, env: process.env });
    expect(publicFile.statusCode).toBe(200);
    expect(publicFile.headers['Cache-Control']).toContain('immutable');
    expect(publicFile.headers['Content-Type']).toMatch(/image\/(jpeg|png)/);
  });

  test('renders template and campaign image blocks from the library', async () => {
    await handleAdminCrm(adminEvent({ queryStringParameters: { view: 'media' } }), {
      forceIsolated: true,
      requireAdmin: async () => ({ context: { ok: true } }),
    });
    const store = getIsolatedStore();
    const rendered = renderTemplate('welcome_caidens_courage', { firstName: 'Jordan' }, {
      mediaLibrary: store.emailMedia,
      origin: 'http://127.0.0.1:8890',
      templateOverrides: {
        welcome_caidens_courage: {
          imageBlocks: [{
            id: 'welcome-image-1',
            assetId: 'gallery-interior-spread',
            assetVersion: 1,
            alt: 'Interior spread',
            align: 'left',
            href: 'https://caidenscourage.com/bookstore',
            width: 480,
          }],
        },
      },
    });
    expect(rendered.html).toContain('email-media-asset?assetId=gallery-interior-spread');
    expect(rendered.html).toContain('align="left"');
    expect(rendered.html).toContain('http://127.0.0.1:8890/bookstore');
    expect(rendered.html).toContain('alt="Interior spread"');

    const created = createCampaign(store, {
      name: 'Chronicle',
      kind: 'newsletter',
      imageBlocks: [{
        assetId: 'gallery-workbook-cover',
        assetVersion: 1,
        alt: 'Workbook cover',
        align: 'center',
        width: 552,
      }],
    }, NOW);
    const campaign = renderCampaign(created.campaign, { firstName: 'Jordan' }, {
      mediaLibrary: store.emailMedia,
      origin: 'http://127.0.0.1:8890',
    });
    expect(campaign.html).toContain('gallery-workbook-cover');
    expect(campaign.html).toContain('Workbook cover');
  });

  test('keeps media writes isolated and public asset reads unauthenticated', async () => {
    const denied = await handleAdminCrm(adminEvent({
      httpMethod: 'POST',
      body: JSON.stringify({ action: 'upload_media', filename: 'x.jpg' }),
    }), {
      forceIsolated: true,
      requireAdmin: async () => ({ response: { statusCode: 401, body: '{}' } }),
    });
    expect(denied.statusCode).toBe(401);

    await handleAdminCrm(adminEvent({ queryStringParameters: { view: 'media' } }), {
      forceIsolated: true,
      requireAdmin: async () => ({ context: { ok: true } }),
    });
    const publicFile = await handleEmailMediaAsset({
      httpMethod: 'GET',
      queryStringParameters: { assetId: 'gallery-hardcover-cover', version: '1' },
    }, { forceIsolated: true, env: process.env, store: getIsolatedStore() });
    expect(publicFile.statusCode).toBe(200);
    expect(publicFile.isBase64Encoded).toBe(true);
  });
});
