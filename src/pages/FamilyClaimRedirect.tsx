import { Navigate, useLocation } from 'react-router-dom';
import { buildFamilyClaimPortalPath } from '../lib/familyClaimPortalPath';

/** Legacy claim URLs inside a portal layout → portal claim deep link. */
export default function FamilyClaimRedirect() {
  const location = useLocation();
  return <Navigate to={`${buildFamilyClaimPortalPath(location.search)}${location.hash}`} replace />;
}
