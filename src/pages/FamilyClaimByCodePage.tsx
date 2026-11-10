import { Navigate, useLocation } from 'react-router-dom';
import { buildFamilyClaimPortalPath } from '../lib/familyClaimPortalPath';

/** Legacy /claim URLs → portal claim deep link. */
export default function FamilyClaimByCodePage() {
  const location = useLocation();
  return <Navigate to={`${buildFamilyClaimPortalPath(location.search)}${location.hash}`} replace />;
}
