function pushNotificationsEnabled() {
  return process.env.PUSH_NOTIFICATIONS_ENABLED === 'true';
}

function pushDisabledResponse(jsonResponse) {
  return jsonResponse({
    ok: false,
    skipped: true,
    code: 'push_disabled',
    error: 'Push notifications are disabled for this release.',
  }, 403);
}

module.exports = {
  pushDisabledResponse,
  pushNotificationsEnabled,
};
