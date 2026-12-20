import type {
  AdventureModuleInput,
  AdventureModuleRecord,
  AdventureModuleStatus,
  AdventureSpotRecord,
} from '../types/adventureModule';
import { buildDefaultAdventureModuleSeeds } from '../data/adventureModuleSeeds';
import type { AdventureVisibilityContext } from './adventureVisibility';
import { getFeaturedAdventure } from './getFeaturedAdventure';
import { isBlobPreviewUrl } from './adventureImageUpload';
import { resolveDefaultMonthNumber } from './adventureMonthService';
import { academyActorHeaders } from './academyActorHeaders';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { browserRuntimeHeaders } from './supabaseRuntimeContext';

export const ADVENTURE_ASSETS_BUCKET = 'adventure-assets';

function normalizeJsonArray<T>(value: unknown): T[] | null {
  if (!Array.isArray(value)) return null;
  return value as T[];
}

function normalizeHotspot(spot: AdventureSpotRecord): AdventureSpotRecord {
  return {
    ...spot,
    label_text: spot.label_text || spot.label || spot.mission_title,
    mission_subtitle: spot.mission_subtitle ?? spot.mission_description ?? null,
    position_x: spot.position_x ?? spot.x,
    position_y: spot.position_y ?? spot.y,
  };
}

function normalizeHotspots(value: unknown): AdventureSpotRecord[] | null {
  const rows = normalizeJsonArray<AdventureSpotRecord>(value);
  return rows?.map(normalizeHotspot) ?? null;
}

function optionalString(value: unknown): string | null {
  return value ? String(value) : null;
}

function optionalNumber(value: unknown): number | null {
  if (value == null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function optionalDbUrl(value: unknown): string | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed || isBlobPreviewUrl(trimmed)) return null;
  return trimmed;
}

function buildAdventurePayload(input: Partial<AdventureModuleInput>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (input.title !== undefined) payload.title = input.title.trim();
  if (input.subtitle !== undefined) payload.subtitle = input.subtitle?.trim() || null;
  if (input.description !== undefined) payload.description = input.description?.trim() || null;
  if (input.week_number !== undefined) payload.week_number = input.week_number;
  if (input.month_number !== undefined) payload.month_number = input.month_number;
  if (input.adventure_month_id !== undefined) {
    payload.adventure_month_id = input.adventure_month_id || null;
  }
  if (input.status !== undefined) payload.status = input.status;
  if (input.cta_text !== undefined) payload.cta_text = input.cta_text?.trim() || null;
  if (input.comic_thumbnail_url !== undefined) {
    const url = optionalDbUrl(input.comic_thumbnail_url);
    payload.comic_thumbnail_url = url;
    payload.thumbnail_image_url = url;
    payload.thumbnail_url = url;
  }
  if (input.map_background_url !== undefined) {
    payload.map_background_url = optionalDbUrl(input.map_background_url);
  }
  if (input.thumbnail_image_url !== undefined && input.comic_thumbnail_url === undefined) {
    const url = optionalDbUrl(input.thumbnail_image_url);
    payload.comic_thumbnail_url = url;
    payload.thumbnail_image_url = url;
    payload.thumbnail_url = url;
  }
  if (input.thumbnail_url !== undefined && input.comic_thumbnail_url === undefined) {
    const url = optionalDbUrl(input.thumbnail_url);
    payload.comic_thumbnail_url = url;
    payload.thumbnail_url = url;
    payload.thumbnail_image_url = url;
  }
  if (input.background_image_url !== undefined && input.map_background_url === undefined) {
    payload.map_background_url = optionalDbUrl(input.background_image_url);
  }
  if (input.reward_value !== undefined) payload.reward_value = input.reward_value;
  if (input.unlock_date !== undefined) payload.unlock_date = input.unlock_date || null;
  if (input.sort_order !== undefined) payload.sort_order = input.sort_order;
  if (input.preview_activities !== undefined) payload.preview_activities = input.preview_activities ?? [];
  if (input.hotspots !== undefined) payload.hotspots = (input.hotspots ?? []).map(normalizeHotspot);
  if (input.weekly_reward_name !== undefined) {
    payload.weekly_reward_name = input.weekly_reward_name?.trim() || null;
  }
  if (input.weekly_reward_type !== undefined) payload.weekly_reward_type = input.weekly_reward_type || null;
  if (input.weekly_reward_svg_url !== undefined) {
    payload.weekly_reward_svg_url = input.weekly_reward_svg_url?.trim() || null;
  }
  if (input.weekly_reward_image_url !== undefined) {
    payload.weekly_reward_image_url = input.weekly_reward_image_url?.trim() || null;
  }
  if (input.weekly_reward_description !== undefined) {
    payload.weekly_reward_description = input.weekly_reward_description?.trim() || null;
  }
  if (input.weekly_reward_rarity !== undefined) {
    payload.weekly_reward_rarity = input.weekly_reward_rarity?.trim() || null;
  }
  if (input.weekly_reward_coin_value !== undefined) {
    payload.weekly_reward_coin_value = input.weekly_reward_coin_value ?? 0;
  }
  if (input.coloring_page_pdf_url !== undefined) {
    payload.coloring_page_pdf_url = input.coloring_page_pdf_url?.trim() || null;
  }
  if (input.weekly_module_pdf_url !== undefined) {
    payload.weekly_module_pdf_url = input.weekly_module_pdf_url?.trim() || null;
  }
  if (input.comic_pdf_url !== undefined) payload.comic_pdf_url = input.comic_pdf_url?.trim() || null;
  if (input.certificate_pdf_or_image_url !== undefined) {
    payload.certificate_pdf_or_image_url = input.certificate_pdf_or_image_url?.trim() || null;
  }
  if (input.facilitator_kit_pdf_url !== undefined) {
    payload.facilitator_kit_pdf_url = input.facilitator_kit_pdf_url?.trim() || null;
  }
  if (input.is_live !== undefined) payload.is_live = Boolean(input.is_live);
  if (input.is_admin_preview !== undefined) payload.is_admin_preview = Boolean(input.is_admin_preview);
  if (input.is_featured !== undefined) payload.is_featured = Boolean(input.is_featured);
  return payload;
}

function normalizeRow(row: Record<string, unknown>): AdventureModuleRecord {
  const mapBackground =
    optionalString(row.map_background_url) ?? optionalString(row.background_image_url);
  const comicThumbnail =
    optionalString(row.comic_thumbnail_url) ??
    optionalString(row.thumbnail_url) ??
    optionalString(row.thumbnail_image_url);

  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    subtitle: row.subtitle ? String(row.subtitle) : null,
    description: row.description ? String(row.description) : null,
    week_number: Number(row.week_number ?? 0),
    month_number:
      row.month_number != null
        ? Number(row.month_number)
        : resolveDefaultMonthNumber(Number(row.week_number ?? 0)),
    adventure_month_id: optionalString(row.adventure_month_id),
    status: (row.status as AdventureModuleStatus) ?? 'draft',
    cta_text: row.cta_text ? String(row.cta_text) : null,
    interactive_header_url: mapBackground,
    comic_thumbnail_url: comicThumbnail,
    map_background_url: mapBackground,
    hero_image_url: mapBackground,
    thumbnail_image_url: comicThumbnail,
    thumbnail_url: comicThumbnail,
    background_image_url: mapBackground,
    reward_value: Number(row.reward_value ?? 0),
    unlock_date: row.unlock_date ? String(row.unlock_date) : null,
    sort_order: Number(row.sort_order ?? 0),
    preview_activities: normalizeJsonArray<string>(row.preview_activities),
    hotspots: normalizeHotspots(row.hotspots),
    weekly_reward_name:
      optionalString(row.weekly_reward_name) ?? optionalString(row.reward_name),
    weekly_reward_type:
      (optionalString(row.weekly_reward_type) ??
        optionalString(row.reward_type)) as AdventureModuleRecord['weekly_reward_type'],
    weekly_reward_svg_url:
      optionalString(row.weekly_reward_svg_url) ?? optionalString(row.reward_svg_url),
    weekly_reward_image_url:
      optionalString(row.weekly_reward_image_url) ?? optionalString(row.reward_image_url),
    weekly_reward_description: optionalString(row.weekly_reward_description),
    weekly_reward_rarity: optionalString(row.weekly_reward_rarity),
    weekly_reward_coin_value: optionalNumber(row.weekly_reward_coin_value),
    coloring_page_pdf_url: optionalString(row.coloring_page_pdf_url),
    weekly_module_pdf_url: optionalString(row.weekly_module_pdf_url),
    comic_pdf_url: optionalString(row.comic_pdf_url),
    certificate_pdf_or_image_url:
      optionalString(row.certificate_pdf_or_image_url) ?? optionalString(row.certificate_url),
    certificate_url:
      optionalString(row.certificate_url) ?? optionalString(row.certificate_pdf_or_image_url),
    facilitator_kit_pdf_url: optionalString(row.facilitator_kit_pdf_url),
    reward_svg_url: optionalString(row.reward_svg_url),
    reward_image_url: optionalString(row.reward_image_url),
    reward_name: optionalString(row.reward_name),
    reward_type: optionalString(row.reward_type),
    is_live: Boolean(row.is_live),
    is_admin_preview: Boolean(row.is_admin_preview),
    is_featured: Boolean(row.is_featured),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  };
}

function academyReadHeaders(): Record<string, string> {
  return { ...academyActorHeaders(), ...browserRuntimeHeaders() };
}

export async function uploadAuthorizedAdventureAsset(
  file: File,
  objectPath: string,
): Promise<{ url?: string; error?: string }> {
  if (!isSupabaseConfigured() || !supabase) {
    return { error: 'Supabase is not configured.' };
  }
  try {
    const response = await fetch('/.netlify/functions/academy-adventure-asset', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...academyReadHeaders() },
      body: JSON.stringify({
        path: objectPath,
        contentType: file.type || 'application/octet-stream',
        protected: objectPath.includes('facilitator_kit_pdf'),
      }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.token || !body?.path) {
      return { error: body?.code || 'Adventure upload is unavailable.' };
    }
    const bucket = body.bucket === 'protected-curriculum' ? 'protected-curriculum' : ADVENTURE_ASSETS_BUCKET;
    const uploaded = await supabase.storage
      .from(bucket)
      .uploadToSignedUrl(body.path, body.token, file, { upsert: true });
    if (uploaded.error) return { error: uploaded.error.message };
    if (bucket === 'protected-curriculum') {
      return { url: `protected-curriculum:${body.path}` };
    }
    const { data } = supabase.storage.from(ADVENTURE_ASSETS_BUCKET).getPublicUrl(body.path);
    return { url: data.publicUrl };
  } catch {
    return { error: 'Adventure upload is unavailable.' };
  }
}

async function fetchAcademyAdventures(scope: 'all' | 'family'): Promise<{
  modules: AdventureModuleRecord[];
  error?: string;
}> {
  try {
    const response = await fetch(`/.netlify/functions/academy-adventures?scope=${scope}`, {
      method: 'GET',
      credentials: 'include',
      headers: academyReadHeaders(),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.success || !Array.isArray(body.modules)) {
      return { modules: [], error: 'Adventure access is unavailable.' };
    }
    return {
      modules: body.modules.map((row: Record<string, unknown>) => normalizeRow(row)),
    };
  } catch {
    return { modules: [], error: 'Adventure access is unavailable.' };
  }
}

async function adminAdventureRequest(payload: Record<string, unknown>): Promise<{
  module?: AdventureModuleRecord;
  error?: string;
}> {
  try {
    const response = await fetch('/.netlify/functions/academy-adventures', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.success) {
      return { error: body?.code || 'Adventure access is unavailable.' };
    }
    return { module: body.module ? normalizeRow(body.module as Record<string, unknown>) : undefined };
  } catch {
    return { error: 'Adventure access is unavailable.' };
  }
}

export async function fetchAdventureModules(): Promise<{
  modules: AdventureModuleRecord[];
  error?: string;
}> {
  return fetchAcademyAdventures('all');
}

/** Family portal — active and scheduled adventures only. */
export async function fetchFamilyAdventureModules(): Promise<{
  modules: AdventureModuleRecord[];
  error?: string;
}> {
  return fetchAcademyAdventures('family');
}

/** Fetch family adventures and resolve the featured hero row for the current visibility context. */
export async function fetchFeaturedAdventure(
  ctx: AdventureVisibilityContext = {},
): Promise<{ adventure: AdventureModuleRecord | null; error?: string }> {
  const result = await fetchFamilyAdventureModules();
  if (result.error) {
    return { adventure: null, error: result.error };
  }
  return { adventure: getFeaturedAdventure(result.modules, ctx) };
}

export async function createAdventureModule(
  input: AdventureModuleInput,
): Promise<{ module?: AdventureModuleRecord; error?: string }> {
  const payload = {
    ...buildAdventurePayload(input),
    month_number: input.month_number ?? resolveDefaultMonthNumber(input.week_number),
  };
  const result = await adminAdventureRequest({ action: 'create', module: payload });
  if (result.error) console.error('[adventures] create failed:', result.error);
  return result;
}

export async function updateAdventureModule(
  id: string,
  input: Partial<AdventureModuleInput>,
): Promise<{ module?: AdventureModuleRecord; error?: string }> {
  const result = await adminAdventureRequest({
    action: 'update',
    id,
    module: buildAdventurePayload(input),
  });
  if (result.error) console.error('[adventures] update failed:', result.error);
  return result;
}

export async function archiveAdventureModule(id: string): Promise<{ error?: string }> {
  return updateAdventureModule(id, { status: 'archived' });
}

export async function scheduleAdventureModule(
  id: string,
  unlockDate: string,
): Promise<{ error?: string }> {
  const result = await updateAdventureModule(id, {
    status: 'scheduled',
    unlock_date: unlockDate,
  });
  return { error: result.error };
}

export async function scheduleAdventureForTomorrow(id: string): Promise<{ error?: string }> {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  return scheduleAdventureModule(id, tomorrow.toISOString());
}

/** Publish an adventure — sets active + live on family site. */
export async function publishAdventureModule(id: string): Promise<{ error?: string }> {
  const result = await updateAdventureModule(id, { status: 'active', is_live: true });
  return { error: result.error };
}

/** @deprecated Use publishAdventureModule — no longer demotes other published weeks. */
export async function setActiveAdventureModule(id: string): Promise<{ error?: string }> {
  return publishAdventureModule(id);
}

/** Set one adventure as the featured hero/header week; clears featured on all others. */
export async function setFeaturedAdventureModule(id: string): Promise<{ error?: string }> {
  const cleared = await adminAdventureRequest({ action: 'clearFeatured' });
  if (cleared.error) return { error: cleared.error };
  const result = await updateAdventureModule(id, { is_featured: true });
  return { error: result.error };
}

export async function fetchAdventureModuleById(
  id: string,
): Promise<{ module?: AdventureModuleRecord; error?: string }> {
  const result = await fetchAdventureModules();
  if (result.error) return { error: result.error };
  return { module: result.modules.find((module) => module.id === id.trim()) };
}

export type AdventureAssetUploadKind =
  | 'interactive_header'
  | 'comic_thumbnail'
  | 'map_background'
  | 'hero'
  | 'thumbnail'
  | 'background'
  | 'weekly_reward_svg'
  | 'weekly_reward_image'
  | 'coloring_page_pdf'
  | 'weekly_module_pdf'
  | 'comic_pdf'
  | 'certificate_pdf'
  | 'facilitator_kit_pdf';

export async function uploadAdventureAsset(
  file: File,
  adventureId: string,
  kind: AdventureAssetUploadKind,
): Promise<{ url?: string; error?: string }> {
  if (!isSupabaseConfigured() || !supabase) {
    return { error: 'Supabase is not configured.' };
  }

  const ext = file.name.split('.').pop() || 'png';
  return uploadAuthorizedAdventureAsset(file, `${adventureId}/${kind}-${Date.now()}.${ext}`);
}

export async function seedDefaultAdventureModules(): Promise<{ count: number; error?: string }> {
  const existing = await fetchAdventureModules();
  if (existing.error) return { count: 0, error: existing.error };

  const seeds = buildDefaultAdventureModuleSeeds();
  let count = 0;

  for (const seed of seeds) {
    const match = existing.modules.find((module) => module.week_number === seed.week_number);
    const result = match
      ? await updateAdventureModule(match.id, seed)
      : await createAdventureModule(seed);
    if (result.error) return { count, error: result.error };
    count += 1;
  }

  return { count };
}

export { getFeaturedAdventure, logFeaturedAdventureDiagnostics } from './getFeaturedAdventure';

/** @deprecated Use getFeaturedAdventure — status=active is no longer exclusive. */
export function resolveActiveAdventureModule(
  modules: AdventureModuleRecord[],
): AdventureModuleRecord | null {
  return getFeaturedAdventure(modules);
}
