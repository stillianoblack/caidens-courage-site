const {
  adventureAssetsPathFromStoredUrl,
  findAdventureAssetReference,
  rewriteAdventureAssetUrls,
} = require('../../../netlify/functions/_lib/adventureAssetDelivery');
const assets = require('../../../netlify/functions/academy-adventure-asset');
const { kitLocationFromStoredUrl } = require('../../../netlify/functions/academy-protected-asset');
const { deliverAdventureAssetUrl } = require('../adventureAssetDelivery');

function database(state = {}) {
  return {
    from(table) {
      const api = {
        select: () => api,
        then: (resolve, reject) => Promise.resolve({
          data: table === 'adventures' ? (state.adventures || []) : (state.months || []),
          error: null,
        }).then(resolve, reject),
      };
      return api;
    },
    storage: {
      from() {
        return {
          createSignedUrl: async (objectPath) => ({
            data: { signedUrl: `https://signed.example/${objectPath}` },
            error: null,
          }),
          createSignedUploadUrl: async (objectPath) => ({
            data: { signedUrl: 'https://example.test/sign', token: 'upload-token', path: objectPath },
            error: null,
          }),
        };
      },
    },
  };
}

describe('adventure asset delivery', () => {
  test('extracts adventure-assets paths from stored public URLs', () => {
    expect(adventureAssetsPathFromStoredUrl(
      'https://example.supabase.co/storage/v1/object/public/adventure-assets/week-1/hero.png',
    )).toBe('week-1/hero.png');
    expect(deliverAdventureAssetUrl(
      'https://example.supabase.co/storage/v1/object/public/adventure-assets/week-1/hero.png',
    )).toBe('/.netlify/functions/academy-adventure-asset?path=week-1%2Fhero.png');
  });

  test('does not rewrite facilitator kit URLs into the image delivery path', () => {
    const kit = 'https://example.supabase.co/storage/v1/object/public/adventure-assets/week-1/facilitator_kit_pdf.pdf';
    expect(deliverAdventureAssetUrl(kit)).toBe(kit);
    expect(kitLocationFromStoredUrl(kit)).toEqual({
      bucket: 'adventure-assets',
      path: 'week-1/facilitator_kit_pdf.pdf',
    });
    expect(kitLocationFromStoredUrl('protected-curriculum:kits/week-1.pdf')).toEqual({
      bucket: 'protected-curriculum',
      path: 'kits/week-1.pdf',
    });
  });

  test('rewrites nested adventure image fields and leaves kit URLs unchanged', () => {
    const rewritten = rewriteAdventureAssetUrls({
      comic_thumbnail_url: 'https://example.supabase.co/storage/v1/object/public/adventure-assets/week-1/thumb.png',
      facilitator_kit_pdf_url: 'https://example.supabase.co/storage/v1/object/public/adventure-assets/week-1/facilitator_kit_pdf.pdf',
    });
    expect(rewritten.comic_thumbnail_url).toContain('academy-adventure-asset');
    expect(rewritten.facilitator_kit_pdf_url).toContain('facilitator_kit_pdf.pdf');
  });

  test('signs a published adventure image and refuses kits, unpublished files, and traversal', async () => {
    const published = await assets.handler({
      httpMethod: 'GET',
      queryStringParameters: { path: 'week-1/hero.png' },
    }, {}, {
      client: database({
        adventures: [{
          status: 'active',
          is_admin_preview: false,
          map_background_url: 'https://example.supabase.co/storage/v1/object/public/adventure-assets/week-1/hero.png',
        }],
      }),
      requireAdmin: null,
    });
    expect(published.statusCode).toBe(302);
    expect(published.headers.Location).toBe('https://signed.example/week-1/hero.png');

    const kit = await assets.handler({
      httpMethod: 'GET',
      queryStringParameters: { path: 'week-1/facilitator_kit_pdf.pdf' },
    }, {}, { client: database(), requireAdmin: null });
    expect(kit.statusCode).toBe(403);

    const unpublished = await assets.handler({
      httpMethod: 'GET',
      queryStringParameters: { path: 'week-2/hero.png' },
    }, {}, {
      client: database({
        adventures: [{
          status: 'draft',
          is_admin_preview: true,
          map_background_url: 'week-2/hero.png',
        }],
      }),
      requireAdmin: null,
    });
    expect(unpublished.statusCode).toBe(401);

    const traversal = await assets.handler({
      httpMethod: 'GET',
      queryStringParameters: { path: '../secret.png' },
    }, {}, { client: database(), requireAdmin: null });
    expect(traversal.statusCode).toBe(400);
  });

  test('finds published month hero references', async () => {
    const found = await findAdventureAssetReference(database({
      months: [{ is_published: true, month_hero_image_url: 'month-1/hero.webp' }],
    }), 'month-1/hero.webp');
    expect(found).toMatchObject({ status: 200, published: true });
  });
});
