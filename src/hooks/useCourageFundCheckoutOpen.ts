import { useEffect, useState } from 'react';

/** New Courage Fund checkout stays closed until the server reports it is ready. */
export function useCourageFundCheckoutOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/.netlify/functions/courage-fund-checkout', { method: 'GET' })
      .then((response) => response.json().catch(() => ({})))
      .then((payload: { checkoutEnabled?: boolean }) => {
        if (!cancelled) setOpen(payload.checkoutEnabled === true);
      })
      .catch(() => {
        if (!cancelled) setOpen(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return open;
}
