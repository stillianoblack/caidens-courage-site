const crypto = require('crypto');

const TOKEN_TTL_MS = 180 * 24 * 60 * 60 * 1000;
const UNSUBSCRIBE_PATH = '/.netlify/functions/engagement-unsubscribe';

function hashRecipient(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return null;
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function sign(payload, secret) {
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

function createUnsubscribeToken(email, secret, now = new Date()) {
  const recipientHash = hashRecipient(email);
  if (!recipientHash || !secret) return null;
  const payload = Buffer.from(JSON.stringify({
    hash: recipientHash,
    exp: now.getTime() + TOKEN_TTL_MS,
  })).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

function verifyUnsubscribeToken(token, secret, now = new Date()) {
  const [payload, signature] = String(token || '').split('.');
  if (!payload || !signature || !secret || String(token).split('.').length !== 2) {
    return { valid: false, reason: 'token_invalid' };
  }
  const expected = sign(payload, secret);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) {
    return { valid: false, reason: 'token_invalid' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.hash !== 'string' || !Number.isFinite(parsed.exp)) {
      return { valid: false, reason: 'token_invalid' };
    }
    if (parsed.exp <= now.getTime()) return { valid: false, reason: 'token_expired' };
    return { valid: true, recipientHash: parsed.hash };
  } catch {
    return { valid: false, reason: 'token_invalid' };
  }
}

function unsubscribeUrl(email, secret, now) {
  const token = createUnsubscribeToken(email, secret, now);
  if (!token) return null;
  return `https://caidenscourage.com${UNSUBSCRIBE_PATH}?token=${encodeURIComponent(token)}`;
}

async function applyUnsubscribe(client, token, secret, now = new Date()) {
  const verified = verifyUnsubscribeToken(token, secret, now);
  if (!verified.valid) return { updated: false, reason: verified.reason };
  const existing = await client
    .from('adult_email_preferences')
    .select('recipient_identifier,unsubscribed_at')
    .eq('recipient_identifier', verified.recipientHash)
    .maybeSingle();
  if (existing?.error) return { updated: false, reason: 'preference_unavailable' };
  if (existing?.data?.unsubscribed_at) {
    return { updated: true, idempotent: true, reason: 'already_unsubscribed', unsubscribedAt: existing.data.unsubscribed_at };
  }
  const timestamp = now.toISOString();
  const write = existing?.data
    ? client.from('adult_email_preferences').update({
      marketing_consent: 'denied',
      unsubscribed_at: timestamp,
      consent_source: 'unsubscribe_link',
      suppression_reason: 'unsubscribe_link',
      updated_at: timestamp,
    }).eq('recipient_identifier', verified.recipientHash)
    : client.from('adult_email_preferences').insert({
      recipient_identifier: verified.recipientHash,
      marketing_consent: 'denied',
      unsubscribed_at: timestamp,
      consent_source: 'unsubscribe_link',
      suppression_reason: 'unsubscribe_link',
      updated_at: timestamp,
    });
  const result = await write;
  if (result?.error) return { updated: false, reason: 'preference_unavailable' };
  return { updated: true, idempotent: false, reason: 'unsubscribed', unsubscribedAt: timestamp };
}

module.exports = {
  TOKEN_TTL_MS,
  UNSUBSCRIBE_PATH,
  applyUnsubscribe,
  createUnsubscribeToken,
  hashRecipient,
  unsubscribeUrl,
  verifyUnsubscribeToken,
};
