import { ENABLE_DEVELOPMENT_PREVIEWS } from '../config/developmentPreview';
import {
  currentHostname,
  isCaidenValeHost,
  isCaidensCourageHost,
  isLocalPreviewHost,
} from './siteHost';

/**
 * Courage editorial store routes are for caidenscourage.com, localhost, and
 * isolated previews. The Caiden Vale host keeps /story/books as its product URL.
 */
export function isCourageStorefrontEnabled(
  hostname = currentHostname(),
  previewsEnabled = ENABLE_DEVELOPMENT_PREVIEWS,
): boolean {
  if (isCaidenValeHost(hostname)) return false;
  if (isCaidensCourageHost(hostname) || isLocalPreviewHost(hostname)) return true;
  return previewsEnabled;
}

export function isCourageStorePreviewHost(
  hostname = currentHostname(),
  previewsEnabled = ENABLE_DEVELOPMENT_PREVIEWS,
): boolean {
  if (isCaidensCourageHost(hostname)) return false;
  return isCourageStorefrontEnabled(hostname, previewsEnabled);
}
