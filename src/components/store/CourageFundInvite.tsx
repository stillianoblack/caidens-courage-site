import React from 'react';
import { Link } from 'react-router-dom';
import { SUPPORT_PATH } from '../../config/courageRoutes';
import { useCourageFundCheckoutOpen } from '../../hooks/useCourageFundCheckoutOpen';

export default function CourageFundInvite() {
  const checkoutOpen = useCourageFundCheckoutOpen();
  if (!checkoutOpen) return null;

  return (
    <div className="cc-store-order-invite">
      <p>Support our next chapter.</p>
      <Link to={SUPPORT_PATH} className="cc-courage-fund-btn">
        Support the Courage Fund
      </Link>
    </div>
  );
}
