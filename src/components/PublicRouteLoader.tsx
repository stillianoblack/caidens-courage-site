import React, { useEffect, useState } from 'react';
import { MARKETING_LOGO_SRC } from '../design-system/brand/brandLogos';
import './PublicRouteLoader.css';

/**
 * Public marketing and bookstore loading surface.
 * Must never use Academy portal copy or portal recovery actions.
 */
export default function PublicRouteLoader() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      className="cc-publicLoader"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading Caiden's Courage"
    >
      <img
        className="cc-publicLoaderLogo"
        src={MARKETING_LOGO_SRC}
        alt="Caiden's Courage"
        decoding="async"
      />
      <p className="cc-publicLoaderTagline">Courage looks like doing things your own way.</p>
      {slow ? (
        <p className="cc-publicLoaderSlow">
          This is taking longer than usual.{' '}
          <button type="button" onClick={() => window.location.reload()}>
            Refresh
          </button>
        </p>
      ) : null}
    </div>
  );
}
