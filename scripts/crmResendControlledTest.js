'use strict';

/**
 * Controlled Resend test harness.
 * Does not send unless CRM_RESEND_TEST_APPROVED=true and the recipient matches
 * CRM_AUTHORIZED_TEST_INBOX exactly. Never send to customers from this script.
 */

const authorized = String(process.env.CRM_AUTHORIZED_TEST_INBOX || '').trim().toLowerCase();
const approved = process.env.CRM_RESEND_TEST_APPROVED === 'true';
const requested = String(process.argv[2] || '').trim().toLowerCase();

if (!authorized) {
  console.error('Set CRM_AUTHORIZED_TEST_INBOX to the explicitly authorized test inbox.');
  process.exit(1);
}
if (!approved) {
  console.error('Refusing to send. Set CRM_RESEND_TEST_APPROVED=true only after explicit approval.');
  process.exit(1);
}
if (!requested || requested !== authorized) {
  console.error('Recipient must match the authorized test inbox exactly.');
  process.exit(1);
}
if (!process.env.RESEND_API_KEY) {
  console.error('RESEND_API_KEY is not configured.');
  process.exit(1);
}

console.log(JSON.stringify({
  ready: true,
  inbox: authorized,
  sendsEnabled: false,
  note: 'Harness checks passed. Live send still requires a separate operator action after approval.',
}, null, 2));
