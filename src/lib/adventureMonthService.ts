import { DEFAULT_ADVENTURE_MONTH_SEEDS } from '../data/adventureMonthSeeds';
import type { AdventureMonthInput, AdventureMonthRecord, CertificateAssetType } from '../types/adventureMonth';
import { normalizeReleaseMode } from './weekAvailability';
import { uploadAuthorizedAdventureAsset } from './adventureModuleService';
import { academyActorHeaders } from './academyActorHeaders';
import { isBlobPreviewUrl } from './adventureImageUpload';

const WEEKS_PER_MONTH_DEFAULT = 4;

export function resolveDefaultMonthNumber(weekNumber: number): number {
  if (weekNumber <= 0) return 1;
  return Math.max(1, Math.ceil(weekNumber / WEEKS_PER_MONTH_DEFAULT));
}

export function formatAdventureMonthLabel(month: Pick<AdventureMonthRecord, 'month_number' | 'month_title'>): string {
  return `Month ${month.month_number}: ${month.month_title}`;
}

function optionalString(value: unknown): string | null {
  return value ? String(value) : null;
}

function optionalNumber(value: unknown, fallback = 0): number {
  if (value == null || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeMonthRow(row: Record<string, unknown>): AdventureMonthRecord {
  return {
    id: String(row.id ?? `fallback-month-${row.month_number}`),
    month_number: Number(row.month_number ?? 0),
    month_title: String(row.month_title ?? ''),
    month_subtitle: optionalString(row.month_subtitle),
    month_description: optionalString(row.month_description),
    month_hero_image_url: optionalString(row.month_hero_image_url),
    certificate_title: optionalString(row.certificate_title),
    certificate_reward_name: optionalString(row.certificate_reward_name),
    certificate_required_weeks: optionalNumber(row.certificate_required_weeks, 4),
    certificate_asset_url: optionalString(row.certificate_asset_url),
    certificate_asset_type:
      (optionalString(row.certificate_asset_type) as CertificateAssetType | null) ?? 'image',
    is_published: Boolean(row.is_published),
    release_mode: normalizeReleaseMode(optionalString(row.release_mode)),
    release_interval_days:
      row.release_interval_days == null || row.release_interval_days === ''
        ? null
        : optionalNumber(row.release_interval_days, 0) || null,
    release_start_at: optionalString(row.release_start_at),
    sort_order: optionalNumber(row.sort_order, Number(row.month_number ?? 0)),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  };
}

function fallbackMonthsFromSeeds(): AdventureMonthRecord[] {
  const now = new Date().toISOString();
  return DEFAULT_ADVENTURE_MONTH_SEEDS.map((seed) => ({
    id: `fallback-month-${seed.month_number}`,
    month_number: seed.month_number,
    month_title: seed.month_title,
    month_subtitle: seed.month_subtitle ?? null,
    month_description: seed.month_description ?? null,
    month_hero_image_url: null,
    certificate_title: seed.certificate_title ?? null,
    certificate_reward_name: seed.certificate_reward_name ?? null,
    certificate_required_weeks: seed.certificate_required_weeks ?? 4,
    certificate_asset_url: null,
    certificate_asset_type: 'image' as const,
    is_published: Boolean(seed.is_published),
    release_mode: seed.release_mode ?? 'all_available',
    release_interval_days: seed.release_interval_days ?? null,
    release_start_at: seed.release_start_at ?? null,
    sort_order: seed.sort_order ?? seed.month_number,
    created_at: now,
    updated_at: now,
  }));
}

function buildMonthPayload(input: Partial<AdventureMonthInput>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (input.month_number !== undefined) payload.month_number = input.month_number;
  if (input.month_title !== undefined) payload.month_title = input.month_title.trim();
  if (input.month_subtitle !== undefined) payload.month_subtitle = input.month_subtitle?.trim() || null;
  if (input.month_description !== undefined) {
    payload.month_description = input.month_description?.trim() || null;
  }
  if (input.month_hero_image_url !== undefined) {
    const url = input.month_hero_image_url?.trim() || null;
    payload.month_hero_image_url = url && !isBlobPreviewUrl(url) ? url : null;
  }
  if (input.certificate_title !== undefined) {
    payload.certificate_title = input.certificate_title?.trim() || null;
  }
  if (input.certificate_reward_name !== undefined) {
    payload.certificate_reward_name = input.certificate_reward_name?.trim() || null;
  }
  if (input.certificate_required_weeks !== undefined) {
    payload.certificate_required_weeks = Math.max(1, input.certificate_required_weeks);
  }
  if (input.certificate_asset_url !== undefined) {
    const url = input.certificate_asset_url?.trim() || null;
    payload.certificate_asset_url = url && !isBlobPreviewUrl(url) ? url : null;
  }
  if (input.certificate_asset_type !== undefined) {
    payload.certificate_asset_type = input.certificate_asset_type || 'image';
  }
  if (input.is_published !== undefined) payload.is_published = Boolean(input.is_published);
  if (input.release_mode !== undefined) {
    payload.release_mode = normalizeReleaseMode(input.release_mode);
  }
  if (input.release_interval_days !== undefined) {
    payload.release_interval_days =
      input.release_interval_days == null ? null : Math.max(1, input.release_interval_days);
  }
  if (input.release_start_at !== undefined) {
    payload.release_start_at = input.release_start_at?.trim() || null;
  }
  if (input.sort_order !== undefined) payload.sort_order = input.sort_order;
  return payload;
}

async function requestAdventureMonths(scope: 'all' | 'family'): Promise<{
  months: AdventureMonthRecord[];
  error?: string;
  fromFallback?: boolean;
}> {
  try {
    const response = await fetch(`/.netlify/functions/academy-adventure-months?scope=${scope}`, {
      method: 'GET',
      credentials: 'include',
      headers: academyActorHeaders(),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.success || !Array.isArray(body.months)) {
      return { months: fallbackMonthsFromSeeds(), fromFallback: true };
    }
    if (!body.months.length) return { months: fallbackMonthsFromSeeds(), fromFallback: true };
    return { months: body.months.map((row: Record<string, unknown>) => normalizeMonthRow(row)) };
  } catch {
    return { months: fallbackMonthsFromSeeds(), fromFallback: true };
  }
}

async function adminMonthRequest(payload: Record<string, unknown>): Promise<{
  month?: AdventureMonthRecord;
  error?: string;
}> {
  try {
    const response = await fetch('/.netlify/functions/academy-adventure-months', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.success) return { error: body?.code || 'Month access is unavailable.' };
    return { month: body.month ? normalizeMonthRow(body.month as Record<string, unknown>) : undefined };
  } catch {
    return { error: 'Month access is unavailable.' };
  }
}

export async function fetchAdventureMonths(): Promise<{
  months: AdventureMonthRecord[];
  error?: string;
  fromFallback?: boolean;
}> {
  return requestAdventureMonths('all');
}

export async function fetchFamilyAdventureMonths(): Promise<{
  months: AdventureMonthRecord[];
  error?: string;
  fromFallback?: boolean;
}> {
  const result = await requestAdventureMonths('family');
  return {
    ...result,
    months: result.months.filter((month) => month.is_published || month.id.startsWith('fallback-')),
  };
}

export async function updateAdventureMonth(
  id: string,
  input: Partial<AdventureMonthInput>,
): Promise<{ month?: AdventureMonthRecord; error?: string }> {
  if (id.startsWith('fallback-')) {
    if (process.env.NODE_ENV === 'development') {
      console.warn(
        '[ADVENTURE_MONTHS] Month metadata not persisted — run supabase/adventure_months_migration.sql.',
        input,
      );
    }
    return { error: 'Run supabase/adventure_months_migration.sql to enable month editing.' };
  }

  const result = await adminMonthRequest({ action: 'update', id, month: buildMonthPayload(input) });
  return { month: result.month, error: result.error };
}

export async function seedDefaultAdventureMonths(): Promise<{ count: number; error?: string }> {
  const existing = await fetchAdventureMonths();
  if (existing.error) return { count: 0, error: existing.error };
  let count = 0;
  for (const seed of DEFAULT_ADVENTURE_MONTH_SEEDS) {
    const match = existing.months.find((month) => month.month_number === seed.month_number && !month.id.startsWith('fallback-'));
    const payload = buildMonthPayload(seed);
    const result = match
      ? await adminMonthRequest({ action: 'update', id: match.id, month: payload })
      : await adminMonthRequest({ action: 'create', month: payload });
    if (result.error) return { count, error: result.error };
    count += 1;
  }
  return { count };
}

export type AdventureMonthAssetKind = 'month_hero' | 'certificate_asset';

export async function uploadAdventureMonthAsset(
  file: File,
  monthId: string,
  kind: AdventureMonthAssetKind = 'month_hero',
): Promise<{ url?: string; error?: string }> {
  const ext = file.name.split('.').pop() || 'png';
  return uploadAuthorizedAdventureAsset(file, `months/${monthId}/${kind}-${Date.now()}.${ext}`);
}

export function resolveMonthForWeek(
  weekNumber: number,
  months: AdventureMonthRecord[],
  monthNumberHint?: number | null,
): AdventureMonthRecord | null {
  const targetMonthNumber = monthNumberHint ?? resolveDefaultMonthNumber(weekNumber);
  return months.find((month) => month.month_number === targetMonthNumber) ?? null;
}

export function groupModulesByMonth<T extends { week_number: number; month_number?: number | null; sort_order: number }>(
  modules: T[],
  months: AdventureMonthRecord[],
): Array<{ month: AdventureMonthRecord; modules: T[] }> {
  const monthByNumber = new Map(months.map((month) => [month.month_number, month]));
  const grouped = new Map<number, T[]>();

  for (const module of modules) {
    const monthNumber = module.month_number ?? resolveDefaultMonthNumber(module.week_number);
    const bucket = grouped.get(monthNumber) ?? [];
    bucket.push(module);
    grouped.set(monthNumber, bucket);
  }

  const sortedMonthNumbers = Array.from(grouped.keys()).sort((a, b) => a - b);

  return sortedMonthNumbers.map((monthNumber) => {
    const month =
      monthByNumber.get(monthNumber) ??
      ({
        id: `fallback-month-${monthNumber}`,
        month_number: monthNumber,
        month_title: `Month ${monthNumber}`,
        month_subtitle: null,
        month_description: null,
        month_hero_image_url: null,
        certificate_title: null,
        certificate_reward_name: null,
        certificate_required_weeks: 4,
        certificate_asset_url: null,
        certificate_asset_type: 'image',
        is_published: false,
        release_mode: 'all_available',
        release_interval_days: null,
        release_start_at: null,
        sort_order: monthNumber,
        created_at: '',
        updated_at: '',
      } satisfies AdventureMonthRecord);

    const monthModules = [...(grouped.get(monthNumber) ?? [])].sort(
      (a, b) => a.sort_order - b.sort_order || a.week_number - b.week_number,
    );

    return { month, modules: monthModules };
  });
}
