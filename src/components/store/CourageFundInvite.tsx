import React from 'react';
import { Link } from 'react-router-dom';
import { SUPPORT_PATH } from '../../config/courageRoutes';

export default function CourageFundInvite() {
  return (
    <div className="cc-store-order-invite">
      <p>Support our next chapter.</p>
      <Link to={SUPPORT_PATH} className="cc-courage-fund-btn">
        Support the Courage Fund
      </Link>
    </div>
  );
}
