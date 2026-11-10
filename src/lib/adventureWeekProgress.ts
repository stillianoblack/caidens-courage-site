import { readPlayerRecords } from './playerRecordApi';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { hasFamilyCompatibilitySession } from './familyPortalChildrenApi';
import { fetchFamilyCompatibilityChildProgress } from './familyChildProgressApi';

function weekNumberFromId(weekId: string): number | null {
  const match = /^week-(\d+)$/.exec(weekId.trim());
  if (!match) return null;
  const week = Number.parseInt(match[1], 10);
  return Number.isFinite(week) && week > 0 ? week : null;
}

export async function fetchCompletedMissionIdsByWeek(
  participantId: string,
): Promise<Record<number, string[]>> {
  if (!participantId.trim() || !isSupabaseConfigured() || !supabase) {
    return {};
  }

  let data: Array<{ week_id: string | null; mission_id: string | null }> | null = null;
  if (hasFamilyCompatibilitySession()) {
    data = await fetchFamilyCompatibilityChildProgress(participantId.trim());
  } else {
    const records = await readPlayerRecords(participantId.trim());
    if (!records) {
      console.error('[ADVENTURE_WEEK_PROGRESS] fetch failed: player_record_unavailable');
      throw new Error('player_record_unavailable');
    }
    data = records.progress;
  }

  const grouped: Record<number, string[]> = {};
  for (const row of data ?? []) {
    const week = weekNumberFromId(String(row.week_id ?? ''));
    const missionId = row.mission_id ? String(row.mission_id) : '';
    if (!week || !missionId) continue;
    if (!grouped[week]) grouped[week] = [];
    if (!grouped[week].includes(missionId)) grouped[week].push(missionId);
  }

  return grouped;
}
