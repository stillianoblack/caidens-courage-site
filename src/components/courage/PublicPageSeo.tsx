import { useEffect } from 'react';
import { applyCourageSocialMeta } from '../../lib/courageSocialMeta';

type PublicPageSeoProps = {
  title: string;
  description: string;
  path: string;
  image?: string;
  noIndex?: boolean;
};

/** Client-rendered title, description, canonical, and universal Heritage social tags. */
export default function PublicPageSeo({ title, description, path, noIndex = false }: PublicPageSeoProps) {
  useEffect(() => {
    applyCourageSocialMeta({ title, description, path, noIndex });
  }, [title, description, path, noIndex]);

  return null;
}
