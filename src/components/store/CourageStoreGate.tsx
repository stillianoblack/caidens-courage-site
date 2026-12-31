import React from 'react';
import { Navigate } from 'react-router-dom';
import { STORY_BOOKS_PATH } from '../../config/courageRoutes';
import { isCourageStorefrontEnabled } from '../../lib/courageStoreAccess';

export default function CourageStoreGate({ children }: { children: React.ReactNode }) {
  if (!isCourageStorefrontEnabled()) {
    return <Navigate to={STORY_BOOKS_PATH} replace />;
  }
  return <>{children}</>;
}
