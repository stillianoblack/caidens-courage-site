import { useEffect } from 'react';
import { isCourageStorePreviewHost } from '../../lib/courageStoreAccess';

const COURAGE_ORIGIN = 'https://caidenscourage.com';

type StoreSeoProps = {
  title: string;
  description: string;
  path: string;
  image?: string;
  jsonLd?: Record<string, unknown> | null;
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

export default function StoreSeo({ title, description, path, image, jsonLd }: StoreSeoProps) {
  useEffect(() => {
    const previousTitle = document.title;
    const canonicalHref = `${COURAGE_ORIGIN}${path}`;
    const imageUrl = image?.startsWith('http') ? image : `${COURAGE_ORIGIN}${image || '/images/Caiden-vale-book/BookPreview_CaidenVale/1_bookslide_video_1.webp'}`;
    const preview = isCourageStorePreviewHost();

    const previous = {
      description: document.head.querySelector('meta[name="description"]')?.getAttribute('content') ?? null,
      robots: document.head.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null,
      canonical: document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null,
      ogTitle: document.head.querySelector('meta[property="og:title"]')?.getAttribute('content') ?? null,
      ogDescription: document.head.querySelector('meta[property="og:description"]')?.getAttribute('content') ?? null,
      ogUrl: document.head.querySelector('meta[property="og:url"]')?.getAttribute('content') ?? null,
      ogImage: document.head.querySelector('meta[property="og:image"]')?.getAttribute('content') ?? null,
      twitterTitle: document.head.querySelector('meta[name="twitter:title"]')?.getAttribute('content') ?? null,
      twitterDescription: document.head.querySelector('meta[name="twitter:description"]')?.getAttribute('content') ?? null,
      twitterUrl: document.head.querySelector('meta[name="twitter:url"]')?.getAttribute('content') ?? null,
      twitterImage: document.head.querySelector('meta[name="twitter:image"]')?.getAttribute('content') ?? null,
    };

    document.title = title;
    upsertMeta('meta[name="description"]', { name: 'description', content: description });
    upsertMeta('link[rel="canonical"]', { rel: 'canonical', href: canonicalHref });
    upsertMeta('meta[property="og:title"]', { property: 'og:title', content: title });
    upsertMeta('meta[property="og:description"]', { property: 'og:description', content: description });
    upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonicalHref });
    upsertMeta('meta[property="og:image"]', { property: 'og:image', content: imageUrl });
    upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: title });
    upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: description });
    upsertMeta('meta[name="twitter:url"]', { name: 'twitter:url', content: canonicalHref });
    upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: imageUrl });
    if (preview) {
      upsertMeta('meta[name="robots"]', { name: 'robots', content: 'noindex, nofollow' });
    }

    let script: HTMLScriptElement | null = null;
    if (jsonLd) {
      script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-store-jsonld', 'true');
      script.text = JSON.stringify(jsonLd);
      document.head.appendChild(script);
    }

    return () => {
      document.title = previousTitle;
      const restore = (selector: string, value: string | null, attr: string) => {
        const node = document.head.querySelector(selector);
        if (!node) return;
        if (value == null) node.remove();
        else node.setAttribute(attr, value);
      };
      restore('meta[name="description"]', previous.description, 'content');
      restore('meta[name="robots"]', previous.robots, 'content');
      restore('link[rel="canonical"]', previous.canonical, 'href');
      restore('meta[property="og:title"]', previous.ogTitle, 'content');
      restore('meta[property="og:description"]', previous.ogDescription, 'content');
      restore('meta[property="og:url"]', previous.ogUrl, 'content');
      restore('meta[property="og:image"]', previous.ogImage, 'content');
      restore('meta[name="twitter:title"]', previous.twitterTitle, 'content');
      restore('meta[name="twitter:description"]', previous.twitterDescription, 'content');
      restore('meta[name="twitter:url"]', previous.twitterUrl, 'content');
      restore('meta[name="twitter:image"]', previous.twitterImage, 'content');
      script?.remove();
    };
  }, [title, description, path, image, jsonLd]);

  return null;
}
