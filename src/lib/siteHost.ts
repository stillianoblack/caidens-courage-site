/** Hostname helpers shared by Courage and Caiden Vale surfaces. */

export function currentHostname(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hostname.toLowerCase();
}

export function isCaidenValeHost(hostname = currentHostname()): boolean {
  return hostname === 'caidenvale.com' || hostname === 'www.caidenvale.com';
}

export function isCaidensCourageHost(hostname = currentHostname()): boolean {
  return hostname === 'caidenscourage.com' || hostname === 'www.caidenscourage.com';
}

export function isLocalPreviewHost(hostname = currentHostname()): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}
