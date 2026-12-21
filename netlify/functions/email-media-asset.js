'use strict';

const { getIsolatedStore, isolatedPreviewEnabled } = require('./_lib/crmPhase2Store');
const {
  ensureEmailMediaLibrary,
  readEmailAsset,
} = require('./_lib/crmEmailMediaStore');

function queryValue(event, key) {
  return event?.queryStringParameters?.[key]
    || new URLSearchParams(event?.rawQuery || '').get(key)
    || null;
}

function textResponse(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store, max-age=0' },
    body: JSON.stringify(body),
  };
}

async function handleEmailMediaAsset(event, deps = {}) {
  if (event.httpMethod !== 'GET') return textResponse(405, { error: 'method_not_allowed' });
  const env = deps.env || process.env;
  const assetId = String(queryValue(event, 'assetId') || '');
  const version = Number(queryValue(event, 'version') || 1);
  if (!/^[a-z0-9-]+$/.test(assetId) || !Number.isInteger(version) || version < 1) {
    return textResponse(400, { error: 'invalid_asset' });
  }

  let library = deps.library;
  if (!library) {
    if (!(isolatedPreviewEnabled(env) || deps.forceIsolated === true)) {
      return textResponse(404, { error: 'asset_not_found' });
    }
    const store = deps.store || getIsolatedStore();
    library = await ensureEmailMediaLibrary(store, { env });
  }

  const file = readEmailAsset(library, assetId, version, env);
  if (!file) return textResponse(404, { error: 'asset_not_found' });
  return {
    statusCode: 200,
    isBase64Encoded: true,
    headers: {
      'Content-Type': file.mime,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
    body: file.buffer.toString('base64'),
  };
}

exports.handler = function emailMediaAsset(event) {
  return handleEmailMediaAsset(event);
};

exports.handleEmailMediaAsset = handleEmailMediaAsset;
