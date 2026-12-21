function jsonResponse(body, status) {
  return {
    statusCode: status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(body),
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }
  return jsonResponse({
    ok: false,
    skipped: true,
    code: 'push_disabled',
    error: 'Push notifications are disabled for this release.',
  }, 403);
};
