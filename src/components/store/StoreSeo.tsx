import { useEffect } from 'react';
import { isCourageStorePreviewHost } from '../../lib/courageStoreAccess';
import { applyCourageSocialMeta } from '../../lib/courageSocialMeta';

type StoreSeoProps = {
  title: string;
  description: string;
  path: string;
  image?: string;
  jsonLd?: Record<string, unknown> | null;
};

export default function StoreSeo({ title, description, path, jsonLd }: StoreSeoProps) {
  useEffect(() => {
    const previousTitle = document.title;
    applyCourageSocialMeta({
      title,
      description,
      path,
      noIndex: isCourageStorePreviewHost(),
    });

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
      script?.remove();
    };
  }, [title, description, path, jsonLd]);

  return null;
}
