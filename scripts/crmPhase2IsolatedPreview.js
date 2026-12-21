'use strict';

const http = require('http');
const { URL } = require('url');

const PORT = Number(process.env.CRM_PREVIEW_PORT || 8890);
const APP_ORIGIN = process.env.CRM_PREVIEW_APP_ORIGIN || 'http://127.0.0.1:3001';

const handlers = {
  'admin-session': require('../netlify/functions/admin-session').handler,
  'admin-crm': require('../netlify/functions/admin-crm').handler,
  'admin-engagement': require('../netlify/functions/admin-engagement').handler,
  'send-welcome-email': require('../netlify/functions/send-welcome-email').handler,
  'sync-kit-event': require('../netlify/functions/sync-kit-event').handler,
  'resend-webhook': require('../netlify/functions/resend-webhook').handler,
  'crm-scheduler': require('../netlify/functions/crm-scheduler').handler,
  'portal-engagement-dispatch': require('../netlify/functions/portal-engagement-dispatch').handler,
  'crm-engagement-scheduler': require('../netlify/functions/crm-engagement-scheduler').handler,
  'email-media-asset': require('../netlify/functions/email-media-asset').handler,
  'crm-lead-capture': require('../netlify/functions/crm-lead-capture').handler,
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function proxyToApp(req, res) {
  const target = new URL(req.url, APP_ORIGIN);
  const proxy = http.request({
    hostname: target.hostname,
    port: target.port,
    path: `${target.pathname}${target.search}`,
    method: req.method,
    headers: { ...req.headers, host: target.host },
  }, (upstream) => {
    res.writeHead(upstream.statusCode || 502, upstream.headers);
    upstream.pipe(res);
  });
  proxy.on('error', () => {
    res.writeHead(502, { 'Content-Type': 'text/plain' });
    res.end('Isolated app server is unavailable.');
  });
  req.pipe(proxy);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const match = url.pathname.match(/^\/\.netlify\/functions\/([^/]+)$/);
  if (!match) {
    proxyToApp(req, res);
    return;
  }
  const handler = handlers[match[1]];
  if (!handler) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'function_not_found' }));
    return;
  }
  const body = await readBody(req);
  const result = await handler({
    httpMethod: req.method,
    headers: req.headers,
    body,
    queryStringParameters: Object.fromEntries(url.searchParams.entries()),
    rawQuery: url.search.replace(/^\?/, ''),
  });
  res.writeHead(result.statusCode || 200, result.headers || { 'Content-Type': 'application/json' });
  if (result.isBase64Encoded) {
    res.end(Buffer.from(result.body || '', 'base64'));
    return;
  }
  res.end(result.body || '');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`CRM isolated preview listening on http://127.0.0.1:${PORT}`);
});
