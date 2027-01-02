import {
  COURAGE_FUND_MAX_CENTS,
  COURAGE_FUND_MIN_CENTS,
} from '../config/courageFund';

export function formatCourageFundAmount(cents: number): string {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100);
}

export function parseCourageFundAmount(value: string): { ok: true; cents: number } | { ok: false; reason: string } {
  const trimmed = value.trim().replace(/[$,]/g, '');
  if (!trimmed) return { ok: false, reason: 'empty' };
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return { ok: false, reason: 'invalid' };
  const cents = Math.round(Number(trimmed) * 100);
  if (!Number.isInteger(cents)) return { ok: false, reason: 'invalid' };
  if (cents < COURAGE_FUND_MIN_CENTS) return { ok: false, reason: 'below_minimum' };
  if (cents > COURAGE_FUND_MAX_CENTS) return { ok: false, reason: 'above_maximum' };
  return { ok: true, cents };
}
