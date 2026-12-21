const {
  authenticateCredentials,
  clearSessionCookie,
  correlationId,
  issueAdminToken,
  json,
  requireAdmin,
  sessionCookie,
} = require('./_lib/adminAuth');
const { validateClientRuntime } = require('./_lib/supabaseRuntime');

exports.handler = async (event) => {
  const id = correlationId(event);
  if (!validateClientRuntime(event)) {
    return json(503, { error: 'Runtime context mismatch.' }, id);
  }
  if (event.httpMethod === 'POST') {
    let payload;
    try {
      payload = JSON.parse(event.body || '{}');
    } catch {
      return json(400, { error: 'Sign-in information is invalid.' }, id);
    }
    const auth = authenticateCredentials(payload.email, payload.passcode);
    if (!auth.configured) {
      console.error('[ADMIN_AUTH_CONFIG_MISSING]', { correlationId: id });
      return json(503, { error: 'Admin sign-in is unavailable.' }, id);
    }
    if (!auth.valid) return json(403, { error: 'Admin access denied.' }, id);
    const response = json(200, { authenticated: true }, id);
    response.headers['Set-Cookie'] = sessionCookie(issueAdminToken(auth.credentials.passcode));
    return response;
  }

  if (event.httpMethod === 'GET') {
    const isolatedClient = (process.env.CRM_ISOLATED_PREVIEW === 'true' || process.env.LOCAL_SUPABASE_ISOLATED === 'true')
      ? { from() { throw new Error('database_not_permitted'); } }
      : undefined;
    const auth = await requireAdmin(event, isolatedClient);
    if (auth.response) return auth.response;
    return json(200, { authenticated: true }, auth.context.correlationId);
  }

  if (event.httpMethod === 'DELETE') {
    const response = json(200, { authenticated: false }, id);
    response.headers['Set-Cookie'] = clearSessionCookie();
    return response;
  }

  return json(405, { error: 'Method not allowed.' }, id);
};
