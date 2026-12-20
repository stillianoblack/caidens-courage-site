const {
  applyUnsubscribe,
  createUnsubscribeToken,
  hashRecipient,
  verifyUnsubscribeToken,
} = require('../../../netlify/functions/_lib/engagementPreferences');
const { handleUnsubscribe } = require('../../../netlify/functions/engagement-unsubscribe');

const SECRET = 'test-unsubscribe-secret';
const NOW = new Date('2026-11-17T18:00:00Z');

function memoryClient(rows = []) {
  const updates = [];
  return {
    updates,
    rows,
    from() {
      return {
        select() {
          return {
            eq(column, value) {
              return {
                maybeSingle: async () => ({
                  data: rows.find((row) => row[column] === value) || null,
                  error: null,
                }),
              };
            },
          };
        },
        update(patch) {
          return {
            eq: async (column, value) => {
              updates.push(value);
              const row = rows.find((item) => item[column] === value);
              if (row) Object.assign(row, patch);
              return { error: null };
            },
          };
        },
        insert(row) {
          rows.push(row);
          return Promise.resolve({ error: null });
        },
      };
    },
  };
}

describe('unsubscribe tokens', () => {
  test('accepts a valid token and rejects tampered, expired, and forged tokens', async () => {
    const email = 'adult@example.com';
    const token = createUnsubscribeToken(email, SECRET, NOW);
    expect(verifyUnsubscribeToken(token, SECRET, NOW)).toMatchObject({
      valid: true,
      recipientHash: hashRecipient(email),
    });
    const [payload, signature] = token.split('.');
    expect(verifyUnsubscribeToken(`${payload}.${signature.slice(0, -1)}x`, SECRET, NOW).reason).toBe('token_invalid');
    const expired = createUnsubscribeToken(email, SECRET, new Date('2020-01-01T00:00:00Z'));
    expect(verifyUnsubscribeToken(expired, SECRET, NOW).reason).toBe('token_expired');
    const forgedPayload = Buffer.from(JSON.stringify({
      hash: hashRecipient('other@example.com'),
      exp: NOW.getTime() + 1000,
    })).toString('base64url');
    expect(verifyUnsubscribeToken(`${forgedPayload}.${signature}`, SECRET, NOW).reason).toBe('token_invalid');
  });

  test('preserves the first unsubscribe time and does not reveal an address', async () => {
    const email = 'adult@example.com';
    const client = memoryClient();
    const token = createUnsubscribeToken(email, SECRET, NOW);
    const first = await applyUnsubscribe(client, token, SECRET, NOW);
    const later = await applyUnsubscribe(client, token, SECRET, new Date('2026-11-18T18:00:00Z'));
    expect(first.idempotent).toBe(false);
    expect(later).toMatchObject({ updated: true, idempotent: true, unsubscribedAt: first.unsubscribedAt });
    expect(client.updates).toEqual([]);
    expect(client.rows).toHaveLength(1);
    expect(client.rows[0].recipient_identifier).toBe(hashRecipient(email));
    expect(JSON.stringify(client.rows)).not.toContain(email);

    const response = await handleUnsubscribe(
      { httpMethod: 'POST', body: JSON.stringify({ token }) },
      { env: { ENGAGEMENT_UNSUBSCRIBE_SECRET: SECRET }, client, now: NOW },
    );
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ unsubscribed: true, idempotent: true });
    expect(response.body).not.toMatch(/@|set-cookie|portal|premium/i);
    expect(response.headers['Set-Cookie']).toBeUndefined();
  });

  test('uses the same response for an invalid token and stays unconfigured without a secret', async () => {
    const missing = await handleUnsubscribe({ httpMethod: 'GET' }, { env: {}, client: memoryClient() });
    expect(missing.statusCode).toBe(503);
    const invalid = await handleUnsubscribe(
      { httpMethod: 'GET', queryStringParameters: { token: 'forged.token' } },
      { env: { ENGAGEMENT_UNSUBSCRIBE_SECRET: SECRET }, client: memoryClient(), now: NOW },
    );
    expect(invalid.statusCode).toBe(400);
    expect(JSON.parse(invalid.body)).toEqual({ error: 'token_invalid' });
  });
});
