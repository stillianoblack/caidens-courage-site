const ADVENTURE_BUCKET = 'adventure-assets';
const DELIVERY_PATH = '/.netlify/functions/academy-adventure-asset';
const SAFE_PATH = /^[A-Za-z0-9][A-Za-z0-9/_-]{0,160}\.(png|jpe?g|webp|gif|pdf)$/;

function safeObjectPath(value: string): string | null {
  const path = value.trim().split('?')[0];
  if (!path || path.includes('..') || !SAFE_PATH.test(path)) return null;
  return path;
}

export function adventureAssetsPathFromStoredUrl(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  if (!raw.includes('://') && !raw.startsWith('/') && !raw.startsWith(`${ADVENTURE_BUCKET}:`)) {
    return safeObjectPath(raw);
  }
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
    if (idx >= 0) {
      try {
        return safeObjectPath(decodeURIComponent(raw.slice(idx + marker.length)));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function deliverAdventureAssetUrl(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  if (raw.startsWith(DELIVERY_PATH)) return raw;
  const objectPath = adventureAssetsPathFromStoredUrl(raw);
  if (!objectPath || objectPath.includes('facilitator_kit_pdf')) return raw;
  return `${DELIVERY_PATH}?path=${encodeURIComponent(objectPath)}`;
}
