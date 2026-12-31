import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ENABLE_PUBLIC_ARCHITECTURE_PREVIEW } from '../../config/publicArchitecturePreview';

type PreviewArchitectureRedirectProps = {
  to: string;
  children: React.ReactNode;
  preserveSearch?: boolean;
  hashMap?: Record<string, string>;
};

/** Preview-only compatibility mapping. Production keeps the legacy page until creative approval. */
export default function PreviewArchitectureRedirect({
  to,
  children,
  preserveSearch = false,
  hashMap,
}: PreviewArchitectureRedirectProps) {
  const location = useLocation();
  if (!ENABLE_PUBLIC_ARCHITECTURE_PREVIEW) return <>{children}</>;

  const incomingHash = location.hash.replace('#', '');
  const mappedHash = incomingHash ? hashMap?.[incomingHash] ?? incomingHash : '';
  const [path, existingHash] = to.split('#');
  const hash = mappedHash || existingHash || '';
  const destination = `${path}${preserveSearch ? location.search : ''}${hash ? `#${hash}` : ''}`;
  return <Navigate to={destination} replace />;
}
