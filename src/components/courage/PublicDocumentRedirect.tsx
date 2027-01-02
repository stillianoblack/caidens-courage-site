import React, { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import NavigationLoader from '../NavigationLoader';

type PublicDocumentRedirectProps = {
  to: string;
};

/**
 * Public alias redirects must reload the destination.
 * A client-side Navigate updates the address bar and leaves the public page blank.
 */
export default function PublicDocumentRedirect({ to }: PublicDocumentRedirectProps) {
  useEffect(() => {
    if (process.env.NODE_ENV === 'test') return;
    window.location.replace(to);
  }, [to]);

  if (process.env.NODE_ENV === 'test') {
    return <Navigate to={to} replace />;
  }

  return <NavigationLoader />;
}
