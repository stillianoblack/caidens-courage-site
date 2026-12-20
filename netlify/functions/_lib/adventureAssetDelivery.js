const ADVENTURE_BUCKET = 'adventure-assets';
const PROTECTED_BUCKET = 'protected-curriculum';
const DELIVERY_PATH = '/.netlify/functions/academy-adventure-asset';
const SAFE_PATH = /^[A-Za-z0-9][A-Za-z0-9/_-]{0,160}\.(png|jpe?g|webp|gif|pdf)$/;
const PUBLISHED = new Set(['active', 'scheduled']);
const SIGNED_TTL_SECONDS = 60;

function isKitPath(objectPath) {
  return String(objectPath || '').includes('facilitator_kit_pdf');
}

function safeObjectPath(value) {
  const path = String(value || '').trim().split('?')[0];
  if (!path || path.includes('..') || !SAFE_PATH.test(path)) return null;
  return path;
}

function adventureAssetsPathFromStoredUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const direct = safeObjectPath(raw);
  if (direct && !raw.includes('://') && !raw.startsWith('/')) return direct;
  if (raw.startsWith(`${ADVENTURE_BUCKET}:`)) {
    return safeObjectPath(raw.slice(ADVENTURE_BUCKET.length + 1));
  }
  const markers = [
    `/storage/v1/object/public/${ADVENTURE_BUCKET}/`,
    `/storage/v1/object/sign/${ADVENTURE_BUCKET}/`,
    `/storage/v1/object/${ADVENTURE_BUCKET}/`,
    `/${ADVENTURE_BUCKET}/`,
  ];
  for (const marker of markers) {
    const idx = raw.indexOf(marker);
    if (idx >= 0) return safeObjectPath(decodeURIComponent(raw.slice(idx + marker.length)));
  }
  return null;
}

function deliveryUrlForStoredValue(value) {
  const objectPath = adventureAssetsPathFromStoredUrl(value);
  if (!objectPath || isKitPath(objectPath)) return value;
  return `${DELIVERY_PATH}?path=${encodeURIComponent(objectPath)}`;
}

function rewriteAdventureAssetUrls(value) {
  if (typeof value === 'string') return deliveryUrlForStoredValue(value);
  if (Array.isArray(value)) return value.map((item) => rewriteAdventureAssetUrls(item));
  if (value && typeof value === 'object') {
    const next = {};
    for (const [key, nested] of Object.entries(value)) {
      next[key] = key === 'facilitator_kit_pdf_url' ? nested : rewriteAdventureAssetUrls(nested);
    }
    return next;
  }
  return value;
}

function rowContainsPath(row, objectPath) {
  if (!row || !objectPath) return false;
  return JSON.stringify(row).includes(objectPath);
}

async function findAdventureAssetReference(client, objectPath) {
  const adventures = await client.from('adventures').select('*');
  if (adventures?.error) return { status: 503, code: 'adventure_lookup_failed' };
  const months = await client.from('adventure_months').select('*');
  if (months?.error) return { status: 503, code: 'adventure_lookup_failed' };

  const adventureRows = Array.isArray(adventures?.data) ? adventures.data : [];
  const monthRows = Array.isArray(months?.data) ? months.data : [];
  const matchingAdventures = adventureRows.filter((row) => rowContainsPath(row, objectPath));
  const matchingMonths = monthRows.filter((row) => rowContainsPath(row, objectPath));
  if (matchingAdventures.length === 0 && matchingMonths.length === 0) {
    return { status: 404, code: 'asset_unavailable' };
  }

  const publishedAdventure = matchingAdventures.some(
    (row) => PUBLISHED.has(row.status) && row.is_admin_preview !== true,
  );
  const publishedMonth = matchingMonths.some((row) => row.is_published === true);
  return {
    status: 200,
    published: publishedAdventure || publishedMonth,
    referenced: true,
  };
}

module.exports = {
  ADVENTURE_BUCKET,
  DELIVERY_PATH,
  PROTECTED_BUCKET,
  SIGNED_TTL_SECONDS,
  adventureAssetsPathFromStoredUrl,
  deliveryUrlForStoredValue,
  findAdventureAssetReference,
  isKitPath,
  rewriteAdventureAssetUrls,
  safeObjectPath,
};
