const fs = require('fs');
const path = require('path');
const { handleEngagement } = require('../../../netlify/functions/admin-engagement');
const { handleAudience } = require('../../../netlify/functions/admin-stripe-purchaser-audience');
const { handleUnsubscribe } = require('../../../netlify/functions/engagement-unsubscribe');
const { handler: editProgram } = require('../../../netlify/functions/admin-pilot-program-edit');

const FUNCTIONS_DIR = path.join(process.cwd(), 'netlify/functions');

function listCandidateFunctions() {
  return fs.readdirSync(FUNCTIONS_DIR)
    .filter((name) => name.endsWith('.js'))
    .map((name) => name.replace(/\.js$/, ''))
    .sort();
}

describe('restored production functions', () => {
  test('candidate inventory includes the four previously missing production functions', () => {
    const names = listCandidateFunctions();
    expect(names).toEqual(expect.arrayContaining([
      'admin-engagement',
      'admin-pilot-program-edit',
      'admin-stripe-purchaser-audience',
      'engagement-unsubscribe',
      'admin-crm',
      'resend-webhook',
      'crm-scheduler',
      'crm-engagement-scheduler',
      'portal-engagement-dispatch',
      'email-media-asset',
      'crm-lead-capture',
    ]));
    expect(names).toEqual(expect.arrayContaining([
      'courage-fund-checkout',
      'courage-fund-verify',
      'courage-fund-certificate',
      'courage-fund-stripe-webhook',
    ]));
    expect(names).toHaveLength(74);
  });

  test('engagement sends stay disabled and live reads require admin', async () => {
    const denied = await handleEngagement({ httpMethod: 'GET' }, {
      requireAdmin: async () => ({ response: { statusCode: 401, body: '{}' } }),
    });
    expect(denied.statusCode).toBe(401);

    const post = await handleEngagement({ httpMethod: 'POST' }, {
      requireAdmin: async () => ({ context: { ok: true } }),
    });
    expect(post.statusCode).toBe(405);
    expect(JSON.parse(post.body)).toMatchObject({ error: 'sends_disabled', approved: false });

    const demo = await handleEngagement({ httpMethod: 'GET' }, {
      requireAdmin: async () => ({ context: { ok: true } }),
    });
    expect(demo.statusCode).toBe(200);
    expect(JSON.parse(demo.body)).toMatchObject({ mode: 'demo', sendsEnabled: false, grantPremium: false });
  });

  test('historical purchaser audience stays GET-only and rejects payment-link query params', async () => {
    const post = await handleAudience({ httpMethod: 'POST' });
    expect(post.statusCode).toBe(405);

    const queried = await handleAudience({
      httpMethod: 'GET',
      queryStringParameters: { payment_link: 'plink_example' },
    }, {
      requireAdmin: async () => ({ context: { ok: true } }),
      resolveServerRole: () => 'super_admin',
    });
    expect(queried.statusCode).toBe(400);
    expect(JSON.parse(queried.body).error).toBe('unknown_payment_link');
  });

  test('unsubscribe fails closed without a configured secret', async () => {
    const response = await handleUnsubscribe({ httpMethod: 'GET', queryStringParameters: { token: 'x' } }, {
      env: {},
      client: { from() { throw new Error('should_not_write'); } },
    });
    expect(response.statusCode).toBe(503);
    expect(JSON.parse(response.body).error).toBe('unsubscribe_not_configured');
  });

  test('program edit remains admin-only', async () => {
    const response = await editProgram({ httpMethod: 'GET' });
    expect(response.statusCode).toBe(405);
  });
});
