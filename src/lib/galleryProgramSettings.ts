export type GalleryProgramSettings = {
  programGalleryEnabled: boolean;
  communityGallerySharing: boolean;
  allowFamilySubmit: boolean;
  requireFacilitatorApproval: boolean;
};

export const DEFAULT_GALLERY_PROGRAM_SETTINGS: GalleryProgramSettings = {
  programGalleryEnabled: true,
  communityGallerySharing: false,
  allowFamilySubmit: true,
  requireFacilitatorApproval: true,
};

const STORAGE_PREFIX = 'facilitator_gallery_settings_';

function storageKey(programCode: string): string {
  return `${STORAGE_PREFIX}${programCode.trim()}`;
}

export function readGalleryProgramSettingsLocal(programCode: string): GalleryProgramSettings {
  if (!programCode.trim() || typeof window === 'undefined') {
    return DEFAULT_GALLERY_PROGRAM_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(storageKey(programCode));
    if (!raw) return DEFAULT_GALLERY_PROGRAM_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GalleryProgramSettings>;
    return {
      programGalleryEnabled: parsed.programGalleryEnabled ?? true,
      communityGallerySharing: parsed.communityGallerySharing ?? false,
      allowFamilySubmit: parsed.allowFamilySubmit ?? true,
      requireFacilitatorApproval: parsed.requireFacilitatorApproval ?? true,
    };
  } catch {
    return DEFAULT_GALLERY_PROGRAM_SETTINGS;
  }
}

export function writeGalleryProgramSettingsLocal(
  programCode: string,
  settings: GalleryProgramSettings,
): void {
  if (!programCode.trim() || typeof window === 'undefined') return;
  window.localStorage.setItem(storageKey(programCode), JSON.stringify(settings));
}

export async function fetchGalleryProgramSettings(
  programCode: string,
): Promise<GalleryProgramSettings> {
  return readGalleryProgramSettingsLocal(programCode);
}

export async function saveGalleryProgramSettings(
  programCode: string,
  settings: GalleryProgramSettings,
): Promise<void> {
  writeGalleryProgramSettingsLocal(programCode, settings);
}
