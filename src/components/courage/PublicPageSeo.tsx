import { useEffect } from 'react';

const COURAGE_ORIGIN = 'https://caidenscourage.com';

type PublicPageSeoProps = {
  title: string;
  description: string;
  path: string;
  image?: string;
};

function upsertMeta(selector: string, attributes: Record<string, string>) {
  let node = document.head.querySelector(selector) as HTMLMetaElement | HTMLLinkElement | null;
  if (!node) {
    node = document.createElement(selector.startsWith('link') ? 'link' : 'meta') as HTMLMetaElement | HTMLLinkElement;
    document.head.appendChild(node);
  }
  Object.entries(attributes).forEach(([key, value]) => node!.setAttribute(key, value));
  return node;
}

/** Client-rendered title, description, and canonical tags for public discovery pages. */
export default function PublicPageSeo({ title, description, path, image }: PublicPageSeoProps) {
  useEffect(() => {
    const previousTitle = document.title;
    const canonicalHref = `${COURAGE_ORIGIN}${path}`;
    const imageUrl = image?.startsWith('http') ? image : `${COURAGE_ORIGIN}${image || '/images/Caiden-vale-book/BookPreview_CaidenVale/holding_b_4_1.webp'}`;

    const previous = {
      description: document.head.querySelector('meta[name="description"]')?.getAttribute('content') ?? null,
      canonical: document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null,
      ogTitle: document.head.querySelector('meta[property="og:title"]')?.getAttribute('content') ?? null,
      ogDescription: document.head.querySelector('meta[property="og:description"]')?.getAttribute('content') ?? null,
      ogUrl: document.head.querySelector('meta[property="og:url"]')?.getAttribute('content') ?? null,
      ogImage: document.head.querySelector('meta[property="og:image"]')?.getAttribute('content') ?? null,
    };

    document.title = title;
    upsertMeta('meta[name="description"]', { name: 'description', content: description });
    upsertMeta('link[rel="canonical"]', { rel: 'canonical', href: canonicalHref });
    upsertMeta('meta[property="og:title"]', { property: 'og:title', content: title });
    upsertMeta('meta[property="og:description"]', { property: 'og:description', content: description });
    upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonicalHref });
    upsertMeta('meta[property="og:image"]', { property: 'og:image', content: imageUrl });

    return () => {
      document.title = previousTitle;
      const restore = (selector: string, value: string | null, attr: string) => {
        const node = document.head.querySelector(selector);
        if (!node) return;
        if (value == null) node.remove();
        else node.setAttribute(attr, value);
      };
      restore('meta[name="description"]', previous.description, 'content');
      restore('link[rel="canonical"]', previous.canonical, 'href');
      restore('meta[property="og:title"]', previous.ogTitle, 'content');
      restore('meta[property="og:description"]', previous.ogDescription, 'content');
      restore('meta[property="og:url"]', previous.ogUrl, 'content');
      restore('meta[property="og:image"]', previous.ogImage, 'content');
    };
  }, [title, description, path, image]);

  return null;
}
