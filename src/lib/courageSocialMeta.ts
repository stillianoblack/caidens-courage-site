export const COURAGE_CANONICAL_ORIGIN = 'https://caidenscourage.com';
export const HERITAGE_SOCIAL_IMAGE_PATH = '/images/courage-heritage-social-2027-v2.jpg';
export const HERITAGE_SOCIAL_IMAGE = `${COURAGE_CANONICAL_ORIGIN}${HERITAGE_SOCIAL_IMAGE_PATH}`;
export const HERITAGE_SOCIAL_IMAGE_ALT =
  "Caiden reading in the heritage library beside the Caiden's Courage logo and the words Courage Begins Within. For extraordinary minds and fearless hearts.";
export const HERITAGE_SOCIAL_TITLE = "Caiden's Courage — Courage Begins Within";
export const HERITAGE_SOCIAL_DESCRIPTION =
  'Stories, learning experiences and a world of imagination for extraordinary minds and fearless hearts.';

type SocialMetaInput = {
  title: string;
  description: string;
  path: string;
  noIndex?: boolean;
};

function upsertMeta(selector: string, attributes: Record<string, string>) {
  const nodes = Array.from(document.head.querySelectorAll(selector));
  nodes.slice(1).forEach((node) => node.remove());
  let node = nodes[0] as HTMLMetaElement | HTMLLinkElement | undefined;
  if (!node) {
    node = document.createElement(selector.startsWith('link') ? 'link' : 'meta') as HTMLMetaElement | HTMLLinkElement;
    document.head.appendChild(node);
  }
  Object.entries(attributes).forEach(([key, value]) => node!.setAttribute(key, value));
  return node;
}

function removeDuplicateSocialImages() {
  const ogImages = Array.from(document.head.querySelectorAll('meta[property="og:image"]'));
  ogImages.slice(1).forEach((node) => node.remove());
  const twitterImages = Array.from(document.head.querySelectorAll('meta[name="twitter:image"]'));
  twitterImages.slice(1).forEach((node) => node.remove());
}

/** Keep one Heritage campaign image and the full public social tag set after client navigation. */
export function applyCourageSocialMeta({ title, description, path, noIndex = false }: SocialMetaInput) {
  const canonicalHref = `${COURAGE_CANONICAL_ORIGIN}${path === '/' ? '/' : path}`;
  document.title = title;
  upsertMeta('meta[name="description"]', { name: 'description', content: description });
  upsertMeta('link[rel="canonical"]', { rel: 'canonical', href: canonicalHref });
  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: 'website' });
  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name', content: "Caiden's Courage" });
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonicalHref });
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: title });
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: description });
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: HERITAGE_SOCIAL_IMAGE });
  upsertMeta('meta[property="og:image:secure_url"]', { property: 'og:image:secure_url', content: HERITAGE_SOCIAL_IMAGE });
  upsertMeta('meta[property="og:image:type"]', { property: 'og:image:type', content: 'image/jpeg' });
  upsertMeta('meta[property="og:image:width"]', { property: 'og:image:width', content: '1200' });
  upsertMeta('meta[property="og:image:height"]', { property: 'og:image:height', content: '630' });
  upsertMeta('meta[property="og:image:alt"]', { property: 'og:image:alt', content: HERITAGE_SOCIAL_IMAGE_ALT });
  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' });
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: title });
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: description });
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: HERITAGE_SOCIAL_IMAGE });
  upsertMeta('meta[name="twitter:image:alt"]', { name: 'twitter:image:alt', content: HERITAGE_SOCIAL_IMAGE_ALT });
  if (noIndex) {
    upsertMeta('meta[name="robots"]', { name: 'robots', content: 'noindex, nofollow' });
  }
  removeDuplicateSocialImages();
}
