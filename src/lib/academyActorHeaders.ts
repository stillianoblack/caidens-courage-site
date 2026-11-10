import { campCompatibilityHeaders, hasCampCompatibilitySession } from './campChildSessionApi';
import { familyCompatibilityHeaders, hasFamilyCompatibilitySession } from './familyPortalChildrenApi';

/** Portal credentials for the shared Academy actor check. A student cookie is sent with the request. */
export function academyActorHeaders(): Record<string, string> {
  try {
    if (hasFamilyCompatibilitySession()) return familyCompatibilityHeaders();
    if (hasCampCompatibilitySession()) return campCompatibilityHeaders();
  } catch {
    /* A student play cookie is sent with the request when no portal credential is stored. */
  }
  return {};
}
