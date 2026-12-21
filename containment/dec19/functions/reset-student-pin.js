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
    error: 'PIN reset is temporarily unavailable.',
    code: 'pin_reset_disabled',
  }, 403);
};
