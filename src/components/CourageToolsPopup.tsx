import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import CourageToolsPopupModal from './CourageToolsPopupModal';
import { useCourageToolsPopupTrigger } from '../hooks/useCourageToolsPopupTrigger';
import {
  browserApplicationSessionExists,
  isCourageToolsPopupEligible,
} from '../lib/courageToolsPopupEligibility';

export default function CourageToolsPopup() {
  const { pathname } = useLocation();
  const [authenticationLoading, setAuthenticationLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const applicationSessionExists = browserApplicationSessionExists();
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    const start = () => {
      void import('../lib/supabaseClient').then(({ supabase }) => {
        if (!active) return;
        if (!supabase) {
          setAuthenticated(false);
          setAuthenticationLoading(false);
          return;
        }
        void supabase.auth.getSession().then(({ data }) => {
          if (!active) return;
          setAuthenticated(Boolean(data.session));
          setAuthenticationLoading(false);
        });
        const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
          if (!active) return;
          setAuthenticated(Boolean(session));
          setAuthenticationLoading(false);
        });
        unsubscribe = () => listener.subscription.unsubscribe();
      });
    };

    const timeoutId = window.setTimeout(start, 2000);

    return () => {
      active = false;
      unsubscribe?.();
      window.clearTimeout(timeoutId);
    };
  }, []);
  const enabled = isCourageToolsPopupEligible({
    pathname,
    authenticationLoading,
    authenticated,
    applicationSessionExists,
  });
  const { armed, isOpen, closePopup, dismiss, markSubmitted } = useCourageToolsPopupTrigger(enabled);

  if (!armed && !isOpen) return null;

  return (
    <CourageToolsPopupModal
      isOpen={isOpen}
      onClose={dismiss}
      onCloseAfterSuccess={closePopup}
      onSuccess={markSubmitted}
    />
  );
}
