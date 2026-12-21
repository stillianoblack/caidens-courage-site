'use strict';

const crypto = require('crypto');
const { cookieToken, configuredCredentials, verifyAdminToken } = require('./adminAuth');

const RATE_WINDOW_MS = 60 * 1000;
const RATE_LIMIT = 8;
const buckets = new Map();

function clientKey(event = {}) {
  return String(
    event.headers?.['x-nf-client-connection-ip']
    || event.headers?.['x-forwarded-for']
    || event.headers?.['client-ip']
    || 'unknown',
  ).split(',')[0].trim();
}

function rateLimit(event, scope, limit = RATE_LIMIT, windowMs = RATE_WINDOW_MS) {
  const key = `${scope}:${clientKey(event)}`;
  const now = Date.now();
  const current = buckets.get(key) || [];
  const recent = current.filter((stamp) => now - stamp < windowMs);
  if (recent.length >= limit) {
    buckets.set(key, recent);
    return { ok: false, retryAfterMs: windowMs - (now - recent[0]) };
  }
  recent.push(now);
  buckets.set(key, recent);
  return { ok: true };
}

function resetRateLimit() {
  buckets.clear();
}

function headerValue(event, name) {
  const headers = event?.headers || {};
  return headers[name] || headers[name.toLowerCase()] || headers[name.toUpperCase()] || '';
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left || ''));
  const rightBuffer = Buffer.from(String(right || ''));
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function hasAdminSession(event) {
  const credentials = configuredCredentials();
  if (!credentials) return false;
  return verifyAdminToken(cookieToken(event), credentials.passcode);
}

function hasInternalSecret(event, env = process.env) {
  const expected = String(env.INTERNAL_EMAIL_SECRET || '').trim();
  if (!expected) return false;
  const supplied = String(headerValue(event, 'x-internal-email-secret') || '').trim();
  return Boolean(supplied) && safeEqual(supplied, expected);
}

function authorizeInternalOrAdmin(event, env = process.env) {
  if (hasAdminSession(event) || hasInternalSecret(event, env)) {
    return { ok: true };
  }
  return { ok: false, error: 'authorization_required' };
}

function verifyResendSignature(event, env = process.env) {
  const secret = String(env.RESEND_WEBHOOK_SECRET || env.CRM_ISOLATED_WEBHOOK_SECRET || '').trim();
  if (!secret) return { ok: false, error: 'webhook_secret_missing' };
  const payload = String(event.body || '');
  const signature = String(headerValue(event, 'svix-signature') || headerValue(event, 'x-resend-signature') || '');
  const timestamp = String(headerValue(event, 'svix-timestamp') || headerValue(event, 'x-resend-timestamp') || '');
  if (!signature || !timestamp) return { ok: false, error: 'webhook_signature_missing' };
  const signed = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('base64');
  const candidates = signature.split(' ').map((part) => part.replace(/^v1,/, '').trim()).filter(Boolean);
  const matched = candidates.some((candidate) => {
    try {
      return safeEqual(candidate, signed);
    } catch {
      return false;
    }
  });
  return matched ? { ok: true } : { ok: false, error: 'webhook_signature_invalid' };
}

module.exports = {
  authorizeInternalOrAdmin,
  clientKey,
  hasAdminSession,
  hasInternalSecret,
  rateLimit,
  resetRateLimit,
  verifyResendSignature,
};
