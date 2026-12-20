
export const STUDENT_GALLERY_BUCKET = 'student_gallery';
export const DEFAULT_GALLERY_PROGRAM_CODE = 'BlueRibbon2026';
export const FAMILY_GALLERY_PROGRAM_CODE = 'BlueRibbonFamily';

export type GalleryItemStatus = 'pending' | 'approved' | 'rejected' | 'needs_changes';

export type GalleryVisibility = 'program_private' | 'community_shared';

export type GalleryUploadedByRole = 'facilitator' | 'family' | 'student' | 'admin';

export type GalleryUploadSource = 'dashboard' | 'submit' | 'family';

export type StudentGalleryItem = {
  id: string;
  created_at: string;
  title: string;
  student_nickname: string;
  program_code: string;
  group_name: string;
  file_url: string;
  file_path: string;
  status: GalleryItemStatus | string;
  caption?: string | null;
  facilitator_note?: string | null;
  upload_source?: GalleryUploadSource | string | null;
  submitter_key?: string | null;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  approved_at?: string | null;
  rejected_at?: string | null;
  visibility?: GalleryVisibility | string | null;
  uploaded_by_role?: GalleryUploadedByRole | string | null;
};

/** Status values written by the app. Legacy `pending_review` is treated as pending. */
export const GALLERY_PENDING_STATUSES = ['pending', 'pending_review', 'needs_changes'] as const;

export type GalleryUploadInput = {
  file: File;
  title: string;
  studentNickname: string;
  programCode?: string;
  groupName?: string;
  caption?: string;
  uploadSource?: GalleryUploadSource;
  submitterKey?: string;
};

export type GalleryUploadResult =
  | { success: true; item: StudentGalleryItem }
  | { success: false; error: string };

export type GalleryStatusUpdateResult =
  | { success: true; item: StudentGalleryItem }
  | { success: false; error: string };

export type GalleryReviewInput = {
  id: string;
  status: Extract<GalleryItemStatus, 'approved' | 'rejected' | 'needs_changes'>;
  facilitatorNote?: string;
  reviewedBy?: string;
};

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function isAllowedGalleryImageType(file: File): boolean {
  return ALLOWED_IMAGE_TYPES.includes(file.type);
}

function safeFileName(name: string): string {
  const base = name.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-').toLowerCase();
  return base.slice(0, 80) || 'image';
}

export function buildGalleryStoragePath(fileName: string, prefix?: string): string {
  const folder = prefix ?? 'gallery';
  return `${folder}/${Date.now()}-${safeFileName(fileName)}`;
}

export function normalizeGalleryStatus(status: string | null | undefined): GalleryItemStatus {
  if (status === 'approved' || status === 'rejected' || status === 'needs_changes') return status;
  if (status === 'pending' || status === 'pending_review') return 'pending';
  return 'pending';
}

export function isPendingGalleryStatus(status: string | null | undefined): boolean {
  const normalized = normalizeGalleryStatus(status);
  return normalized === 'pending' || normalized === 'needs_changes';
}

export function getGalleryStatusLabel(status: string | null | undefined): string {
  const normalized = normalizeGalleryStatus(status);
  const labels: Record<GalleryItemStatus, string> = {
    pending: 'Pending Review',
    approved: 'Approved',
    rejected: 'Rejected',
    needs_changes: 'Needs Changes',
  };
  return labels[normalized];
}

export function isProgramPrivateGalleryItem(item: StudentGalleryItem): boolean {
  const visibility = item.visibility?.trim();
  return !visibility || visibility === 'program_private';
}

export function isCommunitySharedGalleryItem(item: StudentGalleryItem): boolean {
  return item.visibility === 'community_shared';
}

function filterProgramPrivateItems(items: StudentGalleryItem[]): StudentGalleryItem[] {
  return items.filter(isProgramPrivateGalleryItem);
}

async function authorizedGalleryItems(): Promise<StudentGalleryItem[]> {
  const { hasAuthorizedGallerySession, listAuthorizedGalleryItems } = await import('./studentGalleryApi');
  if (!hasAuthorizedGallerySession()) return [];
  try {
    return await listAuthorizedGalleryItems();
  } catch {
    return [];
  }
}

export async function fetchFacilitatorPendingGalleryCount(_programCode?: string): Promise<number> {
  const authorized = await authorizedGalleryItems();
  return authorized.filter((item) => isPendingGalleryStatus(item.status)).length;
}

export async function fetchFamilyNewApprovedGalleryCount(
  _programCode?: string,
  lastViewedAt?: string | null,
): Promise<number> {
  const authorized = await authorizedGalleryItems();
  return authorized.filter((item) => {
    if (normalizeGalleryStatus(item.status) !== 'approved') {
      return false;
    }
    if (!lastViewedAt) return true;
    return Boolean(item.reviewed_at && item.reviewed_at > lastViewedAt);
  }).length;
}

export async function fetchFacilitatorPendingGalleryItems(
  _programCode?: string,
): Promise<StudentGalleryItem[]> {
  const authorized = await authorizedGalleryItems();
  return authorized.filter((item) => isPendingGalleryStatus(item.status));
}

export async function fetchFacilitatorApprovedGalleryItems(
  _programCode?: string,
): Promise<StudentGalleryItem[]> {
  const authorized = await authorizedGalleryItems();
  return filterProgramPrivateItems(
    authorized.filter((item) => normalizeGalleryStatus(item.status) === 'approved'),
  );
}

export async function fetchCommunityGalleryItems(): Promise<StudentGalleryItem[]> {
  try {
    const { listCommunityGalleryItems } = await import('./studentGalleryApi');
    return await listCommunityGalleryItems();
  } catch {
    return [];
  }
}

/** Approved program-private items for the active program only. */
export async function fetchProgramGalleryItems(programCode?: string): Promise<StudentGalleryItem[]> {
  return fetchFacilitatorApprovedGalleryItems(programCode);
}

export async function fetchStudentGalleryItems(_programCode?: string): Promise<StudentGalleryItem[]> {
  const { hasAuthorizedGallerySession, listAuthorizedGalleryItems } = await import('./studentGalleryApi');
  if (hasAuthorizedGallerySession()) {
    try {
      return await listAuthorizedGalleryItems();
    } catch {
      return [];
    }
  }

  return [];
}

/** @deprecated Use fetchProgramGalleryItems(programCode) for scoped views. */
export async function fetchApprovedStudentGalleryItems(
  programCode?: string,
): Promise<StudentGalleryItem[]> {
  if (programCode?.trim()) {
    return fetchProgramGalleryItems(programCode);
  }
  return fetchCommunityGalleryItems();
}

export async function fetchFamilyGallerySubmissions(
  submitterKey: string,
  _programCode?: string,
): Promise<StudentGalleryItem[]> {
  const authorized = await authorizedGalleryItems();
  return authorized.filter((item) => {
    if (item.submitter_key) return item.submitter_key === submitterKey;
    return item.uploaded_by_role === 'family' || item.upload_source === 'family';
  });
}

export async function updateStudentGalleryItemReview(
  input: GalleryReviewInput,
): Promise<GalleryStatusUpdateResult> {
  const { hasAuthorizedGallerySession, reviewAuthorizedGalleryItem } = await import('./studentGalleryApi');
  if (hasAuthorizedGallerySession()) {
    try {
      const item = await reviewAuthorizedGalleryItem({
        id: input.id,
        status: input.status,
        facilitatorNote: input.facilitatorNote,
        reviewedBy: input.reviewedBy,
      });
      return { success: true, item };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Review update failed.' };
    }
  }

  return { success: false, error: 'Authorized gallery session required.' };
}

export async function shareGalleryItemToCommunity(
  id: string,
): Promise<GalleryStatusUpdateResult> {
  const { hasAuthorizedGallerySession, shareAuthorizedGalleryItem } = await import('./studentGalleryApi');
  if (hasAuthorizedGallerySession()) {
    try {
      const item = await shareAuthorizedGalleryItem(id);
      return { success: true, item };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Community share failed.' };
    }
  }

  return { success: false, error: 'Authorized gallery session required.' };
}

/** @deprecated Use updateStudentGalleryItemReview */
export async function updateStudentGalleryItemStatus(
  id: string,
  status: Extract<GalleryItemStatus, 'approved' | 'rejected'>,
): Promise<GalleryStatusUpdateResult> {
  return updateStudentGalleryItemReview({ id, status });
}

export async function uploadStudentGalleryItem(
  input: GalleryUploadInput,
): Promise<GalleryUploadResult> {
  if (!isAllowedGalleryImageType(input.file)) {
    return { success: false, error: 'Please upload a JPG, PNG, or WEBP image.' };
  }

  const { hasAuthorizedGallerySession, uploadAuthorizedGalleryItem } = await import('./studentGalleryApi');
  if (hasAuthorizedGallerySession()) {
    try {
      const item = await uploadAuthorizedGalleryItem({
        file: input.file,
        title: input.title,
        studentNickname: input.studentNickname,
        groupName: input.groupName,
        caption: input.caption,
        submitterKey: input.submitterKey,
      });
      return { success: true, item };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Upload failed.' };
    }
  }

  return { success: false, error: 'Authorized gallery session required.' };
}
