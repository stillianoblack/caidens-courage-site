import { formatCourageFundAmount, parseCourageFundAmount } from '../courageFundAmounts';

describe('courage fund amounts', () => {
  test('formats whole-dollar and cent amounts', () => {
    expect(formatCourageFundAmount(10000)).toBe('$100');
    expect(formatCourageFundAmount(4999)).toBe('$49.99');
  });

  test('accepts amounts below $100 and custom values within provider limits', () => {
    expect(parseCourageFundAmount('25')).toEqual({ ok: true, cents: 2500 });
    expect(parseCourageFundAmount('$12.50')).toEqual({ ok: true, cents: 1250 });
    expect(parseCourageFundAmount('0.50')).toEqual({ ok: true, cents: 50 });
  });

  test('rejects invalid and unsupported amounts', () => {
    expect(parseCourageFundAmount('')).toEqual({ ok: false, reason: 'empty' });
    expect(parseCourageFundAmount('abc')).toEqual({ ok: false, reason: 'invalid' });
    expect(parseCourageFundAmount('0.49')).toEqual({ ok: false, reason: 'below_minimum' });
    expect(parseCourageFundAmount('10000.01')).toEqual({ ok: false, reason: 'above_maximum' });
  });
});
