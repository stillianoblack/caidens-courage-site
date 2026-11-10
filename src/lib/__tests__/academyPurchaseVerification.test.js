const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {
  createMemoryPurchaseStore,
  hashPurchaseCode,
} = require('../../../netlify/functions/_lib/academyPurchaseVerification');

const KEY = 'unit-test-purchase-code-key';
const CODE = '12345678';

describe('purchase verification code hashing', () => {
  test('uses a keyed HMAC and omits the server secret from the hash', () => {
    const hash = hashPurchaseCode(CODE, { ACADEMY_CLAIM_CODE_KEY: KEY });
    const unsalted = crypto.createHash('sha256').update(CODE).digest('hex');
    const otherKey = hashPurchaseCode(CODE, { ACADEMY_CLAIM_CODE_KEY: 'another-unit-test-key' });

    expect(hash).toHaveLength(64);
    expect(hash).not.toBe(unsalted);
    expect(hash).not.toBe(otherKey);
    expect(hash).not.toContain(KEY);
    expect(hash).toBe(hashPurchaseCode(CODE, { ACADEMY_CLAIM_CODE_KEY: KEY }));
  });

  test('refuses to hash a code without the server key', () => {
    expect(() => hashPurchaseCode(CODE, {})).toThrow('purchase_code_key_unavailable');
    expect(() => hashPurchaseCode(CODE, { ACADEMY_CLAIM_CODE_KEY: '' })).toThrow('purchase_code_key_unavailable');
  });
});

describe('purchase verification email rate limit', () => {
  test('concurrent sends for different claims on one email stay within three per hour', async () => {
    const store = createMemoryPurchaseStore();
    const now = new Date('2026-11-09T15:00:00.000Z');
    const results = await Promise.all([1, 2, 3, 4].map((number) => store.issue({
      claimId: `claim-${number}`,
      email: 'parent@example.com',
      codeHash: `${number}`.padEnd(64, 'a'),
      now: new Date(now.getTime() + number * 1000),
    })));

    expect(results.filter((result) => result === 'issued')).toHaveLength(3);
    expect(results.filter((result) => result === 'resend_limited')).toHaveLength(1);
    expect(store.rows).toHaveLength(3);
    expect(new Set(store.rows.map((row) => row.claimId)).size).toBe(3);
  });

  test('a different purchase email keeps its own hourly allowance', async () => {
    const store = createMemoryPurchaseStore();
    const now = new Date('2026-11-09T15:00:00.000Z');
    const shared = [1, 2, 3].map((number) => store.issue({
      claimId: `shared-${number}`,
      email: 'parent@example.com',
      codeHash: `s${number}`.padEnd(64, 'b'),
      now: new Date(now.getTime() + number * 1000),
    }));
    const other = store.issue({
      claimId: 'other-claim',
      email: 'other@example.com',
      codeHash: 'c'.repeat(64),
      now: new Date(now.getTime() + 4000),
    });
    const results = await Promise.all([...shared, other]);

    expect(results.slice(0, 3).every((result) => result === 'issued')).toBe(true);
    expect(results[3]).toBe('issued');
  });
});

describe('purchase verification migration', () => {
  const sql = fs.readFileSync(
    path.join(__dirname, '../../../supabase/migrations/20261109_academy_purchase_verification.sql'),
    'utf8',
  );

  test('locks the purchase email before counting or inserting codes', () => {
    const lockAt = sql.indexOf('pg_advisory_xact_lock');
    const countAt = sql.indexOf('into recent_count');
    const insertAt = sql.indexOf('insert into public.academy_purchase_verifications');
    expect(lockAt).toBeGreaterThan(0);
    expect(countAt).toBeGreaterThan(lockAt);
    expect(insertAt).toBeGreaterThan(countAt);
    expect(sql).toContain("hashtext('academy_purchase_verification')");
    expect(sql).toContain('interval \'10 minutes\'');
    expect(sql).toContain('interval \'60 seconds\'');
    expect(sql).toContain('recent_count >= 3');
    expect(sql).toContain('attempt_count <= 5');
    expect(sql).toContain('consumed_at is null');
    expect(sql).not.toMatch(/\b(drop|delete|truncate)\b/i);
  });

  test('creates only the purchase verification objects and keeps them service-role only', () => {
    expect(sql).toContain('create table if not exists public.academy_purchase_verifications');
    expect(sql).toContain('academy_purchase_verifications_claim_created_idx');
    expect(sql).toContain('issue_academy_purchase_code');
    expect(sql).toContain('consume_academy_purchase_code');
    expect(sql).toContain('revoke_academy_purchase_code');
    expect(sql).toContain('enable row level security');
    expect(sql).toContain('revoke all on table public.academy_purchase_verifications from public, anon, authenticated');
    expect(sql).toContain('grant select, insert, update on table public.academy_purchase_verifications to service_role');
    expect(sql).not.toContain('grant delete');
    expect(sql).not.toContain('grant execute on function public.issue_academy_purchase_code(uuid, text, timestamptz) to anon');
    expect(sql.match(/create table/gi)).toHaveLength(1);
    expect(sql).not.toContain('customer_email text');
    expect(sql).not.toContain('code text');
  });
});
